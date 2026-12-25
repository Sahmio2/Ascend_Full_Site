import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import { db } from '../src/server/db';
import { getAccountSnapshot, issueUserSession } from '../src/server/auth';
import { getClient, listClients } from '../src/server/coach';
import { publishedPlanFor } from '../src/server/client-plan';
import { mealForNow, nextWorkout, prescription, weekOf } from '../src/features/ascend/portal/view';
import { PUT as savePlan } from '../src/app/api/coach/clients/[id]/plan/route';
import { POST as publishPlan } from '../src/app/api/coach/clients/[id]/plan/publish/route';
import { POST as saveAssessment } from '../src/app/api/assessment/route';
import { emptyPlan, moveItem, planProblems, type Plan } from '../src/features/ascend/coach/plan';
import { EXERCISES, FOODS } from '../src/features/ascend/coach/planLibrary';
import { completeAnswers } from './assessment-answers';

const ORIGIN = 'http://localhost:3000';
const CLIENT = 'plan_client@test.internal';
const COACH = 'plan_coach@test.internal';
process.env.APP_ORIGIN ||= ORIGIN;

let clientId = '';
let coachCookie = '';
let clientCookie = '';

const request = (cookie: string, method: string, data: object, origin = ORIGIN) => new Request(`${ORIGIN}/api`, {
  method, headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie }, body: JSON.stringify(data),
});
const context = () => ({ params: Promise.resolve({ id: clientId }) });
const read = async (response: Response) => ({ status: response.status, data: await response.json() });

function goodPlan(): Plan {
  const plan = emptyPlan();
  plan.training[0] = { day: 'Monday', focus: 'Push', exercises: [{ ...EXERCISES[0], swap: 'Goblet squat' }] };
  plan.nutrition[0].foods.push({ ...FOODS[0] });
  plan.notes = 'Private: start light';
  return plan;
}
const save = async (plan: object, savedAt: string | null, cookie = coachCookie, origin?: string) =>
  read(await savePlan(request(cookie, 'PUT', { plan, savedAt }, origin), context()));
const checked = { exercises: true, meals: true, health: true };
const publish = async (savedAt: string, checks: object = checked, cookie = coachCookie, origin?: string) =>
  read(await publishPlan(request(cookie, 'POST', { savedAt, checks }, origin), context()));
const rows = () => db().programmeDraft.findMany({ where: { clientUserId: clientId }, orderBy: { createdAt: 'asc' } });
const status = async () => (await db().clientAssessment.findUnique({ where: { userId: clientId } }))?.status;
const submit = async (answers: object = completeAnswers) =>
  assert.equal((await saveAssessment(request(clientCookie, 'POST', { answers, isSubmitted: true }))).status, 200);

beforeEach(async () => {
  await db().user.deleteMany({ where: { email: { in: [CLIENT, COACH] } } });
  const coach = await db().user.create({ data: { email: COACH, role: 'COACH' } });
  const client = await db().user.create({
    data: {
      email: CLIENT,
      membership: { create: { status: 'ACTIVE_RENEWING', paidThrough: new Date(Date.now() + 86_400_000) } },
      screening: {
        create: {
          firstName: 'Tunde', whatsappNumber: '+2348000000000', mainGoal: 'Build muscle', gymExperience: 'New',
          trainingLocation: 'A gym', daysPerWeek: '3 days', ageRange: '18–24', medicalClearance: 'No', readySevenDays: 'Yes',
        },
      },
    },
  });
  clientId = client.id;
  coachCookie = (await issueUserSession(coach.id)).cookieHeader;
  clientCookie = (await issueUserSession(client.id)).cookieHeader;
});

after(async () => {
  await db().user.deleteMany({ where: { email: { in: [CLIENT, COACH] } } });
  await db().$disconnect();
});

test('Only a signed-in coach on this site can save or publish a plan', async () => {
  await submit();
  const now = new Date().toISOString();
  for (const [cookie, origin, expected] of [['', ORIGIN, 401], [clientCookie, ORIGIN, 403], [coachCookie, 'https://elsewhere.test', 403]] as const) {
    assert.equal((await save(goodPlan(), null, cookie, origin)).status, expected);
    assert.equal((await publish(now, checked, cookie, origin)).status, expected);
  }
  assert.equal((await rows()).length, 0);
});

