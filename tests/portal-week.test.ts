import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import { db } from '../src/server/db';
import { getCalendar } from '../src/server/client-portal';
import { featuredWorkout, getTrainingWeek } from '../src/server/portal-week';

const EMAIL = 'portal_week@test.internal';
const row = [{ name: 'Row', sets: '3' }];
const programme = { trainingJson: [
  { id: 'push', name: 'Push day', exercises: row },
  { id: 'pull', name: 'Pull day', focus: 'Back', exercises: [...row, { name: 'Curl', sets: '2' }] },
] };
let userId = '';

const load = async (training: { trainingJson: unknown } = programme) => {
  const week = await getTrainingWeek({ userId, programme: training });
  return { week, featured: featuredWorkout(week) };
};
const session = (workoutId: string, workoutName: string, completedAt: Date | null, status = completedAt ? 'COMPLETED' : 'IN_PROGRESS') =>
  db().clientWorkoutSession.create({ data: { userId, workoutId, workoutName, completedAt, status } });
const schedule = (scheduledAt: Date, prescriptionId?: string) => db().workout.create({ data: { userId, scheduledAt, prescriptionId } });
const clean = async () => {
  await db().workout.deleteMany({ where: { user: { email: EMAIL } } });
  await db().user.deleteMany({ where: { email: EMAIL } });
};

beforeEach(async () => {
  await clean();
  userId = (await db().user.create({ data: { email: EMAIL } })).id;
});
after(async () => {
  await clean();
  await db().$disconnect();
});

test('Without a schedule, the client sees the next workout in the plan they have not done this week', async () => {
  assert.deepEqual([(await load()).featured?.state, (await load()).featured?.name], ['plan', 'Push day']);
  const { weekStart, start } = getCalendar();
  await session('push', 'Push day', weekStart);
  const { week, featured } = await load();
  assert.equal(week.completed, 1);
  // On a Monday that session was today, so today's result shows instead.
  assert.equal(featured?.name, +weekStart === +start ? 'Push day' : 'Pull day');
});

test('A workout in progress always comes first', async () => {
  await schedule(new Date(+getCalendar().end - 1000), 'push');
  await session('pull', 'Pull day', null);
  const { featured } = await load();
  assert.deepEqual([featured?.state, featured?.name, featured?.href], ['open', 'Pull day', '/client/workout-logger?workout=pull']);
});

test('The next scheduled workout is named only when the plan says which one it is', async () => {
  const later = new Date(+getCalendar().end - 1000);
  await schedule(later);
  assert.deepEqual([(await load()).featured?.state, (await load()).featured?.name], ['scheduled', 'Workout']);
  assert.equal((await load({ trainingJson: row })).featured?.name, 'Full Body A');
});

test('Doing the workout on its day completes it once, and a workout that ended early does not', async () => {
  const { start, end, now } = getCalendar();
  await schedule(new Date(+end - 1000));
  await session('pull', 'Pull day', now, 'PARTIAL');
  assert.equal((await load()).week.completed, 0);
  await session('pull', 'Pull day', start);
  const { week, featured } = await load();
  assert.deepEqual([week.completed, week.scheduled[0].done, week.scheduled[0].name], [1, true, 'Pull day']);
  assert.deepEqual([featured?.state, featured?.name], ['done', 'Pull day']);
});

test('A client with no workouts has nothing to show', async () => {
  assert.equal((await load({ trainingJson: [] })).featured, null);
});
