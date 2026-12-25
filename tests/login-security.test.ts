import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import 'dotenv/config';
import { db } from '../src/server/db';
import { hashPassword } from '../src/server/passwords';
import { createAuthChallenge } from '../src/server/challenges';
import { provisionCoach } from '../src/server/coach-account';
import { issueUserSession } from '../src/server/auth';
import { POST as clientStart } from '../src/app/api/auth/client/start/route';
import { POST as clientVerify } from '../src/app/api/auth/client/verify/route';
import { POST as coachStart } from '../src/app/api/auth/coach/start/route';
import { POST as coachVerify } from '../src/app/api/auth/coach/verify/route';
import { POST as resend } from '../src/app/api/auth/challenge/resend/route';
import { POST as recover } from '../src/app/api/auth/recover/route';
import { POST as passwordSession } from '../src/app/api/session/route';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'Coach_Login_Test_2026!';
const DOMAIN = `@login-${randomUUID()}.test.internal`;
const env = process.env as Record<string, string | undefined>;
const original = { fetch: globalThis.fetch, error: console.error, log: console.log, env: { ...env } };

type Route = (request: Request) => Promise<Response>;
const call = (route: Route, body: object, cookie?: string) => route(new Request(`${ORIGIN}/api`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
  body: JSON.stringify(body),
}));
const errorOf = async (response: Response) => (await response.json()).error as string;
const address = (name: string) => `${name}${DOMAIN}`;
const wrong = (code: string) => (code === '111111' ? '222222' : '111111');

async function makeUser(name: string, role: 'COACH' | 'CLIENT') {
  return db().user.create({ data: { email: address(name), role, passwordHash: await hashPassword(PASSWORD) } });
}
async function passPasswordStep(email: string) {
  const response = await call(coachStart, { email, password: PASSWORD });
  assert.equal(response.status, 200);
  return { cookie: response.headers.get('Set-Cookie')!.split(';')[0], code: (await response.json()).devCode as string };
}
const codes = (email: string) => db().authChallenge.count({ where: { identifier: email } });
const sessions = (userId: string) => db().session.count({ where: { userId } });

/** Runs the real Resend path against a fake network, with production rules. */
function useProductionEmail(reply: () => Promise<Response> | Response) {
  const sent: { url: string; init: RequestInit }[] = [];
  const logs: string[] = [];
  env.NODE_ENV = 'production';
  env.RESEND_API_KEY = 're_fake_key';
  env.EMAIL_FROM = 'ASCEND <login@example.test>';
  globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push({ url, init }); return reply(); }) as typeof fetch;
  console.error = console.log = (...args: unknown[]) => { logs.push(args.join(' ')); };
  return { sent, logs };
}

afterEach(() => {
  globalThis.fetch = original.fetch;
  console.error = original.error;
  console.log = original.log;
  for (const key of ['NODE_ENV', 'RESEND_API_KEY', 'EMAIL_FROM']) {
    if (original.env[key] === undefined) delete env[key]; else env[key] = original.env[key];
  }
});
after(async () => {
  await db().authChallenge.deleteMany({ where: { identifier: { endsWith: DOMAIN } } });
  await db().user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await db().$disconnect();
});

test('Login 1: A coach code cannot be requested without the password step', async () => {
  const coach = await makeUser('resend', 'COACH');
  const response = await call(resend, { email: coach.email, type: 'COACH_MFA' });
  assert.equal(response.status, 401);
  assert.equal(await errorOf(response), 'COACH_PASSWORD_REQUIRED');
  assert.equal(await codes(coach.email), 0);
});

test('Login 2: A coach code is useless without the matching password step', async () => {
  const coach = await makeUser('ticket', 'COACH');
  const other = await makeUser('ticket-other', 'COACH');
  const step = await passPasswordStep(coach.email);
  const otherStep = await passPasswordStep(other.email);

  for (const cookie of [undefined, otherStep.cookie, `ascend_coach_login=${'0'.repeat(64)}`]) {
    const response = await call(coachVerify, { email: coach.email, code: step.code }, cookie);
    assert.equal(response.status, 401);
  }
  assert.equal(await sessions(coach.id), 0);

  const verified = await call(coachVerify, { email: coach.email, code: step.code }, step.cookie);
  assert.equal(verified.status, 200);
  const cookies = verified.headers.getSetCookie();
  assert.ok(cookies.some((value) => /^ascend_session=[a-f0-9]{64}/.test(value)));
  assert.ok(cookies.some((value) => value.startsWith('ascend_coach_login=;') && value.includes('Max-Age=0')));
  assert.equal((await call(resend, { email: coach.email, type: 'COACH_MFA' }, step.cookie)).status, 401, 'Ticket works once');
});

test('Login 3: After the password step a fresh code replaces the old one', async () => {
  const coach = await makeUser('fresh', 'COACH');
  const step = await passPasswordStep(coach.email);
  await db().authChallenge.updateMany({ where: { identifier: coach.email }, data: { createdAt: new Date(Date.now() - 61_000) } });
  const response = await call(resend, { email: coach.email, type: 'COACH_MFA' }, step.cookie);
  assert.equal(response.status, 200);
  const code = (await response.json()).devCode;
  assert.equal((await call(coachVerify, { email: coach.email, code }, step.cookie)).status, 200);
});