test('A plan needs a submitted assessment and no open hold', async () => {
  assert.equal((await save(goodPlan(), null)).data.error, 'ASSESSMENT_NOT_SUBMITTED');
  await submit();
  const { data } = await save(goodPlan(), null);
  for (const eligibility of ['SAFETY_HOLD', 'EQUIPMENT_HOLD', 'GUARDIAN_PENDING'] as const) {
    await db().registrantScreening.update({ where: { userId: clientId }, data: { eligibility } });
    assert.equal((await save(goodPlan(), data.plans.draft.savedAt)).data.error, 'CLIENT_ON_HOLD');
    assert.equal((await publish(data.plans.draft.savedAt)).data.error, 'CLIENT_ON_HOLD');
  }
  assert.equal(await status(), 'SUBMITTED');
  assert.equal((await rows())[0].isPublished, false);
});

test('A draft saves unfinished work, stays private, and is updated in place', async () => {
  await submit();
  const unfinished = goodPlan();
  unfinished.training[0].exercises[0].sets = '';
  const first = await save(unfinished, null);
  assert.equal(first.status, 200);
  assert.deepEqual(first.data.plans.draft.plan, unfinished);
  const second = await save(goodPlan(), first.data.plans.draft.savedAt);
  assert.deepEqual((await getClient(clientId))!.plans.draft?.plan, goodPlan());
  assert.equal((await rows()).length, 1);
  assert.equal(second.data.plans.live, null);
  assert.equal((await getAccountSnapshot(clientId)).status, 'review');
});

test('A save or publish from an outdated tab is refused', async () => {
  await submit();
  const { data } = await save(goodPlan(), null);
  assert.equal((await save(emptyPlan(), null)).data.error, 'PLAN_CHANGED');
  await new Promise(resolve => setTimeout(resolve, 5));
  await save({ ...goodPlan(), notes: 'Newer' }, data.plans.draft.savedAt);
  assert.equal((await save(emptyPlan(), data.plans.draft.savedAt)).data.error, 'PLAN_CHANGED');
  assert.equal((await publish(data.plans.draft.savedAt)).data.error, 'PLAN_CHANGED');
  assert.equal((await rows())[0].coachNotes, 'Newer');
});

test('Two first saves at once keep one draft, and publishing twice publishes once', async () => {
  await submit();
  const saves = await Promise.all([save(goodPlan(), null), save(goodPlan(), null)]);
  assert.deepEqual(saves.map(result => result.status).sort(), [200, 409]);
  const savedAt = saves.find(result => result.status === 200)!.data.plans.draft.savedAt;
  const published = await Promise.all([publish(savedAt), publish(savedAt)]);
  assert.deepEqual(published.map(result => result.status).sort(), [200, 409]);
  assert.equal((await rows()).filter(row => row.isPublished).length, 1);
});

test('Publishing needs a finished plan and all three checks', async () => {
  await submit();
  const { data } = await save(emptyPlan(), null);
  assert.equal((await publish(data.plans.draft.savedAt)).data.error, 'PLAN_NOT_READY');
  const ready = await save(goodPlan(), data.plans.draft.savedAt);
  assert.equal((await publish(ready.data.plans.draft.savedAt, { ...checked, health: false })).status, 400);
  assert.equal(await status(), 'SUBMITTED');
  assert.equal((await publish(ready.data.plans.draft.savedAt)).status, 200);
  assert.equal(await status(), 'APPROVED');
  const snapshot = await getAccountSnapshot(clientId);
  assert.equal(snapshot.status, 'active');
  assert.ok(!JSON.stringify(snapshot).includes('start light'));
});

