import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import { db } from '../src/server/db';
import { getAccountSnapshot, issueUserSession } from '../src/server/auth';
import { getCapacityStatus, getLagosWeekKey } from '../src/server/capacity';
import { hashPassword } from '../src/server/passwords';
import { resetLoginRateLimit } from '../src/server/rateLimit';
import { POST as register } from '../src/app/api/screening/route';
import { POST as clientStart } from '../src/app/api/auth/client/start/route';
import { POST as clientVerify } from '../src/app/api/auth/client/verify/route';
import { POST as recover } from '../src/app/api/auth/recover/route';
import { POST as resend } from '../src/app/api/auth/challenge/resend/route';
import { POST as coachStart } from '../src/app/api/auth/coach/start/route';
import { POST as passwordLogin } from '../src/app/api/session/route';
import { POST as checkout } from '../src/app/api/billing/checkout/route';
import { POST as saveAssessment } from '../src/app/api/assessment/route';
import { PUT as saveProgramme } from '../src/app/api/coach/programmes/[id]/route';
import { GET as devLogin } from '../src/app/api/dev-login/route';

const ORIGIN = 'http://localhost:3000';
const CLIENT = 'step1_client@test.internal';
const COACH = 'step1_coach@test.internal';
const PASSWORD = 'Step1CoachPassword!';
const env: Record<string, string | undefined> = process.env;

const answers = {
  firstName: 'Ada', whatsappNumber: '+2348000000000', email: CLIENT, mainGoal: 'Build muscle',
  gymExperience: 'New', trainingLocation: 'A gym', daysPerWeek: '3 days', ageRange: '18–24',
  medicalClearance: 'No', readySevenDays: 'Yes',
};

function post(route: (request: Request) => Promise<Response>, data: object, cookie = '') {
  return route(new Request(`${ORIGIN}/api`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
    body: JSON.stringify(data),
  }));
}

async function clearCodes() {
  await db().authChallenge.deleteMany({ where: { identifier: { in: [CLIENT, COACH] } } });
  for (const key of [CLIENT, COACH, `coach:${COACH}`]) resetLoginRateLimit(key);
}

async function removeClient() {
  const user = await db().user.findUnique({ where: { email: CLIENT } });
  if (user) await db().payment.deleteMany({ where: { userId: user.id } });
  await db().user.deleteMany({ where: { email: CLIENT } });
  await db().pendingRegistration.deleteMany({ where: { identifier: CLIENT } });
}

const screening = async () => (await db().user.findUnique({ where: { email: CLIENT }, include: { screening: true } }))?.screening;

async function registerAndVerify(changes: Partial<typeof answers> = {}) {
  await clearCodes();
  const started = await (await post(register, { ...answers, ...changes })).json();
  const response = await post(clientVerify, { email: CLIENT, code: started.devCode, registrationToken: started.registrationToken });
  assert.equal(response.status, 200);
  return response.json();
}

async function withEnv(values: Record<string, string | undefined>, run: () => Promise<void>) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, env[key]]));
  const assign = (entries: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(entries)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  };
  assign(values);
  try { await run(); } finally { assign(previous); }
}

beforeEach(async () => {
  await removeClient();
  await clearCodes();
  const passwordHash = await hashPassword(PASSWORD);
  await db().user.upsert({
    where: { email: COACH },
    create: { email: COACH, role: 'COACH', passwordHash },
    update: { role: 'COACH', passwordHash },
  });
});

after(async () => {
  await removeClient();
  await clearCodes();
  await db().user.deleteMany({ where: { email: COACH } });
  await db().$disconnect();
});

test('Registration saves nothing to an account until the email code is verified', async () => {
  const response = await post(register, answers);
  assert.equal(response.status, 200);
  const started = await response.json();
  assert.equal(await db().user.findUnique({ where: { email: CLIENT } }), null);

  const verified = await post(clientVerify, { email: CLIENT, code: started.devCode, registrationToken: started.registrationToken });
  assert.equal(verified.status, 200);
  assert.equal((await screening())?.firstName, 'Ada');
  assert.equal((await screening())?.eligibility, 'CLEAR');
  assert.equal(await db().pendingRegistration.count({ where: { identifier: CLIENT } }), 0);
});

test('A stranger cannot overwrite a registration or clear its safety hold', async () => {
  await registerAndVerify({ medicalClearance: 'Yes' });
  assert.equal((await screening())?.eligibility, 'SAFETY_HOLD');

  await clearCodes();
  const stranger = await (await post(register, { ...answers, firstName: 'Stranger' })).json();
  assert.equal((await screening())?.firstName, 'Ada');
  assert.equal((await screening())?.eligibility, 'SAFETY_HOLD');

  // The owner enters the emailed code in their own browser, which never received the stranger's token.
  await post(clientVerify, { email: CLIENT, code: stranger.devCode });
  assert.equal((await screening())?.firstName, 'Ada');
  assert.equal((await screening())?.eligibility, 'SAFETY_HOLD');
});

test('Registering again keeps safety and age restrictions, but can fix readiness and add a new hold', async () => {
  await registerAndVerify({ medicalClearance: 'Unsure' });
  await registerAndVerify();
  assert.equal((await screening())?.eligibility, 'SAFETY_HOLD');

  await removeClient();
  await registerAndVerify({ ageRange: '16–17', readySevenDays: 'No' });
  assert.equal((await screening())?.eligibility, 'NOT_READY');
  await registerAndVerify({ ageRange: '25–34' });
  assert.equal((await screening())?.eligibility, 'GUARDIAN_PENDING');

  await removeClient();
  await registerAndVerify({ readySevenDays: 'No' });
  await registerAndVerify();
  assert.equal((await screening())?.eligibility, 'CLEAR');
  await registerAndVerify({ medicalClearance: 'Yes' });
  assert.equal((await screening())?.eligibility, 'SAFETY_HOLD');
});

