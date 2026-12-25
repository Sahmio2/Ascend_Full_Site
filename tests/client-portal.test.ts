import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import 'dotenv/config';
import { db } from '../src/server/db';
import { issueUserSession } from '../src/server/auth';
import { listClients } from '../src/server/coach';
import { publishedPlanFor, type PlanClient } from '../src/server/client-plan';
import { getActivity, getInbox } from '../src/server/activity';
import { getKnownFoods, getMealDay, weekOfFood } from '../src/server/meals';
import { getAchievements, getProgress, liftTrends } from '../src/server/progress';
import { getTrainingWeek, getWorkoutData } from '../src/server/workouts';
import { GET as readWorkouts, POST as changeWorkouts } from '../src/app/api/client/workouts/route';
import { POST as recordMeal } from '../src/app/api/client/meals/route';
import { DELETE as deleteFood, POST as addFood } from '../src/app/api/client/foods/route';
import { DELETE as deleteWeighIn, POST as addWeighIn } from '../src/app/api/client/weigh-ins/route';
import { POST as sendMessage } from '../src/app/api/client/messages/route';
import { POST as changeActivity } from '../src/app/api/coach/clients/[id]/activity/route';
import { emptyPlan } from '../src/features/ascend/coach/plan';
import { EXERCISES, FOODS } from '../src/features/ascend/coach/planLibrary';
import { dayKey, nextWorkout } from '../src/features/ascend/portal/view';
import { restSeconds, setText, workoutFrom } from '../src/features/ascend/portal/workout';

const ORIGIN = 'http://localhost:3000';
const CLIENT = 'portal_client@test.internal';
const OTHER = 'portal_other@test.internal';
const COACH = 'portal_coach@test.internal';
const EMAILS = [CLIENT, OTHER, COACH];
process.env.APP_ORIGIN ||= ORIGIN;

let clientId = '';
let otherId = '';
let coachId = '';
let clientCookie = '';
let otherCookie = '';
let coachCookie = '';

type Handler = (request: Request) => Promise<Response>;
const request = (cookie: string, method: string, data?: object, origin = ORIGIN) => new Request(`${ORIGIN}/api`, {
  method, headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie }, body: data && JSON.stringify(data),
});
const read = async (response: Response) => ({ status: response.status, ok: response.ok, data: await response.json().catch(() => null) });
const call = async (handler: Handler, method: string, data?: object, cookie = clientCookie, origin?: string) =>
  read(await handler(request(cookie, method, data, origin)));
const workout = (data: object, cookie?: string) => call(changeWorkouts, 'POST', data, cookie);
const coach = async (data: object, cookie = coachCookie, id = clientId) =>
  read(await changeActivity(request(cookie, 'POST', data), { params: Promise.resolve({ id }) }));
const client = async (id = clientId) => (await publishedPlanFor(id)) as PlanClient;

function plan() {
  const value = emptyPlan();
  const press = { ...EXERCISES[0], name: 'Leg press', sets: '2', swap: 'Goblet squat' };
  value.training[0] = { day: 'Monday', focus: 'Legs', exercises: [press, { ...EXERCISES[0], name: 'Plank', sets: '1', reps: '30 sec', swap: '' }] };
  value.training[2] = { day: 'Wednesday', focus: 'Again', exercises: [press] };
  value.nutrition[0].foods.push({ ...FOODS[0] });
  value.nutrition[1].foods.push({ ...FOODS[0] });
  return value;
}

