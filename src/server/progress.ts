import { createHash } from 'node:crypto';
import { z } from 'zod';
import catalogue from '../features/ascend/portal/achievements.json';
import { dayKey, dayStart, weekOf } from '../features/ascend/portal/view';
import { db } from './db';
import { ApiError } from './http';

const PERIOD_DAYS = 28;
const weighed = { metric: 'BODYWEIGHT_KG', voidedAt: null } as const;

/** What one client recorded over the last four weeks. Nothing here is estimated. */
export async function getProgress(userId: string, now = new Date()) {
  const since = new Date(+dayStart(dayKey(now)) - PERIOD_DAYS * 86_400_000);
  const finished = { userId, status: 'COMPLETED', completedAt: { gte: since } };
  const [sets, workouts, recent, weighIns, lastWeighIn, meals, review] = await Promise.all([
    db().clientWorkoutSetLog.findMany({
      where: { completed: true, isWarmup: false, weightKg: { gt: 0 }, session: { userId, status: { in: ['COMPLETED', 'PARTIAL'] }, completedAt: { gte: since } } },
      orderBy: [{ session: { completedAt: 'asc' } }, { sessionId: 'asc' }],
      select: { exerciseId: true, exerciseName: true, weightKg: true, sessionId: true },
    }),
    db().clientWorkoutSession.count({ where: finished }),
    db().clientWorkoutSession.findMany({ where: finished, orderBy: { completedAt: 'desc' }, take: 5, select: { id: true, workoutName: true, completedAt: true } }),
    db().observation.findMany({ where: { userId, ...weighed, measuredAt: { gte: since } }, orderBy: [{ measuredAt: 'asc' }, { id: 'asc' }] }),
    db().observation.findFirst({ where: { userId, ...weighed }, orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }] }),
    db().dailyMealLog.count({ where: { userId, date: { in: weekOf(now).dates.map(dayKey) }, status: { not: 'NOT_RECORDED' } } }),
    db().coachingCheckIn.findFirst({ where: { clientUserId: userId, status: 'REVIEWED', coachFeedback: { not: null } }, orderBy: { reviewedAt: 'desc' } }),
  ]);
  const weights = weighIns.length ? weighIns : lastWeighIn ? [lastWeighIn] : [];
  return {
    lifts: liftTrends(sets.map(set => ({ ...set, weightKg: Number(set.weightKg) }))),
    workouts, recent, meals,
    nextStep: review?.coachFeedback ? { text: review.coachFeedback, at: review.reviewedAt ?? review.scheduledDate } : null,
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

export const weighInInput = z.object({ requestId: z.uuid(), kg: z.number().min(20).max(350) });

/** Sending the same request again saves nothing twice. */
export const addWeighIn = (userId: string, { requestId, kg }: z.infer<typeof weighInInput>) => db().observation.createMany({
  data: [{
    userId, requestId, metric: 'BODYWEIGHT_KG', value: Math.round(kg * 10) / 10, measuredAt: new Date(),
    payloadHash: createHash('sha256').update(String(kg)).digest('hex'),
  }],
  skipDuplicates: true,
});

export async function removeWeighIn(userId: string, id: string) {
  const { count } = await db().observation.updateMany({ where: { id, userId, ...weighed }, data: { voidedAt: new Date() } });
  if (!count) throw new ApiError(404, 'NOT_FOUND');
}

/**
 * Workout totals are counted from finished workouts, so they are earned without anyone saving an award.
 * Every other achievement needs Sahmi's rules or approval, and shows only once an award is saved.
 */
export async function getAchievements(userId: string) {
  const [saved, finished] = await Promise.all([
    db().achievementAward.findMany({ where: { userId }, orderBy: { awardedAt: 'asc' }, select: { definitionId: true, awardedAt: true } }),
    db().clientWorkoutSession.findMany({ where: { userId, status: 'COMPLETED', completedAt: { not: null } }, orderBy: { completedAt: 'asc' }, select: { completedAt: true } }),
  ]);
  const definitions = catalogue.definitions.map(item => {
    const counted = item.unit === 'sessions' ? finished[Number(item.threshold) - 1]?.completedAt : undefined;
    return { ...item, earnedAt: saved.find(award => award.definitionId === item.id)?.awardedAt ?? counted ?? undefined };
  });
  const groups = catalogue.groups.map(group => {
    const own = definitions.filter(item => item.groupId === group.id);
    // Levels of one achievement share an exercise or target.
    const families = [...new Set(own.map(item => item.subtitle))].map(target => {
      const levels = own.filter(item => item.subtitle === target);
      return { target, levels, current: levels.find(item => !item.earnedAt) ?? levels[levels.length - 1] };
    });
    return { ...group, families, total: own.length, earned: own.filter(item => item.earnedAt).length };
  });
  const awards = definitions.flatMap(item => item.earnedAt
    ? [{ id: item.id, at: item.earnedAt, name: item.name, target: item.subtitle, threshold: Number(item.threshold), group: groups.find(group => group.id === item.groupId)! }]
    : []).sort((a, b) => +b.at - +a.at || b.threshold - a.threshold);
  return { groups, awards, workouts: finished.length };
}
export type AchievementGroup = Awaited<ReturnType<typeof getAchievements>>['groups'][number];
