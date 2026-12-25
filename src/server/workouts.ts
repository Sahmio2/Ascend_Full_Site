import { z } from 'zod';
import { db } from './db';
import { ApiError } from './http';
import { readWorkoutProgramme, type ExerciseChoice } from '../features/ascend/portal/data/workoutProgramme';
import type { User } from '../generated/prisma/client';

export interface HeldExercise { slotId: string; exerciseId: string; exerciseName: string }

/** Exercises with a pain report Sahmi has not reviewed yet. They stay on hold in later workouts too. */
export function heldExercises(userId: string): Promise<HeldExercise[]> {
  return db().workoutReport.findMany({
    where: { kind: 'PAIN', reviewedAt: null, session: { userId } },
    orderBy: { createdAt: 'asc' },
    select: { slotId: true, exerciseId: true, exerciseName: true },
  });
}

export function isHeld(held: HeldExercise[], slotId: string, exerciseId: string) {
  return held.some(item => item.slotId === slotId || item.exerciseId === exerciseId);
}

type SessionProgramme = { workoutId: string; programmeDraft: { trainingJson: unknown } | null };

/** The exercises prescribed for this session, from the programme it was started on. */
export function sessionExercises({ workoutId, programmeDraft }: SessionProgramme) {
  const workouts = readWorkoutProgramme(programmeDraft?.trainingJson);
  return (workouts.find(workout => workout.id === workoutId) ?? (workouts.length === 1 ? workouts[0] : undefined))?.exercises ?? [];
}

/** Coach-approved substitutes by exercise: those written in the programme, then the approved swap list. */
export async function approvedSwaps(training: unknown): Promise<Record<string, ExerciseChoice[]>> {
  const exercises = readWorkoutProgramme(training).flatMap(workout => workout.exercises);
  if (!exercises.length) return {};
  const listed = await db().exerciseSwap.findMany({
    where: { isCoachApproved: true, sourceExerciseId: { in: exercises.map(exercise => exercise.id) } },
  });
  const choices = new Map<string, Map<string, ExerciseChoice>>();
  for (const exercise of exercises) {
    const known = choices.get(exercise.id) ?? new Map<string, ExerciseChoice>();
    for (const swap of exercise.swaps) known.set(swap.id, swap);
    for (const swap of listed) {
      if (swap.sourceExerciseId === exercise.id) {
        known.set(swap.swappedExerciseId, { id: swap.swappedExerciseId, name: swap.swapName, notes: swap.note });
      }
    }
    choices.set(exercise.id, known);
  }
  return Object.fromEntries([...choices].map(([id, known]) => [id, [...known.values()]]));
}

/** Names the exercise a report is about from the programme, never from what the browser sent. */
export async function reportExercise(session: SessionProgramme, slotId: string, exerciseId: string) {
  const exercise = sessionExercises(session).find(item => item.id === slotId);
  if (!exercise || exercise.id === exerciseId) return exercise;
  return (await approvedSwaps(session.programmeDraft?.trainingJson))[slotId]?.find(item => item.id === exerciseId);
}

export const reportReviewSchema = z.object({
  reportId: z.string().min(1).max(191),
  note: z.string().trim().min(1, 'Write what you decided').max(4000),
});

/** Records Sahmi's review of a pain report, which takes that report's exercise off hold. */
export async function reviewReport(clientId: string, reviewer: User, input: z.infer<typeof reportReviewSchema>) {
  const { count } = await db().workoutReport.updateMany({
    where: { id: input.reportId, kind: 'PAIN', reviewedAt: null, session: { userId: clientId } },
    data: { reviewedAt: new Date(), reviewNote: input.note, reviewerId: reviewer.id, reviewerEmail: reviewer.email },
  });
  if (!count) throw new ApiError(409, 'REPORT_CHANGED');
  return clientReports(clientId);
}

export function clientReports(clientId: string) {
  return db().workoutReport.findMany({
    where: { session: { userId: clientId } },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true, kind: true, exerciseName: true, body: true, createdAt: true,
      reviewedAt: true, reviewNote: true, reviewerEmail: true,
      session: { select: { workoutName: true } },
    },
  });
}
