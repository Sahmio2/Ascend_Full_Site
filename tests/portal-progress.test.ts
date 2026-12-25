import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import catalogue from '../prisma/catalogue.json';
import { db } from '../src/server/db';
import { getAchievements, getProgress, liftTrends } from '../src/server/portal-progress';

const EMAILS = ['progress_a@test.internal', 'progress_b@test.internal'];
const NOW = new Date('2026-12-25T12:00:00Z');
const ago = (days: number) => new Date(+NOW - days * 86_400_000);
let userId = '';
let otherId = '';

const set = (setIndex: number, weightKg: number, more = {}) =>
  ({ exerciseId: 'row', slotId: 'row', exerciseName: 'Row', setIndex, weightKg, reps: 8, completed: true, ...more });
const session = (owner: string, completedAt: Date, sets: ReturnType<typeof set>[], status = 'COMPLETED') =>
  db().clientWorkoutSession.create({ data: { userId: owner, workoutId: 'a', workoutName: 'Pull day', startedAt: completedAt, completedAt, status, setLogs: { create: sets } } });
const weigh = (owner: string, value: number, measuredAt: Date, voidedAt?: Date) => db().observation.create({ data: {
  userId: owner, metric: 'BODYWEIGHT_KG', value, measuredAt, voidedAt, requestId: crypto.randomUUID(), payloadHash: 'x'.repeat(64) } });
const clean = async () => {
  const user = { email: { in: EMAILS } };
  await db().achievementAward.deleteMany({ where: { user } });
  await db().observation.deleteMany({ where: { user } });
  await db().user.deleteMany({ where: user });
};

beforeEach(async () => {
  await clean();
  userId = (await db().user.create({ data: { email: EMAILS[0] } })).id;
  otherId = (await db().user.create({ data: { email: EMAILS[1] } })).id;
});
after(async () => {
  await clean();
  await db().$disconnect();
});

test('A lift compares the heaviest working set of the first and latest workout in four weeks', async () => {
  await session(userId, ago(60), [set(0, 10)]);
  await session(userId, ago(20), [set(0, 25), set(1, 27.5), set(0, 60, { isWarmup: true }), set(2, 80, { completed: false })]);
  await session(userId, ago(2), [set(0, 30), set(1, 32.5)], 'PARTIAL');
  await session(otherId, ago(1), [set(0, 100)]);
  const { lifts, workouts } = await getProgress(userId, NOW);
  assert.deepEqual(lifts, [{ id: 'row', name: 'Row', from: 27.5, to: 32.5 }]);
  // A workout that ended early still shows its sets, but does not count as a completed workout.
  assert.equal(workouts, 1);
});

test('One workout is not a trend, swaps stay separate, and the most trained lifts come first', () => {
  const log = (exerciseId: string, sessionId: string, weightKg: number) => ({ exerciseId, exerciseName: exerciseId, sessionId, weightKg });
  assert.deepEqual(liftTrends([log('row', '1', 20), log('row', '1', 25), log('swap', '2', 40)]), []);
  assert.deepEqual(liftTrends([
    log('curl', '1', 8), log('row', '1', 30), log('row', '2', 35), log('curl', '3', 6), log('row', '3', 30),
  ]), [{ id: 'row', name: 'row', from: 30, to: 30 }, { id: 'curl', name: 'curl', from: 8, to: 6 }]);
});

test('Weigh-ins are the client’s own, oldest first, without removed ones', async () => {
  await weigh(userId, 80, ago(90));
  assert.deepEqual((await getProgress(userId, NOW)).weighIns.map(item => item.kg), [80]);
  await weigh(userId, 72.4, ago(1));
  await weigh(userId, 74, ago(27));
  await weigh(userId, 40, ago(3), NOW);
  await weigh(otherId, 99, ago(2));
  assert.deepEqual((await getProgress(userId, NOW)).weighIns.map(item => item.kg), [74, 72.4]);
});

test('Finished workouts never create an award, and the whole catalogue is listed', async () => {
  for (let day = 1; day <= 10; day++) await session(userId, ago(day), [set(0, 200)]);
  const { groups, awards } = await getAchievements(userId);
  assert.deepEqual([awards.length, groups.reduce((sum, group) => sum + group.earned, 0)], [0, 0]);
  assert.equal(groups.reduce((sum, group) => sum + group.families.flatMap(family => family.levels).length, 0), 96);
  assert.equal(groups.find(group => group.name === 'Forge')?.families.length, 5);
});

test('A saved award shows once in its group, and only for the client who earned it', async () => {
  const group = catalogue.groups.find(item => item.name === 'Forge')!;
  const definition = catalogue.definitions.find(item => item.id === 'atlas-i')!;
  await db().achievementGroup.upsert({ where: { id: group.id }, create: group, update: {} });
  await db().achievementDefinition.upsert({ where: { id: definition.id }, create: definition, update: {} });
  await db().achievementAward.create({ data: { userId, definitionId: definition.id, eventKey: 'once', evidence: {}, ruleVersion: 1, awardedAt: ago(3) } });
  const { groups, awards } = await getAchievements(userId);
  const forge = groups.find(item => item.id === group.id)!;
  const atlas = forge.families.find(family => family.levels.some(level => level.id === 'atlas-i'))!;
  assert.deepEqual([awards.map(item => item.name), forge.earned, atlas.current.name], [['Atlas I'], 1, 'Atlas II']);
  assert.equal((await getAchievements(otherId)).awards.length, 0);
});