test('An account without registration answers is sent to register and cannot pay', async () => {
  const { devCode } = await (await post(clientStart, { email: CLIENT })).json();
  const verified = await (await post(clientVerify, { email: CLIENT, code: devCode })).json();
  assert.equal(verified.snapshot.status, 'unregistered');
  assert.equal(verified.nextPath, '/register');
  const session = await issueUserSession(verified.userId);
  const payment = await post(checkout, {}, session.cookieHeader);
  assert.equal(payment.status, 403);
  assert.equal((await payment.json()).error, 'REGISTRATION_REQUIRED');
});

test('A coach cannot sign in with an email code alone, a password alone, or a resend request', async () => {
  for (const route of [clientStart, recover]) {
    const response = await post(route, { email: COACH });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).devCode, undefined);
  }
  assert.equal((await post(register, { ...answers, email: COACH })).status, 200);
  assert.equal((await post(resend, { email: COACH, type: 'COACH_MFA' })).status, 400);
  assert.equal((await post(resend, { email: COACH, type: 'CLIENT_EMAIL_OTP' })).status, 200);
  assert.equal(await db().authChallenge.count({ where: { identifier: COACH } }), 0);

  resetLoginRateLimit(COACH);
  assert.equal((await post(passwordLogin, { email: COACH, password: PASSWORD })).status, 403);

  const coach = await post(coachStart, { email: COACH, password: PASSWORD });
  assert.ok((await coach.json()).devCode, 'The normal password step still issues a code');
});

test('Production never returns or logs a code, on Vercel or any other host', async () => {
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const logs: string[] = [];
  let sent: { to: string[]; text: string } | undefined;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    return Response.json({ id: 'email' });
  };
  console.log = (...parts: unknown[]) => { logs.push(parts.join(' ')); };
  try {
    for (const host of [{ NODE_ENV: 'production', VERCEL: undefined }, { NODE_ENV: 'production', VERCEL: '1' }]) {
      await withEnv({ ...host, RESEND_API_KEY: 'test-key', EMAIL_FROM: 'ASCEND <codes@example.com>' }, async () => {
        await clearCodes();
        const response = await post(clientStart, { email: CLIENT });
        assert.equal(response.status, 200);
        assert.equal((await response.json()).devCode, undefined);
        const code = sent?.text.match(/\d{6}/)?.[0];
        assert.ok(code, 'The code is emailed');
        assert.deepEqual(sent?.to, [CLIENT]);
        assert.ok(!logs.some(line => line.includes(code)));
        assert.equal((await post(clientVerify, { email: CLIENT, code })).status, 200);
      });
    }
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;
  }
});

test('A failed or unconfigured email reports an error and leaves no cooldown behind', async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  globalThis.fetch = async () => new Response(null, { status: 500 });
  console.error = () => {};
  try {
    await withEnv({ NODE_ENV: 'production', RESEND_API_KEY: undefined, EMAIL_FROM: undefined }, async () => {
      assert.equal((await post(clientStart, { email: CLIENT })).status, 503);
    });
    await withEnv({ NODE_ENV: 'production', RESEND_API_KEY: 'test-key', EMAIL_FROM: 'codes@example.com' }, async () => {
      assert.equal((await post(clientStart, { email: CLIENT })).status, 503);
    });
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
  assert.equal(await db().authChallenge.count({ where: { identifier: CLIENT } }), 0);
});

test('Development sign-in links stay off in production even when the setting is on', async () => {
  await withEnv({ NODE_ENV: 'production', ALLOW_DEV_SESSIONS: 'true' }, async () => {
    const response = await devLogin(new Request(`${ORIGIN}/api/dev-login?token=${'a'.repeat(64)}`));
    assert.equal(response.status, 403);
  });
});

test('A paid start counts for the whole week and an abandoned one does not', async () => {
  const { userId } = await registerAndVerify();
  const before = (await getCapacityStatus()).weeklyOnboardingsCount;
  const past = new Date(Date.now() - 60_000);
  for (const status of ['COMMITTED', 'PENDING'] as const) {
    await db().capacityReservation.create({
      data: { token: `step1_${status}_${Date.now()}`, userId, status, weekKey: getLagosWeekKey(), expiresAt: past },
    });
  }
  assert.equal((await getCapacityStatus()).weeklyOnboardingsCount, before + 1);
});

test('A long assessment and a full weekly programme can be saved', async () => {
  const { userId } = await registerAndVerify();
  await db().membership.create({ data: { userId, status: 'ACTIVE_RENEWING', paidThrough: new Date(Date.now() + 86_400_000) } });
  const client = await issueUserSession(userId);
  const assessment = await post(saveAssessment, { answers: { 'BS-02': 'No', 'TR-01': 'a'.repeat(20_000) } }, client.cookieHeader);
  assert.equal(assessment.status, 200);

  const coach = await db().user.findUniqueOrThrow({ where: { email: COACH } });
  const session = await issueUserSession(coach.id);
  const response = await saveProgramme(new Request(`${ORIGIN}/api/coach/programmes/${userId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: session.cookieHeader },
    body: JSON.stringify({ training: [{ name: 'Row', notes: 'a'.repeat(60_000) }], nutrition: [{ meal: 'Lunch' }] }),
  }), { params: Promise.resolve({ id: userId }) });
  assert.equal(response.status, 200);
  assert.equal((await getAccountSnapshot(userId)).status, 'assessment');
});
