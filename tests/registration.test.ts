import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import 'dotenv/config';
import { db } from '../src/server/db';
import { POST as register } from '../src/app/api/screening/route';
import { POST as verify } from '../src/app/api/auth/client/verify/route';
import { POST as checkout } from '../src/app/api/billing/checkout/route';
import { getAccountSnapshot } from '../src/server/auth';
import { POST as clientStart } from '../src/app/api/auth/client/start/route';

const ORIGIN = 'http://localhost:3000';
const DOMAIN = `@registration-${randomUUID()}.test.internal`;
const ANSWERS = {
  firstName: 'Ada', whatsappNumber: '+234 801 234 5678', mainGoal: 'Build muscle', gymExperience: 'Completely new',
  trainingLocation: 'A gym', daysPerWeek: '3 days', ageRange: '25–34', medicalClearance: 'No', readySevenDays: 'Yes',
};

const call = (route: (request: Request) => Promise<Response>, body: object) => route(new Request(`${ORIGIN}/api`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify(body),
}));
const accountFor = (email: string) => db().user.findUnique({ where: { email }, include: { screening: true } });
const endCooldown = (email: string) => db().authChallenge.updateMany({
  where: { identifier: email }, data: { createdAt: new Date(Date.now() - 61_000) },
});
async function requestCode(email: string, answers = ANSWERS) {
  const response = await call(register, { ...answers, email });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ['devCode', 'ok'], 'The reply must not reveal account details');
  return data.devCode as string;
}
async function registered(name: string, answers = ANSWERS) {
  const email = name + DOMAIN;
  const code = await requestCode(email, answers);
  assert.equal((await call(verify, { email, code, registration: answers })).status, 200);
  await endCooldown(email);
  return email;
}

after(async () => {
  await db().authChallenge.deleteMany({ where: { identifier: { endsWith: DOMAIN } } });
  await db().user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await db().$disconnect();
});

test('Registration 1: Nothing is saved until the emailed code is entered', async () => {
  const email = `new${DOMAIN}`;
  const code = await requestCode(email);
  assert.equal(await accountFor(email), null);

  const wrong = code === '111111' ? '222222' : '111111';
  assert.equal((await call(verify, { email, code: wrong, registration: ANSWERS })).status, 400);
  assert.equal(await accountFor(email), null);

  assert.equal((await call(verify, { email, code, registration: ANSWERS })).status, 200);
  const account = await accountFor(email);
  assert.equal(account?.screening?.firstName, 'Ada');
  assert.equal(account?.screening?.eligibility, 'CLEAR');
});

test('Registration 2: A stranger can neither trigger nor clear a safety hold', async () => {
  for (const [name, own, forged] of [['clear', 'No', 'Yes'], ['held', 'Yes', 'No']]) {
    const email = await registered(name, { ...ANSWERS, medicalClearance: own });
    const before = (await accountFor(email))!.screening;
    await requestCode(email, { ...ANSWERS, firstName: 'Stranger', medicalClearance: forged });
    assert.deepEqual((await accountFor(email))!.screening, before);
  }
});

test('Registration 3: Entering a code a stranger requested does not save the stranger’s answers', async () => {
  const email = await registered('tricked');
  const before = (await accountFor(email))!.screening;
  const code = await requestCode(email, { ...ANSWERS, firstName: 'Stranger', medicalClearance: 'Yes' });
  assert.equal((await call(verify, { email, code })).status, 200, 'The owner can still sign in with it');
  assert.deepEqual((await accountFor(email))!.screening, before);
});

test('Registration 4: The owner can update answers, and a normal login leaves them alone', async () => {
  const email = await registered('owner');
  const code = await requestCode(email);
  const registration = { ...ANSWERS, trainingLocation: 'Home without equipment' };
  assert.equal((await call(verify, { email, code, registration })).status, 200);
  assert.equal((await accountFor(email))!.screening!.eligibility, 'EQUIPMENT_HOLD');

  await endCooldown(email);
  const login = await (await call(clientStart, { email })).json();
  assert.equal((await call(verify, { email, code: login.devCode })).status, 200);
  assert.equal((await accountFor(email))!.screening!.eligibility, 'EQUIPMENT_HOLD');
});

test('Registration 5: Under-16s and invalid answers are refused at both steps without using the code', async () => {
  const email = `refused${DOMAIN}`;
  const under16 = { ...ANSWERS, ageRange: 'Under 16' };
  const tooLong = { ...ANSWERS, firstName: 'A'.repeat(65) };
  assert.equal((await call(register, { ...under16, email })).status, 403);
  assert.equal((await call(register, { ...tooLong, email })).status, 400);

  const code = await requestCode(email);
  assert.equal((await call(verify, { email, code, registration: under16 })).status, 403);
  assert.equal((await call(verify, { email, code, registration: tooLong })).status, 400);
  assert.equal(await accountFor(email), null);
  assert.equal((await call(verify, { email, code, registration: ANSWERS })).status, 200);
});

test('Registration 6: Checkout needs registration answers and holds no place without them', async () => {
  const pay = (cookie: string) => checkout(new Request(`${ORIGIN}/api/billing/checkout`, {
    method: 'POST', headers: { Origin: ORIGIN, Cookie: cookie },
  }));
  const signIn = async (email: string, registration?: typeof ANSWERS) => {
    const { devCode } = await (await call(clientStart, { email })).json();
    const response = await call(verify, { email, code: devCode, registration });
    assert.equal(response.status, 200);
    const { snapshot } = await response.json();
    return { cookie: response.headers.get('Set-Cookie')!.split(';')[0], snapshot };
  };

  const email = `unregistered${DOMAIN}`;
  const { cookie, snapshot } = await signIn(email);
  assert.equal(snapshot.status, 'registration');
  const refused = await pay(cookie);
  assert.equal(refused.status, 403);
  assert.equal((await refused.json()).error, 'REGISTRATION_REQUIRED');
  const account = (await accountFor(email))!;
  assert.equal(await db().payment.count({ where: { userId: account.id } }), 0);
  assert.equal(await db().capacityReservation.count({ where: { userId: account.id } }), 0);

  // An ended membership does not skip registration either.
  await db().membership.create({ data: { userId: account.id, status: 'ENDED', paidThrough: new Date(Date.now() - 86_400_000) } });
  assert.equal((await getAccountSnapshot(account.id)).status, 'registration');
  assert.equal((await pay(cookie)).status, 403);

  // Registering moves past this check; the health check still applies afterwards.
  const held = await signIn(`held-payer${DOMAIN}`, { ...ANSWERS, medicalClearance: 'Yes' });
  assert.equal(held.snapshot.status, 'safety');
  assert.equal((await (await pay(held.cookie)).json()).error, 'SAFETY_HOLD_ACTIVE');

  const clear = await signIn(`payer${DOMAIN}`, ANSWERS);
  const paid = await pay(clear.cookie);
  const result = await paid.json();
  // Other tests may be using the shared coaching places at the same moment.
  assert.ok(paid.status === 200 || String(result.error).startsWith('CAPACITY_FULL'), JSON.stringify(result));
  await db().payment.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
});
