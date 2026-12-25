import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import { db } from '../src/server/db';
import { getAccountSnapshot, issueUserSession } from '../src/server/auth';
import { POST as reviewHold } from '../src/app/api/coach/clients/[id]/holds/route';
import { GET as getAssessment } from '../src/app/api/coach/assessments/[id]/route';
import { GET as getClients } from '../src/app/api/coach/clients/route';
import { POST as publish } from '../src/app/api/coach/programmes/[id]/publish/route';
import { POST as saveAssessment } from '../src/app/api/assessment/route';

const ORIGIN = 'http://localhost:3000';
const CLIENT = 'hold_client@test.internal';
const COACH = 'hold_coach@test.internal';
process.env.APP_ORIGIN ||= ORIGIN;

const answers = {
  firstName: 'Ada', whatsappNumber: '+2348000000000', mainGoal: 'Build muscle', gymExperience: 'New',
  trainingLocation: 'A gym', daysPerWeek: '3 days', ageRange: '18–24', medicalClearance: 'No', readySevenDays: 'Yes',
};
const PAIN = 'Current pain or injury reported (BS-02: Yes)';

let clientId = '';
let coachCookie = '';
let clientCookie = '';

const request = (cookie: string, data?: object, origin = ORIGIN) => new Request(`${ORIGIN}/api`, data
  ? { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie }, body: JSON.stringify(data) }
  : { headers: { Cookie: cookie } });
const context = () => ({ params: Promise.resolve({ id: clientId }) });

async function openHolds() {
  return (await (await getAssessment(request(coachCookie), context())).json()).holds;
}

async function decide(changes: object = {}, cookie = coachCookie, origin?: string) {
  const [hold] = await openHolds();
  const response = await reviewHold(request(cookie, {
    source: hold?.source, hold: hold?.hold, reasons: hold?.reasons, decision: 'RESOLVE',
    note: 'Physio letter reviewed', evidence: 'Physio letter, 20 December', ...changes,
  }, origin), context());
  return { status: response.status, data: await response.json() };
}

const eligibility = async () => (await db().registrantScreening.findUnique({ where: { userId: clientId } }))?.eligibility;
const assessment = async () => (await db().clientAssessment.findUnique({ where: { userId: clientId } }))?.status;
const setScreening = (data: object) => db().registrantScreening.create({ data: { ...answers, userId: clientId, ...data } });
const submit = async (data: object, isSubmitted = true) => {
  const response = await saveAssessment(request(clientCookie, { answers: data, isSubmitted }));
  assert.equal(response.status, 200);
};
const pay = () => db().membership.create({
  data: { userId: clientId, status: 'ACTIVE_RENEWING', paidThrough: new Date(Date.now() + 86_400_000) },
});

beforeEach(async () => {
  await db().user.deleteMany({ where: { email: { in: [CLIENT, COACH] } } });
  const coach = await db().user.create({ data: { email: COACH, role: 'COACH' } });
  const client = await db().user.create({ data: { email: CLIENT } });
  clientId = client.id;
  coachCookie = (await issueUserSession(coach.id)).cookieHeader;
  clientCookie = (await issueUserSession(client.id)).cookieHeader;
});

after(async () => {
  await db().user.deleteMany({ where: { email: { in: [CLIENT, COACH] } } });
  await db().$disconnect();
});

test('Only a signed-in coach on this site can review a hold', async () => {
  await setScreening({ medicalClearance: 'Yes', eligibility: 'SAFETY_HOLD' });
  assert.equal((await decide({}, '')).status, 401);
  assert.equal((await decide({}, clientCookie)).status, 403);
  assert.equal((await decide({}, coachCookie, 'https://elsewhere.test')).status, 403);
  assert.equal(await eligibility(), 'SAFETY_HOLD');
  assert.equal(await db().holdReview.count({ where: { userId: clientId } }), 0);
});