async function createClient(email: string) {
  const { training, nutrition } = plan();
  const user = await db().user.create({
    data: {
      email,
      membership: { create: { status: 'ACTIVE_RENEWING', paidThrough: new Date(Date.now() + 86_400_000), priorityMessagesRemaining: 2 } },
      assessment: { create: { status: 'APPROVED' } },
      screening: {
        create: {
          firstName: 'Tunde', whatsappNumber: '+2348000000000', mainGoal: 'Build muscle', gymExperience: 'New',
          trainingLocation: 'A gym', daysPerWeek: '3 days', ageRange: '18–24', medicalClearance: 'No', readySevenDays: 'Yes',
        },
      },
      programmes: { create: { version: '1', isPublished: true, publishedAt: new Date(Date.now() - 60_000), trainingJson: training as object[], nutritionJson: nutrition as object[], coachNotes: 'Private' } },
    },
  });
  return { id: user.id, cookie: (await issueUserSession(user.id)).cookieHeader };
}

async function clear() {
  const user = { email: { in: EMAILS } };
  await db().observation.deleteMany({ where: { user } });
  await db().achievementAward.deleteMany({ where: { user } });
  await db().user.deleteMany({ where: user });
}

beforeEach(async () => {
  await clear();
  ({ id: clientId, cookie: clientCookie } = await createClient(CLIENT));
  ({ id: otherId, cookie: otherCookie } = await createClient(OTHER));
  coachId = (await db().user.create({ data: { email: COACH, role: 'COACH' } })).id;
  coachCookie = (await issueUserSession(coachId)).cookieHeader;
});

after(async () => {
  await clear();
  await db().$disconnect();
});

const start = async (workoutId = 'monday', cookie?: string) => (await workout({ action: 'start', workoutId }, cookie)).data.session.id as string;
const set = (sessionId: string, slotId: string, setIndex: number, extra: object = {}, cookie?: string) =>
  workout({ action: 'log_set', sessionId, slotId, exerciseId: slotId, setIndex, weightKg: 40, reps: 10, completed: true, ...extra }, cookie);
const finish = (sessionId: string, cookie?: string) => workout({ action: 'finish', sessionId }, cookie);
async function fullWorkout(weightKg = 40) {
  const id = await start();
  await set(id, 'leg-press', 0, { weightKg });
  await set(id, 'leg-press', 1, { weightKg });
  await set(id, 'plank', 0, { weightKg: 0, reps: 30 });
  await finish(id);
  return id;
}

test('Only a signed-in client with an open plan, on this site, can record anything', async () => {
  const today = dayKey(new Date());
  const actions: [Handler, object][] = [
    [changeWorkouts, { action: 'start', workoutId: 'monday' }],
    [recordMeal, { day: today, meal: 'breakfast', status: 'PLANNED' }],
    [addFood, { day: today, foods: [{ requestId: randomUUID(), name: 'Rice', grams: 100, state: '' }] }],
    [addWeighIn, { requestId: randomUUID(), kg: 80 }],
    [sendMessage, { body: 'Hello' }],
  ];
  const refused = async (cookie: string, status: number, origin?: string) => {
    for (const [handler, data] of actions) assert.equal((await call(handler, 'POST', data, cookie, origin)).status, status);
  };
  await refused('', 401);
  await refused(coachCookie, 403);
  await refused(clientCookie, 403, 'https://elsewhere.test');
  await db().registrantScreening.update({ where: { userId: clientId }, data: { eligibility: 'SAFETY_HOLD' } });
  await refused(clientCookie, 403);
  assert.equal((await call(readWorkouts, 'GET')).status, 403);
  await db().registrantScreening.update({ where: { userId: clientId }, data: { eligibility: 'CLEAR' } });
  await db().membership.update({ where: { userId: clientId }, data: { paidThrough: new Date(Date.now() - 1000) } });
  await refused(clientCookie, 403);
  assert.equal(await db().clientWorkoutSession.count({ where: { userId: clientId } }), 0);
  assert.equal(await db().dailyMealLog.count({ where: { userId: clientId } }), 0);
});

