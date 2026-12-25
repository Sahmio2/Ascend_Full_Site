import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import { db } from '../src/server/db';
import { issueUserSession } from '../src/server/auth';
import { calendarDay, getCalendar } from '../src/server/client-portal';
import { getMealDay, knownFoods, weekOfFood } from '../src/server/portal-meals';
import { mealsFrom, mealToRecord } from '../src/features/ascend/portal/screens/plan-data';
import { POST as postMeal } from '../src/app/api/client/meals/route';
import { DELETE as deleteFood, POST as postFood } from '../src/app/api/client/foods/route';
import { GET as getActivity } from '../src/app/api/coach/clients/[id]/activity/route';

const ORIGIN = 'http://localhost:3000';
process.env.APP_ORIGIN ||= ORIGIN;
const EMAILS = ['meals_client@test.internal', 'meals_other@test.internal', 'meals_coach@test.internal'];
const NUTRITION = [
  { meal: 'Breakfast', food: 'Oats · dry', amount: '70 g', other: 'Boiled eggs · 100 g', time: '07:30' },
  { meal: 'Lunch', food: 'Jollof and chicken', ingredients: [{ name: 'White rice, dry', grams: '100' }, { name: 'Pepper', amount: '2 pieces' }] },
  { meal: 'Dinner', food: 'Eba', amount: '180 g', other: 'Boiled eggs · 50 g' },
];
const today = getCalendar().day;
const client = { userId: '', programme: { nutritionJson: NUTRITION as unknown, publishedAt: new Date('2026-01-01') } };
let otherId = '';
let cookie = '';
let otherCookie = '';
let coachCookie = '';

const clean = () => db().user.deleteMany({ where: { email: { in: EMAILS } } });
const call = (route: (request: Request) => Promise<Response>, method: string, data: object, as = cookie, origin = ORIGIN) =>
  route(new Request(`${ORIGIN}/api`, { method, headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: as }, body: JSON.stringify(data) }));
const meal = (status: string, more = {}) => call(postMeal, 'POST', { date: today, mealType: 'LUNCH', mealName: 'Lunch', status, ...more });
const food = (name: string, more = {}) => ({ requestId: crypto.randomUUID(), name, grams: 120, ...more });

beforeEach(async () => {
  await clean();
  // One at a time, so the setup does not deadlock with test files running beside it.
  const create = (email: string, role: 'CLIENT' | 'COACH') => db().user.create({ data: { email, role } });
  const user = await create(EMAILS[0], 'CLIENT');
  const other = await create(EMAILS[1], 'CLIENT');
  const coach = await create(EMAILS[2], 'COACH');
  client.userId = user.id;
  otherId = other.id;
  [cookie, otherCookie, coachCookie] = (await Promise.all([user, other, coach].map(item => issueUserSession(item.id)))).map(item => item.cookieHeader);
});
after(async () => {
  await clean();
  await db().$disconnect();
});

test('Each meal keeps its own record, and an unrecorded meal is not a skipped one', async () => {
  await meal('CHANGED', { customFoods: [{ name: 'Moi moi', grams: 120, state: 'steamed' }] });
  const data = await getMealDay(client);
  assert.deepEqual(data.meals.map(item => item.status), [undefined, 'CHANGED', undefined]);
  assert.equal(data.recorded, 1);
  assert.deepEqual(data.meals[1].eaten, [{ name: 'Moi moi', grams: 120, state: 'steamed' }]);
});

test('Meals follow the clock when every one has a time, and keep the plan’s order otherwise', () => {
  const plan = [{ meal: 'Dinner', time: '19:00' }, { meal: 'Snack', time: '16:00' }];
  assert.deepEqual(mealsFrom(plan).map(item => [item.name, item.key]), [['Snack', 'meal-2'], ['Dinner', 'meal-1']]);
  assert.deepEqual(mealsFrom([...plan, { meal: 'Lunch' }]).map(item => item.name), ['Dinner', 'Snack', 'Lunch']);
  const at = (time: string) => mealToRecord(mealsFrom(plan), today, new Date(`${today}T${time}:00+01:00`))?.name;
  assert.deepEqual([at('08:00'), at('17:00'), at('20:00')], ['Snack', 'Snack', 'Dinner']);
});

test('Preparation steps are read one per line, without typed numbers', () => {
  const steps = (value: unknown) => mealsFrom([{ meal: 'Lunch', steps: value }])[0].steps;
  assert.deepEqual(steps('1. Boil the beans.\n\n 2) Add 200 g rice.\n3 cups of water go in last.'), ['Boil the beans.', 'Add 200 g rice.', '3 cups of water go in last.']);
  assert.deepEqual([steps(undefined), steps({}), steps(' ')], [[], [], []]);
});

