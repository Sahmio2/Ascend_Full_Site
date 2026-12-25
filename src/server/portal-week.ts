import { readWorkoutProgramme } from '../features/ascend/portal/data/workoutProgramme';
import { calendarDay, getCalendar } from './client-portal';
import { db } from './db';

/** This week's workouts for one client: what Sahmi scheduled, what was done and what is still open. */
export async function getTrainingWeek({ userId, programme }: { userId: string; programme: { trainingJson: unknown } }) {
  const week = getCalendar();
  const [items, done, inProgress] = await Promise.all([
    db().workout.findMany({
      where: { userId, scheduledAt: { gte: week.weekStart, lt: week.weekEnd } },
      orderBy: { scheduledAt: 'asc' },
      select: { id: true, prescriptionId: true, scheduledAt: true, completedAt: true },
    }),
    db().clientWorkoutSession.findMany({
      where: { userId, completedAt: { gte: week.weekStart, lt: week.weekEnd }, status: 'COMPLETED' },
      orderBy: { completedAt: 'asc' },
      select: { workoutId: true, workoutName: true, completedAt: true },
    }),
    db().clientWorkoutSession.findFirst({
      where: { userId, status: 'IN_PROGRESS' }, orderBy: { startedAt: 'desc' },
      select: { workoutId: true, workoutName: true },
    }),
  ]);

  const workouts = readWorkoutProgramme(programme.trainingJson);
  const sessions = done.map(item => ({ ...item, day: calendarDay(item.completedAt!) }));
  const matches = (item: typeof items[number], session: typeof sessions[number]) =>
    session.workoutId === item.id || session.workoutId === item.prescriptionId || session.day === calendarDay(item.scheduledAt!);

  const scheduled = items.map(item => {
    const session = sessions.find(entry => matches(item, entry));
    // A schedule entry has no workout name of its own, so only a certain match is named.
    const workout = workouts.find(entry => entry.id === (session?.workoutId ?? item.prescriptionId))
      ?? (workouts.length === 1 ? workouts[0] : undefined);
    return {
      id: item.id, at: item.scheduledAt!, day: calendarDay(item.scheduledAt!), workout,
      name: session?.workoutName ?? workout?.name ?? 'Workout', done: Boolean(item.completedAt || session),
    };
  });
  const extra = sessions.filter(session => !items.some(item => matches(item, session)));

  return {
    ...week, workouts, scheduled, sessions, inProgress,
    completed: scheduled.filter(item => item.done).length + extra.length,
    /** The next one from today on. A missed day is not carried forward. */
    next: scheduled.find(item => !item.done && item.at >= week.start),
  };
}

export type TrainingWeek = Awaited<ReturnType<typeof getTrainingWeek>>;

/** The workout to put in front of the client now. */
export function featuredWorkout(week: TrainingWeek) {
  const { inProgress, next, workouts, sessions, day } = week;
  const about = (workout?: typeof workouts[number]) => workout && {
    href: `/client/workout-logger?workout=${encodeURIComponent(workout.id)}`,
    exercises: workout.exercises.length, focus: workout.focus,
  };
  if (inProgress) {
    return { state: 'open' as const, name: inProgress.workoutName, at: null, href: '/client/workout-logger',
      ...about(workouts.find(item => item.id === inProgress.workoutId)) };
  }
  if (next) return { state: 'scheduled' as const, name: next.name, at: next.at, href: '/client/workout-logger', ...about(next.workout) };
  const doneToday = sessions.findLast(item => item.day === day);
  if (doneToday) return { state: 'done' as const, name: doneToday.workoutName, at: null, href: '/client/progress' };
  const workout = workouts.find(item => !sessions.some(session => session.workoutId === item.id)) ?? workouts[0];
  return workout ? { state: 'plan' as const, name: workout.name, at: null, href: '/client/workout-logger', ...about(workout) } : null;
}