test('A workout is logged from the plan and finished as complete', async () => {
  const id = await start();
  assert.equal(await start(), id, 'starting again opens the same workout');
  assert.equal((await workout({ action: 'start', workoutId: 'wednesday' })).data.error, 'WORKOUT_OPEN');
  assert.equal((await workout({ action: 'start', workoutId: 'tuesday' })).status, 404);
  await set(id, 'leg-press', 0);
  await set(id, 'leg-press', 0, { weightKg: 42.5 });
  assert.equal((await getWorkoutData(clientId)).open?.setLogs.length, 1, 'saving a set again changes it');
  assert.equal((await getTrainingWeek(clientId)).open?.workoutId, 'monday');
  await set(id, 'leg-press', 1);
  await set(id, 'plank', 0, { weightKg: 0, reps: 30 });
  assert.deepEqual((await finish(id)).data.saved, true);
  assert.equal((await db().clientWorkoutSession.findUnique({ where: { id } }))?.status, 'COMPLETED');
  assert.equal((await set(id, 'leg-press', 0)).data.error, 'SESSION_CLOSED');

  const { open, previous } = await getWorkoutData(clientId);
  assert.equal(open, null);
  assert.deepEqual(previous['leg-press'].rows, [{ kg: '42.5', reps: 10 }, { kg: '40', reps: 10 }]);
  assert.deepEqual((await getTrainingWeek(clientId)).finished.map(item => item.workoutId), ['monday']);
});

test('Two quick taps start one workout', async () => {
  const ids = await Promise.all([start(), start()]);
  assert.equal(ids[0], ids[1]);
  assert.equal(await db().clientWorkoutSession.count({ where: { userId: clientId } }), 1);
});

test('An unfinished workout is partial, and an empty one leaves nothing behind', async () => {
  const partial = await start();
  await set(partial, 'leg-press', 0);
  await finish(partial);
  assert.equal((await db().clientWorkoutSession.findUnique({ where: { id: partial } }))?.status, 'PARTIAL');
  const empty = await start();
  assert.equal((await finish(empty)).data.saved, false);
  assert.equal(await db().clientWorkoutSession.count({ where: { userId: clientId } }), 1);
});

test('Only exercises and swaps in the plan can be logged, and never in someone else’s workout', async () => {
  const id = await start();
  assert.equal((await set(id, 'leg-press', 0, { exerciseId: 'goblet-squat' })).data.setLog.exerciseName, 'Goblet squat');
  assert.equal((await set(id, 'leg-press', 0, { exerciseId: 'deadlift' })).data.error, 'UNKNOWN_EXERCISE');
  assert.equal((await set(id, 'plank', 0, { exerciseId: 'goblet-squat' })).data.error, 'UNKNOWN_EXERCISE');
  assert.equal((await set(id, 'leg-press', 0, {}, otherCookie)).status, 404);
  assert.equal((await finish(id, otherCookie)).status, 404);
  for (const bad of [{ weightKg: -1 }, { reps: 0 }, { reps: 1.5 }]) assert.equal((await set(id, 'leg-press', 0, bad)).status, 400);
});

test('Pain holds the exercise in every workout until Sahmi reviews it', async () => {
  const id = await start();
  const place = { sessionId: id, slotId: 'leg-press', exerciseId: 'leg-press' };
  await workout({ action: 'add_note', ...place, body: 'Felt easy' });
  const { data } = await workout({ action: 'report_pain', ...place, body: 'Sharp pain in my knee' });
  assert.equal(data.held.length, 1);
  assert.equal((await set(id, 'leg-press', 0)).data.error, 'EXERCISE_ON_HOLD');
  assert.ok((await set(id, 'plank', 0)).ok);
  await finish(id);
  const later = await start('wednesday');
  assert.equal((await set(later, 'leg-press', 0)).data.error, 'EXERCISE_ON_HOLD');

  assert.deepEqual((await listClients()).find(item => item.id === clientId)?.pain, [{ exerciseName: 'Leg press', body: 'Sharp pain in my knee' }]);
  const [report] = (await getActivity(clientId)).pain;
  const review = { action: 'review_pain', id: report.id, text: 'Private decision' };
  assert.equal((await coach(review, clientCookie)).status, 403);
  assert.equal((await coach(review, coachCookie, otherId)).status, 409);
  assert.ok((await coach(review)).ok);
  assert.equal((await coach(review)).data.error, 'ALREADY_ANSWERED');
  assert.ok((await set(later, 'leg-press', 0)).ok);
  assert.ok(!JSON.stringify([await getWorkoutData(clientId), await getInbox(clientId), await getProgress(clientId)]).includes('Private decision'));
});

