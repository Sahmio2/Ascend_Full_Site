import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import { db } from '../src/server/db';
import { issueUserSession } from '../src/server/auth';
import { readWorkoutProgramme } from '../src/features/ascend/portal/data/workoutProgramme';
import { GET as getWorkouts, POST as postWorkout } from '../src/app/api/client/workouts/route';
import { GET as getActivity } from '../src/app/api/coach/clients/[id]/activity/route';
import { GET as getClients } from '../src/app/api/coach/clients/route';
import { POST as reviewReport } from '../src/app/api/coach/clients/[id]/reports/route';

const ORIGIN = 'http://localhost:3000';
process.env.APP_ORIGIN ||= ORIGIN;
const CLIENT = 'workout_client@test.internal';
const OTHER = 'workout_other@test.internal';
const COACH = 'workout_coach@test.internal';
const EMAILS = { email: { in: [CLIENT, OTHER, COACH] } };
const SWAP = 'workout-screens-listed-swap';
const TRAINING = [
  { name: 'Lat Pulldown', sets: '2', reps: '8–12', rest: '90 s', swap: 'Close-Grip Pulldown', notes: 'Pull your elbows down.' },
  { name: 'Barbell Row', sets: '1', reps: '8–10', rest: '2 min', swap: '' },
];

let clientId = '';
let otherId = '';
let client = '';
let other = '';
let coach = '';
let sessionId = '';

const request = (cookie: string, data?: object, origin = ORIGIN) => new Request(`${ORIGIN}/api`, data
  ? { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie }, body: JSON.stringify(data) }
  : { headers: { Cookie: cookie } });
const send = async (data: object, cookie = client) => {
  const response = await postWorkout(request(cookie, data));
  return { status: response.status, data: await response.json() };
};
const state = async (cookie = client) => (await getWorkouts(request(cookie))).json();
const start = async () => (await send({ action: 'start_or_resume', workoutId: 'a', workoutName: 'Full Body A' })).data.session.id;
const log = (changes: object = {}) => send({
  action: 'log_set', sessionId, exerciseId: 'lat-pulldown', exerciseName: 'Lat Pulldown', setIndex: 0, weightKg: 35, reps: 10, ...changes,
});
const close = (status = 'COMPLETED') => send({ action: 'complete_session', sessionId, status });
const pain = (changes: object = {}, cookie = client) => send({
  action: 'report_pain', sessionId, slotId: 'lat-pulldown', exerciseId: 'lat-pulldown', body: 'Left shoulder', ...changes,
}, cookie);
const review = async (data: object, cookie = coach, id = clientId, origin?: string) => {
  const response = await reviewReport(request(cookie, data, origin), { params: Promise.resolve({ id }) });
  return { status: response.status, data: await response.json() };
};
const activity = async () => (await getActivity(request(coach), { params: Promise.resolve({ id: clientId }) })).json();

const clean = async () => {
  await db().clientWorkoutSession.deleteMany({ where: { user: EMAILS } });
  await db().user.deleteMany({ where: EMAILS });
  await db().exerciseSwap.deleteMany({ where: { note: SWAP } });
};

beforeEach(async () => {
  await clean();
  const make = async (email: string) => {
    const user = await db().user.create({ data: {
      email,
      membership: { create: { status: 'ACTIVE_RENEWING', paidThrough: new Date(Date.now() + 86_400_000) } },
      screening: { create: {
        firstName: 'Ada', whatsappNumber: '+2348000000000', mainGoal: 'Build muscle', gymExperience: 'New',
        trainingLocation: 'A gym', daysPerWeek: '3 days', ageRange: '18–24', medicalClearance: 'No', readySevenDays: 'Yes', eligibility: 'CLEAR',
      } },
      assessment: { create: { status: 'APPROVED' } },
      programmes: { create: { version: 'v1', isPublished: true, publishedAt: new Date(), trainingJson: TRAINING, nutritionJson: [] } },
    } });
    return [user.id, (await issueUserSession(user.id)).cookieHeader];
  };
  [clientId, client] = await make(CLIENT);
  [otherId, other] = await make(OTHER);
  coach = (await issueUserSession((await db().user.create({ data: { email: COACH, role: 'COACH' } })).id)).cookieHeader;
  sessionId = await start();
});

after(async () => {
  await clean();
  await db().$disconnect();
});

test('Programme swaps are read by name, and "none" is not a swap', () => {
  const swaps = (swap: string) => readWorkoutProgramme([{ name: 'Row', swap }])[0].exercises[0].swaps.map(item => item.id);
  assert.deepEqual(swaps('Goblet Squat, Split Squat'), ['goblet-squat', 'split-squat']);
  assert.deepEqual(swaps('None'), []);
  assert.deepEqual(swaps(''), []);
});

