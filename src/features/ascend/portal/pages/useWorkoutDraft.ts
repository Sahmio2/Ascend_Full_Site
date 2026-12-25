import { useEffect, useState } from "react";

export type View = "focus" | "table";
export type Entry = { kg: string; reps: string };
export type Rest = {
  slotId: string;
  /** Seconds the ring is measured against. */
  total: number;
  /** When the rest ends, as a timestamp. Unused while paused. */
  end: number;
  /** Seconds left while paused. */
  paused: number | null;
};

/** What the client has set up on this phone but not logged. Nothing here changes Sahmi's plan. */
export type WorkoutDraft = {
  view: View;
  index: number;
  rest: Rest | null;
  restSeconds: Record<string, number>;
  swaps: Record<string, string>;
  added: Record<string, number>;
  entries: Record<string, Entry>;
};

const viewKey = "ascend-workout-view";
const draftKey = (sessionId: string) => `ascend-workout:${sessionId}`;

function read(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* Logging continues when this phone cannot store the draft. */ }
}

export function lastView(): View {
  return read(viewKey) === "table" ? "table" : "focus";
}

export const rememberView = (view: View) => write(viewKey, view);
export const forgetDraft = (sessionId: string) => write(draftKey(sessionId), null);

/** Keeps the draft through a refresh, a locked phone or a closed tab. */
export function useWorkoutDraft(sessionId: string, start: Pick<WorkoutDraft, "view" | "index">) {
  const [draft, setDraft] = useState<WorkoutDraft>(() => {
    const empty: WorkoutDraft = { ...start, rest: null, restSeconds: {}, swaps: {}, added: {}, entries: {} };
    try {
      return { ...empty, ...JSON.parse(read(draftKey(sessionId)) ?? "{}"), view: start.view };
    } catch {
      return empty;
    }
  });
  useEffect(() => write(draftKey(sessionId), JSON.stringify(draft)), [sessionId, draft]);
  return [draft, setDraft] as const;
}