test('Meals are recorded, changed, taken back, and kept to the plan', async () => {
  const day = dayKey(new Date());
  const record = (data: object, cookie?: string) => call(recordMeal, 'POST', { day, meal: 'breakfast', ...data }, cookie);
  const status = async () => (await getMealDay(await client())).meals[0].status;
  assert.ok((await record({ status: 'PLANNED' })).ok);
  assert.equal(await status(), 'PLANNED');
  assert.ok((await record({ status: 'CHANGED', foods: [{ name: 'Yam', grams: 200, state: 'boiled' }] })).ok);
  assert.deepEqual((await getMealDay(await client())).meals[0].eaten, [{ name: 'Yam', grams: 200, state: 'boiled' }]);
  assert.deepEqual((await getKnownFoods(await client())).recent.map(food => food.name), ['Yam']);
  assert.ok((await record({ status: 'SKIPPED' })).ok);
  assert.deepEqual((await getMealDay(await client())).meals[0].eaten, []);
  assert.ok((await record({ status: 'NOT_RECORDED' })).ok);
  assert.equal(await status(), undefined);
  assert.equal(await db().mealAuditLog.count({ where: { userId: clientId } }), 4);

  const shift = (days: number) => dayKey(new Date(Date.now() + days * 86_400_000));
  assert.equal((await record({ status: 'PLANNED', day: shift(1) })).status, 400);
  assert.equal((await record({ status: 'PLANNED', day: shift(-14) })).status, 400);
  assert.equal((await record({ status: 'PLANNED', day: shift(-1) })).status, 404, 'the plan had not started');
  assert.equal((await record({ status: 'PLANNED', meal: 'dinner' })).status, 404);
  assert.equal((await record({ status: 'CHANGED', foods: [] })).status, 400);
  assert.equal((await getMealDay(await client(otherId))).recorded, 0);
});

test('Added foods save once and only their owner can remove them', async () => {
  const data = { day: dayKey(new Date()), foods: [{ requestId: randomUUID(), name: 'Banana', grams: 118, state: '' }] };
  await call(addFood, 'POST', data);
  await call(addFood, 'POST', data);
  const { extras } = await getMealDay(await client());
  assert.deepEqual(extras.map(food => [food.name, food.grams]), [['Banana', 118]]);
  assert.equal((await call(deleteFood, 'DELETE', { id: extras[0].id }, otherCookie)).status, 404);
  assert.ok((await call(deleteFood, 'DELETE', { id: extras[0].id })).ok);
  assert.equal((await getMealDay(await client())).extras.length, 0);
});

test('The shopping list adds seven days of each food', () => {
  const food = { ...FOODS[0], name: 'Rice', weighed: 'Cooked', grams: '100' };
  const meals = emptyPlan().nutrition;
  meals[0].foods.push(food, { ...food, weighed: 'Raw', grams: '10' });
  meals[1].foods.push({ ...food, name: 'rice ' });
  assert.deepEqual(weekOfFood(meals).map(item => [item.name, item.amount]), [['Rice', '1.4 kg cooked'], ['Rice', '70 g raw']]);
});

