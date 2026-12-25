import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import 'dotenv/config';
import { db } from '../src/server/db';
import { issueUserSession } from '../src/server/auth';
import { GET as readBilling } from '../src/app/api/billing/membership/route';
import { POST as updateCard } from '../src/app/api/billing/payment-method/route';
import { POST as cancel } from '../src/app/api/billing/cancel/route';
import { POST as webhook } from '../src/app/api/webhooks/paystack/route';

const ORIGIN = 'http://localhost:3000';
const CLIENT = 'billing_page_client@test.internal';
const OTHER = 'billing_page_other@test.internal';
const CUSTOMER = 'CUS_billing_page';
const KEY = 'sk_test_billing_page';
process.env.APP_ORIGIN = ORIGIN;
process.env.PAYSTACK_SECRET_KEY = KEY;

const realFetch = globalThis.fetch;
let clientId = '';
let cookie = '';

async function clean() {
  const where = { user: { email: { in: [CLIENT, OTHER] } } };
  await db().payment.deleteMany({ where });
  await db().user.deleteMany({ where: { email: { in: [CLIENT, OTHER] } } });
  await db().providerEventInbox.deleteMany({ where: { eventType: 'subscription.create' } });
}

const join = (data: object = {}) => db().membership.create({
  data: { userId: clientId, status: 'ACTIVE_RENEWING', paidThrough: new Date(Date.now() + 86_400_000), paystackCustomerCode: CUSTOMER, ...data },
});
const membership = () => db().membership.findUnique({ where: { userId: clientId } });
const askForLink = (origin = ORIGIN) => updateCard(new Request(`${ORIGIN}/api`, { method: 'POST', headers: { Origin: origin, Cookie: cookie } }));
const billing = async () => (await readBilling(new Request(`${ORIGIN}/api`, { headers: { Cookie: cookie } }))).json();

function subscriptionCreated(changes: object = {}) {
  const raw = JSON.stringify({
    event: 'subscription.create',
    data: { subscription_code: 'SUB_new', email_token: 'token_new', customer: { email: CLIENT, customer_code: CUSTOMER }, ...changes },
  });
  const signature = crypto.createHmac('sha512', KEY).update(raw).digest('hex');
  return webhook(new Request(`${ORIGIN}/api`, { method: 'POST', headers: { 'x-paystack-signature': signature }, body: raw }));
}

beforeEach(async () => {
  globalThis.fetch = realFetch;
  await clean();
  clientId = (await db().user.create({ data: { email: CLIENT } })).id;
  cookie = (await issueUserSession(clientId)).cookieHeader;
});

after(async () => {
  globalThis.fetch = realFetch;
  await clean();
  await db().$disconnect();
});

test('A client sees their own completed payments, newest first', async () => {
  const other = await db().user.create({ data: { email: OTHER } });
  const base = { userId: clientId, amountKobo: 4_000_000 };
  await db().payment.createMany({ data: [
    { ...base, reference: 'bp_old', status: 'REFUNDED', paidAt: new Date('2026-10-01') },
    { ...base, reference: 'bp_new', status: 'SUCCESS', paidAt: new Date('2026-11-01') },
    { ...base, reference: 'bp_abandoned', status: 'PENDING' },
    { ...base, reference: 'bp_other', userId: other.id, status: 'SUCCESS', paidAt: new Date() },
  ] });
  const { payments } = await billing();
  assert.deepEqual(payments.map((payment: { reference: string }) => payment.reference), ['bp_new', 'bp_old']);
});

test('Paystack’s subscription code is saved for the matching customer only', async () => {
  await join();
  assert.equal((await billing()).membership.canUpdateCard, false);

  await subscriptionCreated({ customer: { email: CLIENT, customer_code: 'CUS_someone_else' } });
  assert.equal((await membership())?.paystackSubscriptionCode, null);

  assert.equal((await subscriptionCreated()).status, 200);
  const saved = await membership();
  assert.equal(saved?.paystackSubscriptionCode, 'SUB_new');
  assert.equal(saved?.paystackEmailToken, 'token_new');
  assert.equal((await billing()).membership.canUpdateCard, true);
});

test('A subscription that arrives before its payment is accepted when Paystack sends it again', async () => {
  assert.equal((await subscriptionCreated()).status, 500);
  await join();
  assert.equal((await subscriptionCreated()).status, 200);
  assert.equal((await membership())?.paystackSubscriptionCode, 'SUB_new');
});

