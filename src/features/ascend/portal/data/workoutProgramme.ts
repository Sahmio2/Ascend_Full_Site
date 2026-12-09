export type Exercise = {
  id: string;
  name: string;
  sets: number;
  reps: string;
  rest: string;
  notes: string;
};

export type Workout = { id: string; name: string; focus: string; exercises: Exercise[] };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function uniqueId(candidate: string, fallback: string, used: Set<string>) {
  const base = candidate.slice(0, 64) || fallback;
  let id = base;
  let suffix = 2;
  while (used.has(id)) {
    const ending = `-${suffix++}`;
    id = base.slice(0, 64 - ending.length) + ending;
  }
  used.add(id);
  return id;
}

function exercises(rows: unknown[]): Exercise[] {
  const ids = new Set<string>();
  return rows.flatMap((value, index) => {
    const row = record(value);
    const name = text(row.name);
    if (!name) return [];
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const id = uniqueId(text(row.id) || slug, `exercise-${index + 1}`, ids);
    const sets = Number.parseInt(text(row.prescribedSets ?? row.sets), 10);
    return [{ id, name, sets: sets >= 1 && sets <= 51 ? sets : 1,
      reps: text(row.reps), rest: text(row.rest), notes: text(row.notes) }];
  });
}

export function readWorkoutProgramme(training: unknown): Workout[] {
  if (!Array.isArray(training)) return [];
  if (!training.some(row => Array.isArray(record(row).exercises))) {
    const plan = exercises(training);
    return plan.length ? [{ id: "a", name: "Full Body A", focus: "", exercises: plan }] : [];
  }
  const ids = new Set<string>();
  return training.flatMap((value, index) => {
    const row = record(value);
    const items = Array.isArray(row.exercises) ? exercises(row.exercises) : [];
    return items.length ? [{
      id: uniqueId(text(row.id), `workout-${index + 1}`, ids),
      name: text(row.name) || `Workout ${index + 1}`, focus: text(row.focus), exercises: items,
    }] : [];
  });
}

export function restSeconds(rest: string) {
  const match = rest.match(/^\s*(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|s(?:ec(?:ond)?s?)?)?\s*$/i);
  if (!match) return 0;
  return Math.min(3600, Math.round(Number(match[1]) * (match[2]?.toLowerCase().startsWith("m") ? 60 : 1)));
}
