import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import 'dotenv/config';
import { db } from '../src/server/db';
import { hashPassword } from '../src/server/passwords';
import { createAuthChallenge } from '../src/server/challenges';
import { POST as clientVerify } from '../src/app/api/auth/client/verify/route';
import { POST as coachStart } from '../src/app/api/auth/coach/start/route';
import { POST as coachVerify } from '../src/app/api/auth/coach/verify/route';
import { POST as resend } from '../src/app/api/auth/challenge/resend/route';
import { POST as recover } from '../src/app/api/auth/recover/route';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'Coach_Login_Test_2026!';
const DOMAIN = `@login-${randomUUID()}.test.internal`;
const env = process.env as Record<string, string | undefined>;
const original = { fetch: globalThis.fetch, error: console.error, env: { ...env } };

type Route = (request: Request) => Promise<Response>;
const call = (route: Route, body: object, cookie = '') => route(new Request(`${ORIGIN}/api`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
  body: JSON.stringify(body),
}));
const address = (name: string) => `${name}${DOMAIN}`;
const makeUser = async (name: string, role: 'COACH' | 'CLIENT') =>
  db().user.create({ data: { email: address(name), role, passwordHash: await hashPassword(PASSWORD) } });
async function passPasswordStep(email: string) {
  const response = await call(coachStart, { email, password: PASSWORD });
  assert.equal(response.status, 200);
  return { cookie: response.headers.get('Set-Cookie')!.split(';')[0], code: (await response.json()).devCode as string };
}

/** Runs the real email path against a fake network, with production rules. */
function useProductionEmail(reply: () => Response) {
  const sent: { to: string[]; text: string }[] = [];
  Object.assign(env, { NODE_ENV: 'production', RESEND_API_KEY: 'fake-key', EMAIL_FROM: 'ASCEND <login@example.test>' });
  globalThis.fetch = (async (_url, init) => { sent.push(JSON.parse(String(init?.body))); return reply(); }) as typeof fetch;
  console.error = () => {};
  return sent;
}

afterEach(() => {
  globalThis.fetch = original.fetch;
  console.error = original.error;
  for (const key of ['NODE_ENV', 'RESEND_API_KEY', 'EMAIL_FROM']) {
    if (original.env[key] === undefined) delete env[key]; else env[key] = original.env[key];
  }
});
after(async () => {
  await db().authChallenge.deleteMany({ where: { identifier: { endsWith: DOMAIN } } });
  await db().user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await db().$disconnect();
});

test('A coach code works only in the browser that passed the password step, and only once', async () => {
  const coach = await makeUser('coach', 'COACH');
  const other = await makeUser('other-coach', 'COACH');
  const step = await passPasswordStep(coach.email);
  const otherStep = await passPasswordStep(other.email);

  for (const cookie of ['', otherStep.cookie, `ascend_coach_login=${'0'.repeat(64)}`]) {
    assert.equal((await call(coachVerify, { email: coach.email, code: step.code }, cookie)).status, 401);
    assert.equal((await call(resend, { email: coach.email, type: 'COACH_MFA' }, cookie)).status, 400);
  }
  assert.equal(await db().session.count({ where: { userId: coach.id } }), 0);

  const verified = await call(coachVerify, { email: coach.email, code: step.code }, step.cookie);
  assert.equal(verified.status, 200);
  const cookies = verified.headers.getSetCookie();
  assert.ok(cookies.some(value => /^ascend_session=[a-f0-9]{64}/.test(value)));
  assert.ok(cookies.some(value => value.startsWith('ascend_coach_login=;') && value.includes('Max-Age=0')));
  assert.equal((await call(resend, { email: coach.email, type: 'COACH_MFA' }, step.cookie)).status, 400);
});

test('After the password step the coach can ask for a new code, which replaces the old one', async () => {
  const coach = await makeUser('fresh-coach', 'COACH');
  const step = await passPasswordStep(coach.email);
  await db().authChallenge.updateMany({ where: { identifier: coach.email }, data: { createdAt: new Date(Date.now() - 61_000) } });
  const response = await call(resend, { email: coach.email, type: 'COACH_MFA' }, step.cookie);
  assert.equal(response.status, 200);
  const { devCode } = await response.json();
  assert.equal((await call(coachVerify, { email: coach.email, code: devCode }, step.cookie)).status, 200);
});

test('Recovery gives the same answer for every address, even when email fails or was just sent', async () => {
  const client = await makeUser('recover-client', 'CLIENT');
  const coach = await makeUser('recover-coach', 'COACH');
  for (const status of [500, 200, 200]) {
    const sent = useProductionEmail(() => new Response(null, { status }));
    const answers = [];
    for (const email of [client.email, coach.email, address('nobody')]) {
      const response = await call(recover, { email });
      answers.push([response.status, await response.text()]);
    }
    assert.equal(answers[0][0], 200);
    assert.deepEqual(answers[1], answers[0]);
    assert.deepEqual(answers[2], answers[0]);
    assert.ok(sent.every(message => message.to[0] === client.email), 'Only the client account is emailed');
  }
  assert.equal(await db().authChallenge.count({ where: { identifier: client.email, consumedAt: null } }), 1);
});

test('Guesses sent at the same moment cannot exceed the attempt limit', async () => {
  const email = address('guessed');
  const { challengeId, devCode } = await createAuthChallenge({ identifier: email, type: 'CLIENT_EMAIL_OTP' });
  const code = devCode === '111111' ? '222222' : '111111';
  const results = await Promise.all(Array.from({ length: 12 }, () => call(clientVerify, { email, code })));
  const errors = await Promise.all(results.map(async response => (await response.json()).error as string));
  const { attempts } = await db().authChallenge.findUniqueOrThrow({ where: { id: challengeId } });
  assert.ok(attempts <= 5);
  assert.ok(errors.filter(error => error.startsWith('INVALID_CODE')).length <= attempts, 'Every checked guess costs an attempt');
});

test('The coach email warns about a stolen password, and the client email does not', async () => {
  const sent = useProductionEmail(() => Response.json({ id: 'email' }));
  await createAuthChallenge({ identifier: address('warned'), type: 'COACH_MFA' });
  await createAuthChallenge({ identifier: address('warned'), type: 'CLIENT_EMAIL_OTP' });
  assert.deepEqual(sent.map(message => message.text.includes('someone else may know it')), [true, false]);
});
