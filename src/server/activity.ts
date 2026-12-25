import { z } from 'zod';
import { db } from './db';
import { ApiError } from './http';
import { oneAtATime, sessionWorkout } from './workouts';
import { setText } from '../features/ascend/portal/workout';
import type { User } from '../generated/prisma/client';

export const messageInput = z.object({ body: z.string().trim().min(1).max(2000) });

/** Each payment gives a client a set number of messages. Sending one uses one up. */
export const sendMessage = (userId: string, { body }: z.infer<typeof messageInput>) => oneAtATime(userId, async tx => {
  // The same words within a minute are a second tap or a retry, not a second message.
  const repeat = await tx.priorityMessage.findFirst({ where: { clientUserId: userId, body, createdAt: { gte: new Date(Date.now() - 60_000) } } });
  if (repeat) return;
  const { count } = await tx.membership.updateMany({
    where: { userId, priorityMessagesRemaining: { gt: 0 } }, data: { priorityMessagesRemaining: { decrement: 1 } },
  });
  if (!count) throw new ApiError(409, 'NO_MESSAGES_LEFT');
  await tx.priorityMessage.create({ data: { clientUserId: userId, subject: body.replace(/\s+/g, ' ').slice(0, 100), body } });
});

export const getInbox = (userId: string) => db().priorityMessage.findMany({
  where: { clientUserId: userId }, orderBy: { createdAt: 'desc' }, take: 20,
  select: { id: true, body: true, reply: true, repliedAt: true, createdAt: true },
});

/** For the coach: what the client logged, and what is waiting for an answer. */
export async function getActivity(clientId: string) {
  const [sessions, reports, messages, meals, extras, weighIns, steps] = await Promise.all([
    db().clientWorkoutSession.findMany({
      where: { userId: clientId }, orderBy: { startedAt: 'desc' }, take: 15,
      include: { setLogs: { where: { completed: true }, orderBy: [{ loggedAt: 'asc' }] }, programmeDraft: true },
    }),
    db().workoutReport.findMany({ where: { session: { userId: clientId } }, orderBy: { createdAt: 'desc' }, take: 50, include: { session: { select: { workoutName: true } } } }),
    getInbox(clientId),
    db().dailyMealLog.findMany({ where: { userId: clientId, status: { not: 'NOT_RECORDED' } }, orderBy: [{ date: 'desc' }, { createdAt: 'asc' }], take: 40 }),
    db().extraFood.findMany({ where: { userId: clientId, removedAt: null }, orderBy: [{ date: 'desc' }, { createdAt: 'asc' }], take: 40 }),
    db().observation.findMany({ where: { userId: clientId, metric: 'BODYWEIGHT_KG', voidedAt: null }, orderBy: { measuredAt: 'desc' }, take: 10 }),
    db().coachingCheckIn.findMany({ where: { clientUserId: clientId, status: 'REVIEWED', coachFeedback: { not: null } }, orderBy: { reviewedAt: 'desc' }, take: 5 }),
  ]);
  const foods = (value: unknown) => (Array.isArray(value) ? value : []).map(item => `${item.name} ${item.grams} g`).join(', ');
  const days = [...new Set([...meals, ...extras].map(item => item.date))].sort().reverse().slice(0, 14);
  return {
    pain: reports.filter(item => item.kind === 'PAIN'),
    notes: reports.filter(item => item.kind === 'NOTE'),
    messages,
    nextSteps: steps.map(item => ({ id: item.id, text: item.coachFeedback!, at: item.reviewedAt ?? item.scheduledDate })),
    workouts: sessions.map(session => {
      const timed = new Set(sessionWorkout(session)?.exercises.filter(item => item.timed).map(item => item.id));
      const names = [...new Set(session.setLogs.map(set => set.exerciseName))];
      return {
        id: session.id, name: session.workoutName, status: session.status, at: session.completedAt ?? session.startedAt,
        exercises: names.map(name => ({
          name, sets: session.setLogs.filter(set => set.exerciseName === name).map(set => setText(Number(set.weightKg), set.reps, timed.has(set.slotId))).join(', '),
        })),
      };
    }),
    meals: days.map(date => ({
      date,
      meals: meals.filter(item => item.date === date).map(item => ({ id: item.id, name: item.mealName, status: item.status, foods: foods(item.customFoods) })),
      extras: extras.filter(item => item.date === date).map(item => `${item.name} ${Number(item.grams)} g`).join(', '),
    })),
    weighIns: weighIns.map(item => ({ id: item.id, kg: Number(item.value), at: item.measuredAt })),
  };
}
export type Activity = Awaited<ReturnType<typeof getActivity>>;

const written = (max: number) => z.string().trim().min(1).max(max);
export const coachAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('review_pain'), id: written(191), text: written(4000) }),
  z.object({ action: z.literal('reply'), id: written(191), text: written(4000) }),
  z.object({ action: z.literal('next_step'), text: written(600) }),
]);

export async function changeActivity(clientId: string, coach: User, input: z.infer<typeof coachAction>) {
  const now = new Date();
  if (input.action === 'next_step') {
    const client = await db().user.findUnique({ where: { id: clientId }, select: { role: true } });
    if (client?.role !== 'CLIENT') throw new ApiError(404, 'CLIENT_NOT_FOUND');
    await db().coachingCheckIn.create({ data: { clientUserId: clientId, scheduledDate: now, reviewedAt: now, status: 'REVIEWED', coachFeedback: input.text } });
    return;
  }
  // Nothing changes if it was already answered, for example in another tab.
  const { count } = input.action === 'reply'
    ? await db().priorityMessage.updateMany({
      where: { id: input.id, clientUserId: clientId, repliedAt: null }, data: { reply: input.text, repliedAt: now, status: 'ANSWERED' },
    })
    : await db().workoutReport.updateMany({
      where: { id: input.id, kind: 'PAIN', reviewedAt: null, session: { userId: clientId } },
      data: { reviewedAt: now, reviewNote: input.text, reviewerId: coach.id, reviewerEmail: coach.email },
    });
  if (!count) throw new ApiError(409, 'ALREADY_ANSWERED');
}