test('Updating a card opens Paystack’s page for the client’s own subscription', async () => {
  let asked = '';
  globalThis.fetch = (async (url: string) => {
    asked = url;
    return Response.json({ status: true, data: { link: 'https://paystack.com/manage/subscriptions/x' } });
  }) as typeof fetch;

  assert.equal((await askForLink()).status, 409);
  await join({ paystackSubscriptionCode: 'SUB_mine' });
  assert.equal((await askForLink('https://elsewhere.test')).status, 403);
  assert.equal(asked, '');

  const response = await askForLink();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).url, 'https://paystack.com/manage/subscriptions/x');
  assert.equal(asked, 'https://api.paystack.co/subscription/SUB_mine/manage/link');

  globalThis.fetch = (async () => Response.json({ status: false, message: 'down' }, { status: 500 })) as typeof fetch;
  assert.equal((await askForLink()).status, 502);

  await db().membership.update({ where: { userId: clientId }, data: { status: 'NON_RENEWING' } });
  assert.equal((await askForLink()).status, 409);
});

/** Answers Paystack's cancel and status requests, and lists which were made. */
function paystack({ disable, status }: { disable: () => Response; status?: string }) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${new URL(url).pathname}`);
    if (url.endsWith('/disable')) return disable();
    return Response.json({ status: true, data: { status } });
  }) as typeof fetch;
  return calls;
}
const refused = () => Response.json({ status: false, message: 'refused' }, { status: 400 });
const askToCancel = () => cancel(new Request(`${ORIGIN}/api`, { method: 'POST', headers: { Origin: ORIGIN, Cookie: cookie } }));

test('Renewal is recorded as cancelled once Paystack confirms it', async () => {
  await join({ paystackSubscriptionCode: 'SUB_mine', paystackEmailToken: 'token' });
  const calls = paystack({ disable: () => Response.json({ status: true }) });
  assert.equal((await askToCancel()).status, 200);
  assert.deepEqual(calls, ['POST /subscription/disable']);
  const saved = await membership();
  assert.equal(saved?.status, 'NON_RENEWING');
  assert.equal(saved?.cancelAtPeriodEnd, true);
  assert.ok(saved?.paidThrough && saved.paidThrough > new Date());
});

test('Nothing is cancelled when Paystack refuses, fails or cannot be reached', async () => {
  await join({ paystackSubscriptionCode: 'SUB_mine', paystackEmailToken: 'token' });
  const unreachable = () => { throw new TypeError('fetch failed'); };
  // Paystack can also answer 200 and still say no.
  for (const disable of [refused, unreachable, () => Response.json({ status: false })]) {
    paystack({ disable, status: 'active' });
    const response = await askToCancel();
    assert.equal(response.status, 502);
    assert.equal((await response.json()).error, 'CANCELLATION_NOT_CONFIRMED');
  }
  globalThis.fetch = (async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
  assert.equal((await askToCancel()).status, 502);
  const saved = await membership();
  assert.equal(saved?.status, 'ACTIVE_RENEWING');
  assert.equal(saved?.cancelAtPeriodEnd, false);
});

test('A subscription that has already stopped at Paystack counts as cancelled', async () => {
  await join({ paystackSubscriptionCode: 'SUB_mine', paystackEmailToken: 'token' });
  paystack({ disable: refused, status: 'non-renewing' });
  assert.equal((await askToCancel()).status, 200);
  assert.equal((await membership())?.status, 'NON_RENEWING');
});

test('A membership without a saved subscription is not reported as cancelled', async () => {
  await join();
  const calls = paystack({ disable: () => Response.json({ status: true }) });
  assert.equal((await askToCancel()).status, 409);
  assert.deepEqual(calls, []);
  assert.equal((await membership())?.status, 'ACTIVE_RENEWING');
});

test('A client whose payment failed can stop the next attempt', async () => {
  await join({ status: 'PAYMENT_ACTION_REQUIRED', paystackSubscriptionCode: 'SUB_mine' });
  paystack({ disable: () => Response.json({ status: true }) });
  assert.equal((await askToCancel()).status, 200);
  assert.equal((await membership())?.status, 'NON_RENEWING');
});
