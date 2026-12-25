import type { PlanDay } from "../coach/plan";
import { muscles, slug, workoutName } from "./view";

export type ExerciseChoice = { id: string; name: string };
export type Exercise = ExerciseChoice & {
  sets: number;
  reps: string;
  rest: string;
  /** True for holds such as a plank, where the number logged is seconds. */
  timed: boolean;
  /** What Sahmi allows in its place. */
  swaps: ExerciseChoice[];
};
export type Workout = { id: string; name: string; focus: string; exercises: Exercise[] };

export type SetLog = {
  id: string; slotId: string; exerciseId: string; exerciseName: string;
  setIndex: number; weightKg: string; reps: number; completed: boolean;
};
export type Report = { id: string; kind: "NOTE" | "PAIN"; slotId: string; body: string };
export type HeldExercise = { slotId: string; exerciseId: string };
export type WorkoutSession = {
  id: string; workoutId: string; workoutName: string; programmeDraftId: string | null; startedAt: string;
  setLogs: SetLog[]; reports: Report[];
};
export type Performance = { date: string; rows: { kg: string; reps: number }[] };
export type WorkoutData = {
  /** The one workout that has been started and not finished. */
  open: WorkoutSession | null;
  /** Keyed by the exercise that was actually done. */
  previous: Record<string, Performance>;
  held: HeldExercise[];
};

/** The same exercise keeps the same id on every day and in every plan, which is how "last time" is found. */
const exerciseId = (name: string) => name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60);

function swapChoices(value: string): ExerciseChoice[] {
  return value.split(/[,;]/).flatMap(part => {
    const id = exerciseId(part);
    return id && !["none", "n-a", "na"].includes(id) ? [{ id, name: part.trim() }] : [];
  });
}

export function workoutFrom(day: PlanDay): Workout {
  const used = new Map<string, number>();
  return {
    id: slug(day.day), name: workoutName(day), focus: muscles(day),
    exercises: day.exercises.map((exercise, index) => {
      const base = exerciseId(exercise.name) || `exercise-${index + 1}`;
      const count = (used.get(base) ?? 0) + 1;
      used.set(base, count);
      return {
        id: count > 1 ? `${base}-${count}` : base, name: exercise.name.trim(), sets: Number(exercise.sets) || 1,
        reps: exercise.reps.trim(), rest: exercise.rest.trim(), timed: /\d\s*(s|secs?|seconds?|mins?|minutes?)\b/i.test(exercise.reps), swaps: swapChoices(exercise.swap),
      };
    }),
  };
}

export const isHeld = (held: HeldExercise[], slotId: string, exerciseId: string) =>
  held.some(item => item.slotId === slotId || item.exerciseId === exerciseId);

export function restSeconds(rest: string) {
  const match = rest.match(/^\s*(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|s(?:ec(?:ond)?s?)?)?\s*$/i);
  if (!match) return 0;
  return Math.min(3600, Math.round(Number(match[1]) * (match[2]?.toLowerCase().startsWith("m") ? 60 : 1)));
}

/** "35 kg × 10", or "30 sec" when there is no weight. */
export function setText(kg: string | number, reps: number, timed = false) {
  const amount = timed ? `${reps} sec` : Number(kg) ? String(reps) : `${reps} ${reps === 1 ? "rep" : "reps"}`;
  return Number(kg) ? `${Number(kg)} kg × ${amount}` : amount;
}
