import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import { db } from '../src/server/db';
import { getAccountSnapshot, issueUserSession, sessionIsActive } from '../src/server/auth';
import { ApiError, assertOrigin, body } from '../src/server/http';
import { GET, POST } from '../src/app/api/assessment/route';
import {
  currentAnswers,
  missingAnswers,
  questions,
  safetyFlags,
  screens,
  sections,
  toggleOption,
  type Answers,
} from '../src/features/ascend/public-apply/assessment/assessmentData';
import { completeAnswers } from './assessment-answers';

const ORIGIN = process.env.APP_ORIGIN || 'http://localhost:3000';
const EMAIL = 'five_stage@test.internal';
let userId = '';
let cookie = '';

const save = (answers: Answers, isSubmitted = false) => POST(new Request(`${ORIGIN}/api/assessment`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
  body: JSON.stringify({ answers, isSubmitted }),
}));
const load = async () => (await GET(new Request(`${ORIGIN}/api/assessment`, { headers: { Cookie: cookie } }))).json();
const record = () => db().clientAssessment.findUniqueOrThrow({ where: { userId }, include: { stages: true } });

beforeEach(async () => {
  await db().user.deleteMany({ where: { email: EMAIL } });
  const user = await db().user.create({
    data: { email: EMAIL, membership: { create: { status: 'ACTIVE_RENEWING', paidThrough: new Date(Date.now() + 86_400_000) } } },
  });
  userId = user.id;
  cookie = (await issueUserSession(userId)).cookieHeader;
});

after(async () => {
  await db().user.deleteMany({ where: { email: EMAIL } });
  await db().$disconnect();
});

test('The assessment has five stages, and every question sits on one screen of its own stage', () => {
  assert.equal(sections.length, 5);
  assert.deepEqual(screens.flat().sort(), questions.map(question => question.id).sort());
  const stageOf = (id: string) => questions.find(question => question.id === id)!.section;
  const stages = screens.map(ids => {
    assert.equal(new Set(ids.map(stageOf)).size, 1);
    return stageOf(ids[0]);
  });
  assert.deepEqual(stages, [...stages].sort());
  // Each screen needs a question that is always asked, or it could open empty.
  for (const ids of screens) assert.ok(questions.some(question => ids.includes(question.id) && !question.when));
});

test('Follow-ups are required only when they apply, and hidden answers are dropped', () => {
  assert.deepEqual(missingAnswers(completeAnswers), []);
  const hurt = { ...completeAnswers, HS01: 'Yes', 'HS01-categories': ['Pain or injury'], 'HS01-A-location': 'Left knee' };
  assert.deepEqual(missingAnswers(hurt), ['HS01-A-severity', 'HS01-A-red', 'HS01-A-advice']);
  assert.equal('HS01-A-location' in currentAnswers({ ...hurt, HS01: 'No, none apply' }), false);
  assert.deepEqual(missingAnswers({ ...completeAnswers, CF01: [] }), ['CF01']);
});

test('Choices keep to their limit, and “None” or a variable schedule stands alone', () => {
  const areas = questions.find(question => question.id === 'BG04')!;
  assert.deepEqual(toggleOption(areas, ['Chest', 'Back', 'Core'], 'Arms'), ['Chest', 'Back', 'Core']);
  const days = questions.find(question => question.id === 'TR03')!;
  assert.deepEqual(toggleOption(days, ['Monday'], 'Variable schedule'), ['Variable schedule']);
  assert.deepEqual(toggleOption(days, ['Variable schedule'], 'Friday'), ['Friday']);
});

test('Health answers and written disclosures are flagged for review', () => {
  assert.deepEqual(safetyFlags(completeAnswers), []);
  for (const HS01 of ['Yes', 'Unsure', 'Prefer private discussion']) {
    assert.ok(safetyFlags({ ...completeAnswers, HS01 }).includes('HEALTH_REVIEW'));
  }
  assert.deepEqual(safetyFlags({ ...completeAnswers, NU03: { text: 'I am allergic to fish' } }), ['POSSIBLE_SAFETY_DISCLOSURE_REVIEW']);
  assert.deepEqual(safetyFlags({ ...completeAnswers, LR04: { selected: ['Pain'] } }), ['PAIN_CLARIFICATION']);
});

test('A draft is saved and resumed, and an unfinished assessment cannot be submitted', async () => {
  const draft = { BG01: '178 cm', TR05: { selected: ['Squat'], text: 'I enjoy squats' }, unknown: 'x' };
  assert.equal((await save(draft)).status, 200);
  const loaded = await load();
  assert.equal(loaded.assessment.status, 'IN_PROGRESS');
  assert.deepEqual(loaded.answers, { BG01: draft.BG01, TR05: draft.TR05 });

  const refused = await save(draft, true);
  assert.equal(refused.status, 400);
  assert.equal((await refused.json()).error, 'ASSESSMENT_INCOMPLETE');
  assert.equal((await record()).status, 'IN_PROGRESS');
});

test('Submitting twice keeps the first date, and a later safety answer puts the client on hold', async () => {
  assert.equal((await save(completeAnswers, true)).status, 200);
  const first = await record();
  assert.equal(first.status, 'SUBMITTED');
  assert.equal((await getAccountSnapshot(userId)).status, 'review');

  await save(completeAnswers, true);
  const second = await record();
  assert.deepEqual([second.submittedAt, second.deliveryDueAt], [first.submittedAt, first.deliveryDueAt]);

  await save({ ...completeAnswers, HS01: 'Prefer private discussion' });
  assert.equal((await record()).status, 'SAFETY_HELD');
  assert.equal((await getAccountSnapshot(userId)).status, 'safety');
});

test('Changing an answer removes the follow-ups it opened from what is stored', async () => {
  await save({ ...completeAnswers, LR03: 'Yes', 'LR03-detail': 'Football twice a week' });
  assert.equal((await load()).answers['LR03-detail'], 'Football twice a week');
  await save({ ...completeAnswers, LR03: 'No', 'LR03-detail': 'Football twice a week' });
  assert.equal('LR03-detail' in (await load()).answers, false);
});

test('Answers to the earlier nine-stage questions stay stored and are not mixed in', async () => {
  await db().clientAssessment.create({
    data: { userId, status: 'IN_PROGRESS', stages: { create: { stageCode: 'TR', data: { 'TR-08': 'Okra' } } } },
  });
  await save(completeAnswers);
  assert.equal('TR-08' in (await load()).answers, false);
  assert.deepEqual((await record()).stages.find(stage => stage.stageCode === 'TR')?.data, { 'TR-08': 'Okra' });
});

test('Expired and revoked sessions, other sites and oversized requests are refused', async () => {
  const now = new Date('2026-01-01');
  const later = new Date('2027-01-01');
  assert.equal(sessionIsActive({ expiresAt: now, revokedAt: null }, now), false);
  assert.equal(sessionIsActive({ expiresAt: later, revokedAt: now }, now), false);
  assert.equal(sessionIsActive({ expiresAt: later, revokedAt: null }, now), true);
  assert.throws(() => assertOrigin(new Request(ORIGIN, { headers: { origin: 'https://attacker.example' } })), /ORIGIN_REJECTED/);
  await assert.rejects(
    body(new Request(ORIGIN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: 'x'.repeat(9000) }) })),
    (error: unknown) => error instanceof ApiError && error.status === 413,
  );
});
