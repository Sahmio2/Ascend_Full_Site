import { z } from 'zod';
import { db } from './db';
import { ApiError } from './http';
import { readPlan } from './plans';
import type { PlanClient } from './client-plan';
import { findDay, dayKey, dayStart, weekOf } from '../features/ascend/portal/view';
import { isHeld, workoutFrom, type HeldExercise, type Workout, type WorkoutData, type WorkoutSession } from '../features/ascend/portal/workout';
import type { ClientWorkoutSession, ClientWorkoutSetLog, Prisma, ProgrammeDraft, WorkoutReport } from '../generated/prisma/client';

type Tx = Prisma.TransactionClient;
const FINISHED = ['COMPLETED', 'PARTIAL'];
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' });

/** One change at a time for each client, so two quick taps or two tabs cannot save the same thing twice. */
export const oneAtATime = <T>(userId: string, change: (tx: Tx) => Promise<T>) => db().$transaction(async tx => {
  await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
  return change(tx);
});

/** Exercises with a pain report Sahmi has not reviewed. They stay on hold in later workouts too. */
export const heldExercises = (userId: string, tx: Tx = db()): Promise<HeldExercise[]> => tx.workoutReport.findMany({
  where: { kind: 'PAIN', reviewedAt: null, session: { userId } },
  select: { slotId: true, exerciseId: true },
});

/** The workout a session was started from, as Sahmi wrote it at the time. */
export function sessionWorkout(session: { workoutId: string; programmeDraft: ProgrammeDraft | null }): Workout | null {
  const plan = session.programmeDraft && readPlan(session.programmeDraft);
  const day = plan && findDay(plan.training, session.workoutId);
  return day ? workoutFrom(day) : null;
}

const describeSet = (set: ClientWorkoutSetLog) => ({
  id: set.id, slotId: set.slotId, exerciseId: set.exerciseId, exerciseName: set.exerciseName,
  setIndex: set.setIndex, weightKg: String(Number(set.weightKg)), reps: set.reps, completed: set.completed,
});
const describeReport = ({ id, kind, slotId, body }: WorkoutReport) => ({ id, kind, slotId, body });
const describeSession = (session: ClientWorkoutSession & { setLogs: ClientWorkoutSetLog[]; reports: WorkoutReport[] }): WorkoutSession => ({
  id: session.id, workoutId: session.workoutId, workoutName: session.workoutName, programmeDraftId: session.programmeDraftId,
  startedAt: session.startedAt.toISOString(), setLogs: session.setLogs.map(describeSet), reports: session.reports.map(describeReport),
});
const parts = { setLogs: { orderBy: { loggedAt: 'asc' } }, reports: { orderBy: { createdAt: 'asc' } } } as const;
const findOpen = (userId: string, tx: Tx = db()) =>
  tx.clientWorkoutSession.findFirst({ where: { userId, status: 'IN_PROGRESS' }, orderBy: { startedAt: 'desc' }, include: parts });

export async function getWorkoutData(userId: string): Promise<WorkoutData> {
  const [open, held, sets] = await Promise.all([
    findOpen(userId),
    heldExercises(userId),
    db().clientWorkoutSetLog.findMany({
      where: { completed: true, isWarmup: false, session: { userId, status: { in: FINISHED }, completedAt: { not: null } } },
      orderBy: [{ session: { completedAt: 'desc' } }, { sessionId: 'desc' }, { setIndex: 'asc' }],
      take: 400,
      select: { exerciseId: true, sessionId: true, weightKg: true, reps: true, session: { select: { completedAt: true } } },
    }),
  ]);
  const previous: WorkoutData['previous'] = {};
  const latest = new Map<string, string>();
  // History belongs to the exercise that was done, so a swap is never compared with the original.
  for (const set of sets) {
    if (!latest.has(set.exerciseId)) {
      latest.set(set.exerciseId, set.sessionId);
      previous[set.exerciseId] = { date: shortDate.format(set.session.completedAt!), rows: [] };
    }
    if (latest.get(set.exerciseId) === set.sessionId) previous[set.exerciseId].rows.push({ kg: String(Number(set.weightKg)), reps: set.reps });
  }
  return { open: open && describeSession(open), previous, held };
}

const id = z.string().min(1).max(191);
const place = { sessionId: id, slotId: z.string().min(1).max(64), exerciseId: z.string().min(1).max(64) };
export const workoutAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), workoutId: z.string().min(1).max(64) }),
  z.object({
    action: z.literal('log_set'), ...place, setIndex: z.number().int().min(0).max(50),
    weightKg: z.number().min(0).max(1000), reps: z.number().int().min(1).max(3600), completed: z.boolean(),
  }),
  z.object({ action: z.literal('add_note'), ...place, body: z.string().trim().min(1).max(1000) }),
  z.object({ action: z.literal('report_pain'), ...place, body: z.string().trim().max(1000) }),
  z.object({ action: z.literal('finish'), sessionId: id }),
]);