test('Keeping a hold records who, why and when, and shows the client only the message meant for them', async () => {
  await setScreening({ medicalClearance: 'Yes', eligibility: 'SAFETY_HOLD' });
  const { status, data } = await decide({
    decision: 'KEEP_HOLD', note: 'Private: knee history', evidence: '', clientMessage: 'Please ask your doctor for exercise advice.',
  });
  assert.equal(status, 200);
  assert.equal(await eligibility(), 'SAFETY_HOLD');
  assert.equal(data.holdReviews.length, 1);
  assert.equal(data.holdReviews[0].reviewerEmail, COACH);
  assert.equal(data.holdReviews[0].note, 'Private: knee history');
  assert.ok(data.holdReviews[0].createdAt);

  const snapshot = await getAccountSnapshot(clientId);
  assert.equal(snapshot.status, 'safety');
  assert.equal(snapshot.statusDescription, 'Please ask your doctor for exercise advice.');
  assert.ok(!JSON.stringify(snapshot).includes('knee history'));
});

test('Clearing a safety hold needs a reason and evidence', async () => {
  await setScreening({ medicalClearance: 'Unsure', eligibility: 'SAFETY_HOLD' });
  assert.equal((await decide({ note: '  ' })).status, 400);
  const missing = await decide({ evidence: '  ' });
  assert.equal(missing.data.error, 'EVIDENCE_REQUIRED');
  assert.equal(await eligibility(), 'SAFETY_HOLD');
  assert.equal((await decide()).status, 200);
  assert.equal(await eligibility(), 'CLEAR');
  assert.equal((await getAccountSnapshot(clientId)).status === 'safety', false);
});

test('Clearing one hold leaves the others in place', async () => {
  await setScreening({
    medicalClearance: 'Yes', trainingLocation: 'Home without equipment', readySevenDays: 'No', ageRange: '16–17', eligibility: 'SAFETY_HOLD',
  });
  for (const next of ['EQUIPMENT_HOLD', 'NOT_READY', 'GUARDIAN_PENDING']) {
    assert.equal((await decide()).status, 200);
    assert.equal(await eligibility(), next);
  }
  const guardian = await decide();
  assert.equal(guardian.status, 403);
  assert.equal(guardian.data.error, 'HOLD_CANNOT_BE_RESOLVED_HERE');
  assert.equal(await eligibility(), 'GUARDIAN_PENDING');
});

test('Under-16s cannot be cleared', async () => {
  await setScreening({ ageRange: 'Under 16', eligibility: 'UNDER_16' });
  assert.equal((await decide()).data.error, 'HOLD_CANNOT_BE_RESOLVED_HERE');
  assert.equal(await eligibility(), 'UNDER_16');
});

test('A decision based on outdated answers is refused', async () => {
  await setScreening({ medicalClearance: 'Yes', eligibility: 'SAFETY_HOLD' });
  const stale = await decide({ reasons: ['Something else'] });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.error, 'HOLD_CHANGED');
  assert.equal((await decide()).status, 200);
  assert.equal((await decide({ source: 'REGISTRATION', hold: 'SAFETY_HOLD', reasons: [] })).data.error, 'HOLD_CHANGED');
  assert.equal(await db().holdReview.count({ where: { userId: clientId } }), 1);
});

test('Two decisions at once record and apply only one clearance', async () => {
  await setScreening({ medicalClearance: 'Yes', readySevenDays: 'No', eligibility: 'SAFETY_HOLD' });
  const [hold] = await openHolds();
  const input = { source: hold.source, hold: hold.hold, reasons: hold.reasons, decision: 'RESOLVE', note: 'Reviewed', evidence: 'Letter' };
  const responses = await Promise.all([1, 2].map(() => reviewHold(request(coachCookie, input), context())));
  assert.equal(responses.filter(response => response.status === 200).length, 1);
  assert.equal(await eligibility(), 'NOT_READY');
  assert.equal(await db().holdReview.count({ where: { userId: clientId } }), 1);
});

