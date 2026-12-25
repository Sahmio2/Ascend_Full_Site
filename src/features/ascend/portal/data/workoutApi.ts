import type { ExerciseChoice } from "./workoutProgramme";

export type SetLog = {
  id: string; slotId: string; exerciseId: string; exerciseName: string; setIndex: number;
  isWarmup: boolean; weightKg: string; reps: number; completed: boolean;
};
export type Report = { id: string; kind: "NOTE" | "PAIN"; slotId: string; body: string };
export type HeldExercise = { slotId: string; exerciseId: string; exerciseName: string };
export type WorkoutSession = {
  id: string; workoutId: string; workoutName: string; programmeDraftId: string | null; startedAt: string;
  setLogs: SetLog[]; reports: Report[];
};
export type Performance = { date: string; rows: [weight: string, reps: string][] };
type Programme = { id: string; version: string; training: unknown };

export type WorkoutData = {
  status: "ACTIVE" | "NO_PLAN" | "SAFETY_HELD";
  activeProgramme: Programme | null;
  publishedProgramme: Programme | null;
  activeSession: WorkoutSession | null;
  /** Keyed by the exercise that was actually done. */
  previousPerformance: Record<string, Performance>;
  /** Coach-approved substitutes, keyed by the prescribed exercise. */
  approvedSwaps: Record<string, ExerciseChoice[]>;
  heldExercises: HeldExercise[];
};

const endpoint = "/api/client/workouts";

export class WorkoutApiError extends Error {}

async function request<T>(init?: RequestInit): Promise<T> {
  const response = await fetch(endpoint, { cache: "no-store", ...init });
  if (response.status === 401) throw new WorkoutApiError("UNAUTHENTICATED");
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new WorkoutApiError(result.error ?? "REQUEST_FAILED");
  }
  return response.json();
}

export const loadWorkouts = (signal?: AbortSignal) => request<WorkoutData>({ signal });

export const saveWorkout = <T,>(payload: object) =>
  request<T>({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