test('The week marks a day as complete only when every planned meal is recorded', async () => {
  const mark = async () => { const data = await getMealDay(client); return data.progress[data.dates.map(calendarDay).indexOf(today)]; };
  assert.equal(await mark(), 'none');
  await meal('SKIPPED');
  assert.equal(await mark(), 'some');
  await meal('PLANNED', { mealType: 'BREAKFAST', mealName: 'Breakfast' });
  await meal('PLANNED', { mealType: 'DINNER', mealName: 'Dinner' });
  assert.equal(await mark(), 'all');
});

test('A changed meal later marked eaten no longer lists the other foods', async () => {
  await meal('CHANGED', { customFoods: [{ name: 'Moi moi', grams: 120 }] });
  assert.equal((await meal('PLANNED')).status, 200);
  const lunch = (await getMealDay(client)).meals[1];
  assert.deepEqual([lunch.status, lunch.eaten], ['PLANNED', []]);
});

test('Food and meals cannot be recorded before the day starts', async () => {
  const date = calendarDay(new Date(Date.now() + 2 * 86_400_000));
  assert.equal((await meal('PLANNED', { date })).status, 400);
  assert.equal((await call(postFood, 'POST', { date, foods: [food('Bread')] })).status, 400);
});

test('Extra food is saved once per request, and only its owner can remove it', async () => {
  const data = { date: today, foods: [food('Fried plantain', { state: 'fried' }), food('Groundnuts', { grams: 30.5 })] };
  assert.equal((await call(postFood, 'POST', data)).status, 200);
  assert.equal((await call(postFood, 'POST', data)).status, 200);
  const { extras, recorded } = await getMealDay(client);
  assert.deepEqual(extras.map(item => item.grams).sort((a, b) => a - b), [30.5, 120]);
  // Extra food is not an update to a planned meal.
  assert.equal(recorded, 0);
  assert.equal((await getMealDay({ ...client, userId: otherId })).extras.length, 0);
  assert.equal((await call(deleteFood, 'DELETE', { id: extras[0].id }, otherCookie)).status, 404);
  assert.equal((await call(deleteFood, 'DELETE', { id: extras[0].id })).status, 200);
  assert.equal((await getMealDay(client)).extras.length, 1);
});

test('Bad food, another site, a signed-out visitor and a held client are refused', async () => {
  const send = (foods: object[], as?: string, origin?: string) => call(postFood, 'POST', { date: today, foods }, as, origin);
  for (const bad of [food(' '), food('Bread', { grams: 0 }), food('Bread', { userId: otherId }), food('Bread', { requestId: 'x' })]) {
    assert.equal((await send([bad])).status, 400);
  }
  assert.equal((await send([food('Bread')], cookie, 'https://other.example')).status, 403);
  assert.equal((await send([food('Bread')], '')).status, 401);
  await db().clientAssessment.create({ data: { userId: client.userId, status: 'SAFETY_HELD' } });
  assert.equal((await send([food('Bread')])).status, 403);
  assert.equal(await db().extraFood.count({ where: { userId: client.userId } }), 0);
});

test('A day before the current plan shows what was logged then, not the new plan', async () => {
  const { dates } = getCalendar();
  const monday = calendarDay(dates[0]);
  await db().dailyMealLog.create({ data: { userId: client.userId, date: monday, mealType: 'LUNCH', mealName: 'Old lunch', status: 'PLANNED' } });
  const later = { ...client, programme: { ...client.programme, publishedAt: new Date(+dates[1] + 3_600_000) } };
  const data = await getMealDay(later, monday);
  assert.deepEqual([data.planned, data.meals.length, data.logs.map(log => log.mealName)], [false, 0, ['Old lunch']]);
  assert.equal((await getMealDay(client, '2020-01-01')).day, today);
});

test('The shopping list adds up seven days and keeps amounts without grams as written', () => {
  assert.deepEqual(weekOfFood(NUTRITION), [
    { name: 'Oats · dry', amount: '490 g' }, { name: 'Boiled eggs', amount: '1.05 kg' }, { name: 'White rice, dry', amount: '700 g' },
    { name: 'Pepper', amount: '2 pieces a day' }, { name: 'Eba', amount: '1.26 kg' },
  ]);
  assert.deepEqual(weekOfFood(null), []);
});

test('Sahmi sees added food, and names typed before are suggested again', async () => {
  await call(postFood, 'POST', { date: today, foods: [food('Suya')] });
  const response = await getActivity(new Request(`${ORIGIN}/api/coach/clients/${client.userId}/activity`, { headers: { Cookie: coachCookie } }), { params: Promise.resolve({ id: client.userId }) });
  const { extraFoods } = await response.json();
  assert.deepEqual(extraFoods.map((item: { name: string; grams: number }) => [item.name, item.grams]), [['Suya', 120]]);
  const { names, recent } = await knownFoods(client);
  assert.deepEqual(recent, [{ name: 'Suya', grams: 120, state: '' }]);
  assert.ok(names.includes('Suya') && names.includes('White rice, dry'));
});