export const changeWorkout = (client: PlanClient, input: z.infer<typeof workoutAction>) => oneAtATime(client.userId, async tx => {
  const { userId } = client;
  if (input.action === 'start') {
    const day = findDay(client.plan.training, input.workoutId);
    if (!day) throw new ApiError(404, 'WORKOUT_NOT_FOUND');
    const open = await findOpen(userId, tx);
    if (open?.workoutId === input.workoutId && open.programmeDraftId === client.programmeId) return { session: describeSession(open) };
    if (open) throw new ApiError(409, 'WORKOUT_OPEN');
    return {
      session: describeSession(await tx.clientWorkoutSession.create({
        data: {
          userId, workoutId: input.workoutId, workoutName: workoutFrom(day).name.slice(0, 128),
          programmeDraftId: client.programmeId, programmeVersion: client.version,
        },
        include: parts,
      })),
    };
  }

  const session = await tx.clientWorkoutSession.findFirst({ where: { id: input.sessionId, userId }, include: { ...parts, programmeDraft: true } });
  if (!session) throw new ApiError(404, 'SESSION_NOT_FOUND');
  const workout = sessionWorkout(session);
  const open = session.status === 'IN_PROGRESS';

  if (input.action === 'finish') {
    if (!open) return { saved: true };
    const done = session.setLogs.filter(set => set.completed && !set.isWarmup);
    if (!done.length && !session.reports.length) {
      await tx.clientWorkoutSession.delete({ where: { id: session.id } });
      return { saved: false };
    }
    const held = await heldExercises(userId, tx);
    const complete = Boolean(workout && done.length) && workout!.exercises.every(exercise => {
      const count = done.filter(set => set.slotId === exercise.id && set.setIndex < exercise.sets).length;
      return count >= exercise.sets || held.some(item => item.slotId === exercise.id || item.exerciseId === exercise.id);
    });
    await tx.clientWorkoutSession.update({ where: { id: session.id }, data: { status: complete ? 'COMPLETED' : 'PARTIAL', completedAt: new Date() } });
    return { saved: true };
  }

  if (!open) throw new ApiError(409, 'SESSION_CLOSED');
  // The name comes from Sahmi's plan, and only an exercise or swap in that plan can be logged.
  const slot = workout?.exercises.find(exercise => exercise.id === input.slotId);
  const exercise = slot && [slot, ...slot.swaps].find(choice => choice.id === input.exerciseId);
  if (!slot || !exercise) throw new ApiError(400, 'UNKNOWN_EXERCISE');
  const exerciseName = exercise.name.slice(0, 128);

  if (input.action === 'log_set') {
    if (input.completed && isHeld(await heldExercises(userId, tx), slot.id, exercise.id)) throw new ApiError(409, 'EXERCISE_ON_HOLD');
    const isSwap = exercise.id !== slot.id;
    const key = { sessionId: session.id, slotId: slot.id, setIndex: input.setIndex, isWarmup: false };
    const data = {
      exerciseId: exercise.id, exerciseName, isSwap, targetExerciseId: isSwap ? slot.id : null,
      weightKg: Math.round(input.weightKg * 100) / 100, reps: input.reps, completed: input.completed, loggedAt: new Date(),
    };
    const set = await tx.clientWorkoutSetLog.upsert({ where: { sessionId_slotId_setIndex_isWarmup: key }, update: data, create: { ...key, ...data } });
    return { setLog: describeSet(set) };
  }

  const report = await tx.workoutReport.create({
    data: {
      sessionId: session.id, kind: input.action === 'report_pain' ? 'PAIN' : 'NOTE',
      slotId: slot.id, exerciseId: exercise.id, exerciseName, body: input.body,
    },
  });
  return { report: describeReport(report), held: await heldExercises(userId, tx) };
});

/** What was done in this Lagos week, for the day strip and the plan. */
export async function getTrainingWeek(userId: string, now = new Date()) {
  const start = dayStart(dayKey(weekOf(now).dates[0]));
  const [finished, open] = await Promise.all([
    db().clientWorkoutSession.findMany({
      where: { userId, status: { in: FINISHED }, completedAt: { gte: start } },
      orderBy: { completedAt: 'asc' }, select: { workoutId: true, workoutName: true, completedAt: true },
    }),
    db().clientWorkoutSession.findFirst({
      where: { userId, status: 'IN_PROGRESS' }, orderBy: { startedAt: 'desc' }, select: { workoutId: true, workoutName: true, programmeDraftId: true },
    }),
  ]);
  return { open, finished: finished.map(item => ({ workoutId: item.workoutId, name: item.workoutName, day: dayKey(item.completedAt!) })) };
}
export type TrainingWeek = Awaited<ReturnType<typeof getTrainingWeek>>;