test('A new version leaves the published plan in place until it replaces it', async () => {
  await submit();
  const group = async () => (await listClients()).find(client => client.id === clientId)?.group;
  assert.equal(await group(), 'submitted');
  const first = await publish((await save(goodPlan(), null)).data.plans.draft.savedAt);
  assert.equal(first.data.plans.live.version, '1');
  assert.equal(first.data.plans.draft, null);
  assert.equal(await group(), 'active');

  const changed = goodPlan();
  changed.training[0].exercises[0].reps = '12';
  const draft = await save(changed, null);
  assert.equal(draft.data.plans.draft.version, 2);
  assert.deepEqual(draft.data.plans.live.plan, goodPlan());
  assert.equal((await getAccountSnapshot(clientId)).status, 'active');

  const second = await publish(draft.data.plans.draft.savedAt);
  assert.equal(second.data.plans.live.version, '2');
  assert.deepEqual((await rows()).map(row => [row.version, row.isPublished]), [['1', false], ['2', true]]);
});

test('A new health answer pauses a published plan until Sahmi publishes again', async () => {
  await submit();
  await publish((await save(goodPlan(), null)).data.plans.draft.savedAt);
  await submit({ ...completeAnswers, LR04: { selected: ['Pain'] } });
  assert.equal((await getClient(clientId))!.canPlan, false);
  assert.equal((await save(goodPlan(), null)).data.error, 'CLIENT_ON_HOLD');

  // What clearing the hold does.
  await db().clientAssessment.update({ where: { userId: clientId }, data: { status: 'SUBMITTED' } });
  const client = (await getClient(clientId))!;
  assert.deepEqual([client.canPlan, client.approved, client.plans.live?.version], [true, false, '1']);
  assert.equal((await getAccountSnapshot(clientId)).status, 'review');
  assert.equal((await publish((await save(goodPlan(), null)).data.plans.draft.savedAt)).status, 200);
  assert.equal((await getAccountSnapshot(clientId)).status, 'active');
});

test('Plans from the earlier Coach Studio are never changed or shown wrongly', async () => {
  await submit();
  const old = { clientUserId: clientId, trainingJson: [{ name: 'Leg Press', sets: '3' }], nutritionJson: [{ meal: 'Lunch', food: 'Rice' }] };
  await db().programmeDraft.create({ data: { ...old, version: 'Active v1', isPublished: true, publishedAt: new Date() } });
  const oldDraft = await db().programmeDraft.create({ data: { ...old, version: 'Draft v2' } });
  const { plans } = (await getClient(clientId))!;
  assert.deepEqual([plans.draft, plans.live?.version, plans.live?.plan], [null, 'Active v1', null]);
  assert.equal((await save(goodPlan(), null)).status, 200);
  assert.deepEqual(await db().programmeDraft.findUnique({ where: { id: oldDraft.id } }), oldDraft);
});

test('A plan that is not in the expected shape is refused', async () => {
  await submit();
  const { training, nutrition, notes } = goodPlan();
  for (const plan of [
    { training: training.slice(1), nutrition, notes },
    { training: [...training].reverse(), nutrition, notes },
    { training, nutrition, notes: 'x'.repeat(4001) },
    { training, nutrition: nutrition.map(meal => ({ ...meal, foods: Array(31).fill(FOODS[0]) })), notes },
  ]) assert.equal((await save(plan, null)).data.error, 'INVALID_INPUT');
});

test('The plan page shows what the client said, with allergies beside the meals', async () => {
  await submit({ ...completeAnswers, HS01: 'Yes', 'HS01-categories': ['Food allergy or intolerance'], 'HS01-D-foods': 'Groundnuts' });
  const { told } = (await getClient(clientId))!;
  assert.deepEqual(told.meals[0], { label: 'Must exclude', answers: ['Groundnuts'] });
  assert.deepEqual(told.training[0], { label: 'Health', answers: ['Yes', 'Food allergy or intolerance'] });
});