test('Clearing an assessment hold returns it for review without publishing, and a new safety answer reopens it', async () => {
  await setScreening({});
  await pay();
  await submit({ 'BS-02': 'Yes', 'BS-03': 'No', 'BS-04': 'No' });
  assert.equal(await assessment(), 'SAFETY_HELD');
  const [hold] = await openHolds();
  assert.deepEqual(hold.reasons, [PAIN]);

  assert.equal((await decide()).status, 200);
  assert.equal(await assessment(), 'SUBMITTED');
  assert.equal(await db().programmeDraft.count({ where: { clientUserId: clientId } }), 0);
  assert.equal((await getAccountSnapshot(clientId)).status, 'review');

  // Saving the same answers again does not undo Sahmi's decision.
  await submit({ 'BS-02': 'Yes', 'BS-03': 'No', 'BS-04': 'No' });
  assert.equal(await assessment(), 'SUBMITTED');

  await submit({ 'BS-02': 'Yes', 'BS-03': 'No', 'BS-04': 'Yes' });
  assert.equal(await assessment(), 'SAFETY_HELD');
});

test('A new safety answer pauses a client whose plan is already approved', async () => {
  await setScreening({});
  await pay();
  await submit({ 'BS-02': 'No', 'BS-04': 'No' });
  await db().clientAssessment.update({ where: { userId: clientId }, data: { status: 'APPROVED' } });
  await submit({ 'BS-02': 'No', 'BS-04': 'No' });
  assert.equal(await assessment(), 'APPROVED');
  await submit({ 'BS-02': 'Yes', 'BS-04': 'No' }, false);
  assert.equal(await assessment(), 'SAFETY_HELD');
  assert.equal((await getAccountSnapshot(clientId)).status, 'safety');
});

test('A plan cannot be published while a registration safety or age hold is open', async () => {
  const input = { checksConfirmed: [true, true, true], training: [{ name: 'Squat' }], nutrition: [{ food: 'Rice' }] };
  await setScreening({ medicalClearance: 'Yes', ageRange: '16–17', eligibility: 'SAFETY_HOLD' });
  assert.equal((await publish(request(coachCookie, input), context())).status, 403);
  assert.equal((await decide()).status, 200);
  const minor = await publish(request(coachCookie, input), context());
  assert.equal((await minor.json()).error, 'AGE_HOLD_ACTIVE');
  assert.equal(await db().programmeDraft.count({ where: { clientUserId: clientId } }), 0);
});

test('A plan is published only after the client submits the assessment, and long preparation steps are kept', async () => {
  await setScreening({});
  await pay();
  const steps = Array.from({ length: 60 }, (_, index) => `Step ${index + 1}: stir the stew and check the heat.`).join('\n');
  const nutrition = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Supper'].map(meal => ({ meal, food: 'Rice', steps }));
  const input = { checksConfirmed: [true, true, true], training: [{ name: 'Squat' }], nutrition };
  assert.ok(JSON.stringify(input).length > 8192);
  assert.equal((await (await publish(request(coachCookie, input), context())).json()).error, 'ASSESSMENT_NOT_SUBMITTED');
  await submit({ 'BS-02': 'No' }, false);
  assert.equal((await (await publish(request(coachCookie, input), context())).json()).error, 'ASSESSMENT_NOT_SUBMITTED');
  assert.equal(await db().programmeDraft.count({ where: { clientUserId: clientId } }), 0);

  await submit({ 'BS-02': 'No', 'BS-04': 'No' });
  assert.equal((await publish(request(coachCookie, input), context())).status, 200);
  const plan = await db().programmeDraft.findFirstOrThrow({ where: { clientUserId: clientId, isPublished: true } });
  assert.deepEqual(plan.nutritionJson, nutrition);
});

test('The client list shows registration holds', async () => {
  await setScreening({ medicalClearance: 'Yes', eligibility: 'SAFETY_HOLD' });
  const { clients } = await (await getClients(request(coachCookie))).json();
  const client = clients.find((item: { id: string }) => item.id === clientId);
  assert.equal(client.status, 'Safety hold');
  assert.equal(client.holds.length, 1);
});
