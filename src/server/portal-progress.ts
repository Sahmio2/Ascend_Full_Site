import catalogue from '../../prisma/catalogue.json';
import { getCalendar } from './client-portal';
import { db } from './db';

const PERIOD_DAYS = 28;

/** What one client recorded over the last four weeks. Nothing here is estimated. */
export async function getProgress(userId: string, now = new Date()) {
  const week = getCalendar(now);
  const since = new Date(+week.start - PERIOD_DAYS * 86_400_000);
  const prisma = db();
  const [sets, workouts, recent, weighIns, lastWeighIn, meals, review] = await Promise.all([
    prisma.clientWorkoutSetLog.findMany({
      where: {
        completed: true, isWarmup: false, weightKg: { gt: 0 }, reps: { gt: 0 },
        session: { userId, status: { in: ['COMPLETED', 'PARTIAL'] }, completedAt: { gte: since } },
      },
      orderBy: [{ session: { completedAt: 'asc' } }, { sessionId: 'asc' }],
      select: { exerciseId: true, exerciseName: true, weightKg: true, sessionId: true },
    }),
    prisma.clientWorkoutSession.count({ where: { userId, status: 'COMPLETED', completedAt: { gte: since } } }),
    prisma.clientWorkoutSession.findMany({
      where: { userId, status: 'COMPLETED', completedAt: { not: null } },
      orderBy: { completedAt: 'desc' }, take: 5, select: { id: true, workoutName: true, completedAt: true },
    }),
    prisma.observation.findMany({
      where: { userId, metric: 'BODYWEIGHT_KG', voidedAt: null, measuredAt: { gte: since } },
      orderBy: [{ measuredAt: 'asc' }, { id: 'asc' }], select: { id: true, value: true, measuredAt: true },
    }),
    prisma.observation.findFirst({
      where: { userId, metric: 'BODYWEIGHT_KG', voidedAt: null },
      orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }], select: { id: true, value: true, measuredAt: true },
    }),
    prisma.dailyMealLog.count({
      where: { userId, date: { in: week.dates.map(date => getCalendar(date).day) }, status: { not: 'NOT_RECORDED' } },
    }),
    prisma.coachingCheckIn.findFirst({
      where: { clientUserId: userId, status: 'REVIEWED' },
      orderBy: { scheduledDate: 'desc' },
      select: { scheduledDate: true, reviewedAt: true, coachDecision: true, coachFeedback: true },
    }),
  ]);
  const weights = weighIns.length ? weighIns : lastWeighIn ? [lastWeighIn] : [];
  return {
    lifts: liftTrends(sets.map(set => ({ ...set, weightKg: Number(set.weightKg) }))),
    workouts, recent, meals, review,
    weighIns: weights.map(item => ({ id: item.id, kg: Number(item.value), at: item.measuredAt })),
  };
}

type LoggedSet = { exerciseId: string; exerciseName: string; weightKg: number; sessionId: string };

/**
 * The heaviest set in the first and the latest workout for each exercise, most trained first.
 * An exercise needs two workouts before there is anything to compare. Sets arrive oldest first.
 */
export function liftTrends(sets: LoggedSet[], limit = 3) {
  const lifts = new Map<string, { name: string; best: Map<string, number> }>();
  for (const set of sets) {
    const lift = lifts.get(set.exerciseId) ?? { name: set.exerciseName, best: new Map<string, number>() };
    lift.name = set.exerciseName;
    lift.best.set(set.sessionId, Math.max(lift.best.get(set.sessionId) ?? 0, set.weightKg));
    lifts.set(set.exerciseId, lift);
  }
  return [...lifts].filter(([, lift]) => lift.best.size > 1)
    .sort(([, a], [, b]) => b.best.size - a.best.size).slice(0, limit)
    .map(([id, { name, best }]) => {
      const loads = [...best.values()];
      return { id, name, from: loads[0], to: loads[loads.length - 1] };
    });
}

/** Turned off in the catalogue until the qualifying rules are agreed. */
export const awardsOn = catalogue.definitions.some(item => item.evaluationEnabled);

/** The full catalogue with this client's saved awards. Only saved awards count as earned. */
export async function getAchievements(userId: string) {
  const saved = await db().achievementAward.findMany({
    where: { userId }, orderBy: [{ awardedAt: 'desc' }, { id: 'desc' }],
    select: { id: true, definitionId: true, awardedAt: true },
  });
  const earned = new Map<string, Date>();
  for (const award of saved) if (!earned.has(award.definitionId)) earned.set(award.definitionId, award.awardedAt);

  const groups = catalogue.groups.map(group => {
    const definitions = catalogue.definitions.filter(item => item.groupId === group.id)
      .map(item => ({ ...item, earnedAt: earned.get(item.id) }));
    // Levels of one achievement share an exercise or target.
    const families = [...new Set(definitions.map(item => item.subtitle))].map(target => {
      const levels = definitions.filter(item => item.subtitle === target);
      return { target, levels, current: levels.find(item => !item.earnedAt) ?? levels[levels.length - 1] };
    });
    return { ...group, families, total: definitions.length, earned: definitions.filter(item => item.earnedAt).length };
  });
  const awards = saved.flatMap(award => {
    const definition = catalogue.definitions.find(item => item.id === award.definitionId);
    const group = groups.find(item => item.id === definition?.groupId);
    return definition && group ? [{ id: award.id, at: award.awardedAt, name: definition.name, target: definition.subtitle, group }] : [];
  });
  return { groups, awards };
}

export type AchievementGroup = Awaited<ReturnType<typeof getAchievements>>['groups'][number];