test('Login 4: Coaches cannot use any client login', async () => {
  const coach = await makeUser('client-door', 'COACH');
  for (const response of [
    await call(clientStart, { email: coach.email }),
    await call(resend, { email: coach.email, type: 'CLIENT_EMAIL_OTP' }),
    await call(passwordSession, { email: coach.email, password: PASSWORD }),
  ]) {
    assert.equal(response.status, 403);
    assert.equal(await errorOf(response), 'COACH_LOGIN_REQUIRED');
  }
  // Even a valid client code for this address must not open a session.
  const { devCode } = await createAuthChallenge({ identifier: coach.email, type: 'CLIENT_EMAIL_OTP' });
  assert.equal((await call(clientVerify, { email: coach.email, code: devCode! })).status, 403);
  assert.equal(await sessions(coach.id), 0);
});

test('Login 5: Codes go to Resend and never appear in production responses or logs', async () => {
  const email = address('delivered');
  const { sent, logs } = useProductionEmail(() => Response.json({ id: 'email_1' }));
  const response = await call(clientStart, { email });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).devCode, undefined);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://api.resend.com/emails');
  const headers = sent[0].init.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer re_fake_key');
  assert.match(headers['Idempotency-Key'], /^login-code\/.+/);
  const message = JSON.parse(sent[0].init.body as string);
  assert.deepEqual(message.to, [email]);
  assert.equal(message.from, 'ASCEND <login@example.test>');
  const code = message.text.match(/\b\d{6}\b/)[0];
  assert.ok(message.html.includes(code));
  assert.ok(!message.subject.includes(code));
  assert.deepEqual(logs, []);
  assert.equal((await call(clientVerify, { email, code })).status, 200, 'The emailed code must sign the client in');
});

test('Login 6: A failed email cancels the code, reports it, and allows an immediate retry', async () => {
  const email = address('undelivered');
  const failures: (() => Promise<Response> | Response)[] = [
    () => Response.json({ name: 'daily_quota_exceeded', message: `cannot send to ${email}` }, { status: 429 }),
    () => { throw new TypeError('network down'); },
  ];
  for (const failure of failures) {
    const { logs } = useProductionEmail(failure);
    const response = await call(clientStart, { email });
    assert.equal(response.status, 503);
    assert.equal(await errorOf(response), 'EMAIL_DELIVERY_FAILED');
    assert.equal(logs.length, 1);
    assert.ok(!logs[0].includes(email) && !/\b\d{6}\b/.test(logs[0]), 'Logs must not contain the address or code');
  }
  assert.equal(await db().authChallenge.count({ where: { identifier: email, consumedAt: null } }), 0);

  useProductionEmail(() => Response.json({ id: 'email_2' }));
  delete env.RESEND_API_KEY;
  assert.equal((await call(clientStart, { email })).status, 503, 'Missing settings must fail in production');

  useProductionEmail(() => Response.json({ id: 'email_3' }));
  assert.equal((await call(clientStart, { email })).status, 200);
});

test('Login 7: Recovery gives the same answer for every address, even when email fails', async () => {
  const client = await makeUser('recover-client', 'CLIENT');
  const coach = await makeUser('recover-coach', 'COACH');
  const { sent } = useProductionEmail(() => new Response(null, { status: 500 }));
  const answers = [];
  for (const email of [client.email, coach.email, address('recover-nobody')]) {
    const response = await call(recover, { email });
    answers.push([response.status, await response.text()]);
  }
  assert.equal(answers[0][0], 200);
  assert.deepEqual(answers[1], answers[0]);
  assert.deepEqual(answers[2], answers[0]);
  assert.equal(sent.length, 1, 'Only the client account is emailed');
});

test('Login 8: Expired codes fail and parallel guesses cannot exceed the attempt limit', async () => {
  const expired = address('expired');
  const first = await createAuthChallenge({ identifier: expired, type: 'CLIENT_EMAIL_OTP' });
  await db().authChallenge.updateMany({ where: { identifier: expired }, data: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await call(clientVerify, { email: expired, code: first.devCode! })).status, 400);

  const guessed = address('guessed');
  const { challengeId, devCode } = await createAuthChallenge({ identifier: guessed, type: 'CLIENT_EMAIL_OTP' });
  const results = await Promise.all(Array.from({ length: 12 }, () => call(clientVerify, { email: guessed, code: wrong(devCode!) })));
  const checked = (await Promise.all(results.map(errorOf))).filter((error) => error.startsWith('INVALID_CODE'));
  const { attempts } = await db().authChallenge.findUniqueOrThrow({ where: { id: challengeId } });
  assert.ok(attempts <= 5);
  assert.ok(checked.length <= attempts, 'Every guess that was checked must cost an attempt');
});

test('Login 9: Coach setup creates, protects and resets accounts', async () => {
  const email = address('setup');
  await assert.rejects(provisionCoach({ email, password: 'short' }), /at least 12/);
  const created = await provisionCoach({ email, password: PASSWORD });
  assert.equal(created.created, true);
  await passPasswordStep(email);

  await issueUserSession(created.id);
  await provisionCoach({ email, password: `${PASSWORD}-new` });
  assert.equal(await db().session.count({ where: { userId: created.id, revokedAt: null } }), 0);
  assert.equal((await call(coachStart, { email, password: PASSWORD })).status, 401, 'The old password must stop working');

  const client = await makeUser('setup-client', 'CLIENT');
  await assert.rejects(provisionCoach({ email: client.email, password: PASSWORD }), /belongs to a client/);
  await provisionCoach({ email: client.email, password: PASSWORD, promote: true });
  assert.equal((await db().user.findUniqueOrThrow({ where: { id: client.id } })).role, 'COACH');
});