test('Moving items keeps every other item in order', () => {
  const lists = [['a', 'b', 'c'], ['d']].map(list => list.map(name => ({ name })));
  const names = (result: { name: string }[][]) => result.map(list => list.map(item => item.name).join(''));
  assert.deepEqual(names(moveItem(lists, { list: 0, index: 0 }, { list: 0, index: 2 })), ['bac', 'd']);
  assert.deepEqual(names(moveItem(lists, { list: 0, index: 2 }, { list: 0, index: 0 })), ['cab', 'd']);
  assert.deepEqual(names(moveItem(lists, { list: 0, index: 1 }, { list: 1, index: 0 })), ['ac', 'bd']);
  assert.deepEqual(names(moveItem(lists, { item: { name: 'x' } }, { list: 1, index: 1 })), ['abc', 'dx']);
  assert.deepEqual(names(moveItem(lists, { list: 0, index: 1 }, 'remove')), ['ac', 'd']);
  assert.deepEqual(names(moveItem(lists, { list: 0, whole: true }, { list: 1, index: -1 })), ['d', 'abc']);
  assert.deepEqual(names(lists), ['abc', 'd']);
});

test('Problems name the day and what to fix', () => {
  assert.deepEqual(planProblems(emptyPlan()), ['Training: add at least one exercise.', 'Meals: add at least one food.']);
  assert.deepEqual(planProblems(goodPlan()), []);
  const plan = goodPlan();
  Object.assign(plan.training[0].exercises[0], { sets: '0', rest: ' ' });
  plan.nutrition[0].foods[0].grams = '';
  assert.deepEqual(planProblems(plan), [
    'Monday, Leg press: sets must be a whole number from 1 to 20.',
    'Monday, Leg press: add the rest.',
    'Breakfast, Oats: grams must be a number up to 5000.',
  ]);
});

test('A client sees only their published plan, never a draft or the private notes', async () => {
  await submit();
  const draft = await save(goodPlan(), null);
  assert.equal(await publishedPlanFor(clientId), null);

  const live = await publish(draft.data.plans.draft.savedAt);
  assert.equal(live.status, 200);
  const seen = await publishedPlanFor(clientId);
  assert.equal(seen?.firstName, 'Tunde');
  assert.equal(seen?.plan?.training[0].focus, 'Push');
  assert.ok(!JSON.stringify(seen).includes('Private'));

  const next = goodPlan();
  next.training[0].focus = 'Changed';
  assert.equal((await save(next, null)).status, 200);
  assert.equal((await publishedPlanFor(clientId))?.plan?.training[0].focus, 'Push');
});

test('A hold or an ended membership closes the plan', async () => {
  await submit();
  const draft = await save(goodPlan(), null);
  await publish(draft.data.plans.draft.savedAt);
  assert.ok(await publishedPlanFor(clientId));

  await db().registrantScreening.update({ where: { userId: clientId }, data: { eligibility: 'SAFETY_HOLD' } });
  assert.equal(await publishedPlanFor(clientId), null);
  await db().registrantScreening.update({ where: { userId: clientId }, data: { eligibility: 'CLEAR' } });
  assert.ok(await publishedPlanFor(clientId));
  await db().membership.update({ where: { userId: clientId }, data: { paidThrough: new Date(Date.now() - 1000) } });
  assert.equal(await publishedPlanFor(clientId), null);
});

test('The portal follows the Lagos day and finds the next workout and meal', () => {
  // 23:30 UTC on Sunday is already Monday in Lagos.
  const monday = weekOf(new Date('2026-12-20T23:30:00Z'));
  assert.equal(monday.todayIndex, 0);
  assert.equal(monday.dates[0].getUTCDate(), 21);
  assert.equal(monday.dates[6].getUTCDate(), 27);

  const plan = goodPlan();
  assert.deepEqual([nextWorkout(plan.training, 0)?.isToday, nextWorkout(plan.training, 1)?.day.day], [true, 'Monday']);
  assert.equal(nextWorkout(emptyPlan().training, 0), null);
  assert.equal(mealForNow(plan.nutrition, new Date('2026-12-21T19:00:00Z'))?.meal, 'Breakfast');
  assert.equal(prescription({ ...EXERCISES[0], sets: '1', reps: '8–12' }), '1 set · 8–12 reps · 90 sec rest');
  assert.equal(prescription({ ...EXERCISES[0], reps: '30 sec' }), '3 sets · 30 sec · 90 sec rest');
});