test('Weigh-ins save once, stay in range, and only their owner can remove them', async () => {
  const data = { requestId: randomUUID(), kg: 82.44 };
  await call(addWeighIn, 'POST', data);
  await call(addWeighIn, 'POST', data);
  assert.equal((await call(addWeighIn, 'POST', { requestId: randomUUID(), kg: 5 })).status, 400);
  const { weighIns } = await getProgress(clientId);
  assert.deepEqual(weighIns.map(item => item.kg), [82.4]);
  assert.equal((await call(deleteWeighIn, 'DELETE', { id: weighIns[0].id }, otherCookie)).status, 404);
  assert.ok((await call(deleteWeighIn, 'DELETE', { id: weighIns[0].id })).ok);
  assert.equal((await getProgress(clientId)).weighIns.length, 0);
});

test('Progress compares the first and latest workout, and counts finished workouts', async () => {
  await fullWorkout(40);
  assert.deepEqual((await getProgress(clientId)).lifts, []);
  await fullWorkout(45);
  const progress = await getProgress(clientId);
  assert.deepEqual([progress.lifts, progress.workouts], [[{ id: 'leg-press', name: 'Leg press', from: 40, to: 45 }], 2]);
  const { awards, groups } = await getAchievements(clientId);
  assert.deepEqual(awards.map(award => award.name), ['The Beginning']);
  assert.equal(groups.reduce((total, group) => total + group.earned, 0), 1);
  assert.deepEqual((await getAchievements(otherId)).awards, []);
  assert.deepEqual(liftTrends([]), []);
});

test('A client can send two messages, and Sahmi answers each once', async () => {
  assert.ok((await call(sendMessage, 'POST', { body: 'First' })).ok);
  assert.ok((await call(sendMessage, 'POST', { body: 'First' })).ok);
  assert.equal((await client()).messagesLeft, 1, 'a second tap does not use a message');
  assert.ok((await call(sendMessage, 'POST', { body: 'Second' })).ok);
  assert.equal((await call(sendMessage, 'POST', { body: 'Third' })).data.error, 'NO_MESSAGES_LEFT');
  assert.deepEqual((await listClients()).find(item => item.id === clientId)?.messages.toSorted(), ['First', 'Second']);

  const first = (await getInbox(clientId)).find(item => item.body === 'First')!;
  assert.equal((await coach({ action: 'reply', id: first.id, text: 'Hi' }, clientCookie)).status, 403);
  assert.equal((await coach({ action: 'reply', id: first.id, text: 'Hi' }, coachCookie, otherId)).status, 409);
  assert.ok((await coach({ action: 'reply', id: first.id, text: 'Hi' })).ok);
  assert.equal((await coach({ action: 'reply', id: first.id, text: 'Again' })).data.error, 'ALREADY_ANSWERED');
  assert.equal((await getInbox(clientId)).find(item => item.id === first.id)?.reply, 'Hi');
  assert.equal((await getInbox(otherId)).length, 0);
});

test('Sahmi’s next step shows on the client’s progress page', async () => {
  assert.equal((await coach({ action: 'next_step', text: 'Add 2.5 kg' }, clientCookie)).status, 403);
  assert.ok((await coach({ action: 'next_step', text: 'Add 2.5 kg' })).ok);
  assert.equal((await getProgress(clientId)).nextStep?.text, 'Add 2.5 kg');
  assert.equal((await getProgress(otherId)).nextStep, null);
});

test('The portal reads sets, rests and the next workout from the plan', () => {
  const { training } = plan();
  assert.equal(nextWorkout(training, 0, ['monday'])?.day.day, 'Wednesday');
  const twice = workoutFrom({ ...training[0], exercises: [training[0].exercises[0], training[0].exercises[0]] });
  assert.deepEqual(twice.exercises.map(item => item.id), ['leg-press', 'leg-press-2']);
  assert.deepEqual(['90 sec', '2 min', '1.5 minutes', '60', 'As needed'].map(restSeconds), [90, 120, 90, 60, 0]);
  assert.deepEqual([setText('40', 10), setText('0', 30, true), setText(0, 1)], ['40 kg × 10', '30 sec', '1 rep']);
});