test('A client is offered, and can log, only swaps Sahmi approved for that exercise', async () => {
  await db().exerciseSwap.createMany({ data: [
    { sourceExerciseId: 'lat-pulldown', swappedExerciseId: 'single-arm-pulldown', swapName: 'Single-Arm Pulldown', note: SWAP },
    { sourceExerciseId: 'lat-pulldown', swappedExerciseId: 'rejected', swapName: 'Rejected', note: SWAP, isCoachApproved: false },
  ] });
  const { approvedSwaps } = await state();
  assert.deepEqual(approvedSwaps['lat-pulldown'].map((item: { name: string }) => item.name), ['Close-Grip Pulldown', 'Single-Arm Pulldown']);
  assert.deepEqual(approvedSwaps['barbell-row'], []);

  const swap = { exerciseId: 'close-grip-pulldown', exerciseName: 'Close-Grip Pulldown', isSwap: true };
  assert.equal((await log({ ...swap, targetExerciseId: 'lat-pulldown' })).status, 200);
  assert.equal((await log({ ...swap, targetExerciseId: 'barbell-row' })).status, 400);
  assert.equal((await log({ exerciseId: 'rejected', exerciseName: 'Rejected', isSwap: true, targetExerciseId: 'lat-pulldown' })).status, 400);
});

test('Swapping part-way keeps the sets already logged on the first exercise', async () => {
  await log();
  await log({ exerciseId: 'close-grip-pulldown', exerciseName: 'Close-Grip Pulldown', isSwap: true, targetExerciseId: 'lat-pulldown', setIndex: 1, weightKg: 30 });
  const { activeSession } = await state();
  assert.deepEqual(activeSession.setLogs.map((set: { exerciseName: string; setIndex: number }) => [set.exerciseName, set.setIndex]),
    [['Lat Pulldown', 0], ['Close-Grip Pulldown', 1]]);
});

test('Last time is kept per exercise done, and includes workouts that ended early', async () => {
  await log();
  await log({ exerciseId: 'close-grip-pulldown', exerciseName: 'Close-Grip Pulldown', isSwap: true, targetExerciseId: 'lat-pulldown', setIndex: 1, weightKg: 30 });
  await log({ exerciseId: 'barbell-row', exerciseName: 'Barbell Row', completed: false });
  await close('PARTIAL');
  const { previousPerformance } = await state();
  assert.deepEqual(previousPerformance['lat-pulldown'].rows, [['35', '10']]);
  assert.deepEqual(previousPerformance['close-grip-pulldown'].rows, [['30', '10']]);
  assert.equal(previousPerformance['barbell-row'], undefined);
});

test('A note is saved with its exercise and shown to Sahmi', async () => {
  const note = (changes: object, cookie = client) => send({
    action: 'add_note', sessionId, slotId: 'lat-pulldown', exerciseId: 'lat-pulldown', body: 'Bar was wide', ...changes,
  }, cookie);
  assert.equal((await note({})).status, 200);
  assert.equal((await note({ body: '   ' })).status, 400);
  assert.equal((await note({ slotId: 'made-up', exerciseId: 'made-up' })).status, 400);
  assert.equal((await note({ exerciseId: 'made-up' })).status, 400);
  assert.equal((await note({}, other)).status, 404);

  assert.deepEqual((await state()).activeSession.reports.map((item: { body: string }) => item.body), ['Bar was wide']);
  const { reports } = await activity();
  assert.deepEqual([reports.length, reports[0].exerciseName, reports[0].kind], [1, 'Lat Pulldown', 'NOTE']);
  assert.equal((await log()).status, 200, 'a note does not hold the exercise');
  await close();
  assert.equal((await note({})).status, 400);
});

test('Reporting pain stops that exercise now and in later workouts, and nothing else', async () => {
  await log();
  assert.equal((await pain()).status, 200);
  assert.deepEqual([(await log({ setIndex: 1 })).status, (await log({ setIndex: 1 })).data.error], [409, 'EXERCISE_ON_HOLD']);
  const swap = { exerciseId: 'close-grip-pulldown', exerciseName: 'Close-Grip Pulldown', isSwap: true, targetExerciseId: 'lat-pulldown', setIndex: 1 };
  assert.equal((await log(swap)).status, 409, 'a swap does not get round the hold');
  assert.equal((await log({ exerciseId: 'barbell-row', exerciseName: 'Barbell Row' })).status, 200);

  await close();
  sessionId = await start();
  assert.equal((await log()).status, 409);
  assert.deepEqual((await state()).heldExercises.map((item: { slotId: string }) => item.slotId), ['lat-pulldown']);
  assert.deepEqual((await state(other)).heldExercises, []);
});

test('Only Sahmi can take an exercise off hold, once, with a reason', async () => {
  await pain();
  const queue = (await (await getClients(request(coach))).json()).clients;
  assert.deepEqual(queue.find((item: { id: string }) => item.id === clientId).painReports, ['Lat Pulldown']);
  assert.deepEqual(queue.find((item: { id: string }) => item.id === otherId).painReports, []);

  const reportId = (await activity()).reports[0].id;
  const decision = { reportId, note: 'Spoke to Ada. Start lighter.' };
  assert.equal((await review(decision, '')).status, 401);
  assert.equal((await review(decision, client)).status, 403);
  assert.equal((await review(decision, coach, clientId, 'https://elsewhere.test')).status, 403);
  assert.equal((await review(decision, coach, otherId)).status, 409, 'the report must belong to that client');
  assert.equal((await review({ reportId, note: ' ' })).status, 400);
  assert.equal((await log()).status, 409);

  const done = await review(decision);
  assert.equal(done.status, 200);
  assert.deepEqual([done.data.reports[0].reviewNote, done.data.reports[0].reviewerEmail], [decision.note, COACH]);
  assert.equal((await log()).status, 200);
  assert.equal((await review(decision)).status, 409);
});
