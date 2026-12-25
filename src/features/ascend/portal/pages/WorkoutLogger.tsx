"use client";

import { useEffect, useRef, useState } from "react";
import type { SetLog, WorkoutData, WorkoutSession } from "../data/workoutApi";
import { restSeconds, type Exercise, type ExerciseChoice, type Workout } from "../data/workoutProgramme";
import PortalIcon from "../screens/PortalIcon";
import { ExerciseMenu, ExerciseSheet, type Panel } from "./ExerciseOptions";
import { useWorkoutDraft, type Entry, type Rest, type View } from "./useWorkoutDraft";

const MAX_SETS = 51;
const WEIGHT = /^\d{1,4}(\.\d{1,2})?$/;

export type SetRow = { index: number; key: string; log?: SetLog; done: boolean; changed: boolean; entry: Entry };
/** One place in the workout, with the exercise being done there now. */
export type Slot = Exercise & {
  current: ExerciseChoice;
  choices: ExerciseChoice[];
  rows: SetRow[];
  done: number;
  held: boolean;
  restFor: number;
};

export function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const tail = `${hours ? String(minutes).padStart(2, "0") : minutes}:${String(whole % 60).padStart(2, "0")}`;
  return hours ? `${hours}:${tail}` : tail;
}

const weight = (value: string) => String(Number(value));
const lowestReps = (reps: string) => Number.parseInt(reps, 10) || 1;
const restLeft = (rest: Rest, now = Date.now()) => rest.paused ?? Math.min(rest.total, Math.max(0, Math.ceil((rest.end - now) / 1000)));

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export default function WorkoutLogger({ session, workout, data, view, busy, error, onView, onBack, onLog, onReport, onFinish, onError, onClearError }: {
  session: WorkoutSession;
  workout: Workout;
  data: WorkoutData;
  view: View;
  busy: boolean;
  error: string;
  onView: (view: View) => void;
  onBack: () => void;
  onLog: (payload: object) => Promise<void>;
  onReport: (payload: object) => Promise<void>;
  onFinish: (status: "COMPLETED" | "PARTIAL", summary: string) => void;
  onError: (error: unknown, message: string) => void;
  onClearError: () => void;
}) {
  const logsFor = (slotId: string) => session.setLogs.filter(log => !log.isWarmup && (log.slotId || log.exerciseId) === slotId);
  const [draft, setDraft] = useWorkoutDraft(session.id, {
    view,
    index: Math.max(0, workout.exercises.findIndex(item => logsFor(item.id).filter(log => log.completed).length < item.sets)),
  });
  const [resting, setResting] = useState(Boolean(draft.rest) && view === "focus");
  const [ending, setEnding] = useState(false);
  const [saving, setSaving] = useState("");
  const [toast, setToast] = useState("");
  const [menu, setMenu] = useState("");
  const [panel, setPanel] = useState<{ slotId: string; panel: Panel } | null>(null);
  const lock = useRef(false);
  const update = (change: Partial<typeof draft>) => setDraft(current => ({ ...current, ...change }));

  const slots = workout.exercises.map((exercise): Slot => {
    const logs = logsFor(exercise.id);
    const choices = [{ id: exercise.id, name: exercise.name, notes: exercise.notes }, ...data.approvedSwaps[exercise.id] ?? []];
    // A swap lasts for this workout. Without this phone's record of it, the last logged set says which exercise it was.
    const chosen = draft.swaps[exercise.id] ?? logs.filter(log => log.completed).at(-1)?.exerciseId;
    const current = choices.find(choice => choice.id === chosen) ?? choices[0];
    const count = Math.min(MAX_SETS, Math.max(
      exercise.sets + (draft.added[exercise.id] ?? 0),
      ...logs.map(log => log.setIndex + 1),
    ));
    let last: Entry = { kg: "", reps: "" };
    const rows = Array.from({ length: count }, (_, index): SetRow => {
      const key = `${exercise.id}:${index}`;
      const log = logs.find(item => item.setIndex === index);
      const saved = log && { kg: weight(log.weightKg), reps: String(log.reps) };
      const entry = draft.entries[key] ?? saved ?? last;
      const done = Boolean(log?.completed);
      // Later sets start from this workout's last set. An earlier workout is only ever shown for reference.
      if (saved && done && log?.exerciseId === current.id) last = saved;
      return { index, key, log, done, entry, changed: Boolean(done && saved && (saved.kg !== entry.kg || saved.reps !== entry.reps)) };
    });
    return {
      ...exercise, current, choices, rows, done: rows.filter(row => row.done).length,
      held: data.heldExercises.some(item => item.slotId === exercise.id || item.exerciseId === current.id),
      restFor: draft.restSeconds[exercise.id] ?? restSeconds(exercise.rest),
    };
  });

  const nextOpen = (from: number, justLogged = "") => {
    for (let step = 0; step < slots.length; step++) {
      const index = (from + step) % slots.length;
      if (!slots[index].held && slots[index].rows.some(row => !row.done && row.key !== justLogged)) return index;
    }
    return -1;
  };

  const index = Math.min(draft.index, slots.length - 1);
  const slot = slots[index];
  const row = slot.rows.find(item => !item.done);
  const logged = slots.reduce((sum, item) => sum + item.done, 0);
  const held = slots.filter(item => item.held).length;
  const complete = logged > 0 && slots.every(item => item.held || item.rows.slice(0, item.sets).every(set => set.done));
  const summary = [
    `${logged} ${logged === 1 ? "set" : "sets"} logged.`,
    held > 0 && `${held} ${held === 1 ? "exercise" : "exercises"} on hold for Sahmi to review.`,
  ].filter(Boolean).join(" ");

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const rest = draft.rest;
  useEffect(() => {
    if (!rest || rest.paused !== null) return;
    const timer = window.setTimeout(() => {
      setDraft(current => ({ ...current, rest: null }));
      setResting(false);
      setToast("Rest is over.");
      navigator.vibrate?.(200);
    }, Math.max(0, rest.end - Date.now()));
    return () => window.clearTimeout(timer);
  }, [rest, setDraft]);

  function startRest(slotId: string, total: number) {
    return total ? { slotId, total, end: Date.now() + total * 1000, paused: null } : null;
  }

  function endRest() {
    update({ rest: null });
    setResting(false);
  }

  function edit(target: SetRow, change: Partial<Entry>) {
    setDraft(current => ({
      ...current, entries: { ...current.entries, [target.key]: { ...target.entry, ...change } },
    }));
  }

  async function log(target: Slot, set: SetRow, completed = true) {
    if (lock.current || busy) return;
    const kg = set.entry.kg.trim().replace(",", ".");
    const reps = set.entry.reps.trim();
    if (!WEIGHT.test(kg) || Number(kg) > 1000) return onError(null, "Enter the weight in kg. Use 0 for bodyweight.");
    if (!/^\d+$/.test(reps) || Number(reps) < 1 || Number(reps) > 500) return onError(null, "Enter how many reps you did.");
    onClearError();
    lock.current = true;
    setSaving(set.key);
    // Correcting a logged set keeps the exercise it was done on.
    const done = set.done && set.log ? { id: set.log.exerciseId, name: set.log.exerciseName } : target.current;
    try {
      await onLog({
        sessionId: session.id, exerciseId: done.id, exerciseName: done.name, setIndex: set.index,
        weightKg: Number(kg), reps: Number(reps), completed,
        ...(done.id !== target.id ? { targetExerciseId: target.id, isSwap: true } : {}),
      });
      const firstTime = completed && !set.done;
      const next = firstTime ? nextOpen(slots.indexOf(target), set.key) : -1;
      setDraft(current => {
        const { [set.key]: _, ...entries } = current.entries;
        return {
          ...current, entries,
          rest: !firstTime ? current.rest : next < 0 ? null : startRest(target.id, target.restFor),
          index: firstTime && next >= 0 && view === "focus" ? next : current.index,
        };
      });
      if (firstTime && next < 0) setEnding(true);
      else if (firstTime && view === "focus") setResting(target.restFor > 0);
    } catch (error) {
      onError(error, error instanceof Error && error.message === "EXERCISE_ON_HOLD"
        ? "This exercise is on hold until Sahmi reviews your pain report."
        : "This set wasn’t saved. Your numbers are still here. Check your connection and try again.");
    } finally {
      lock.current = false;
      setSaving("");
    }
  }

  function swap(target: Slot, choice: ExerciseChoice) {
    setDraft(current => ({
      ...current,
      swaps: { ...current.swaps, [target.id]: choice.id },
      // Numbers typed for the first exercise don't carry over to the new one.
      entries: Object.fromEntries(Object.entries(current.entries).filter(([key]) => !target.rows.some(set => set.key === key))),
    }));
    setPanel(null);
    setToast(`${target.current.name} swapped for ${choice.name}.`);
  }

  async function report(target: Slot, kind: "note" | "pain", body: string) {
    await onReport({
      action: kind === "pain" ? "report_pain" : "add_note",
      sessionId: session.id, slotId: target.id, exerciseId: target.current.id, body,
    });
    setPanel(null);
    if (kind === "note") return setToast("Note saved for Sahmi.");
    if (draft.rest?.slotId === target.id) endRest();
    setToast(`${target.current.name} stopped. Sahmi will review it.`);
  }

  function goTo(next: View, slotIndex = index) {
    update({ index: slotIndex });
    setEnding(false);
    setMenu("");
    onClearError();
    onView(next);
    window.scrollTo(0, 0);
  }

  const alert = error && <p className="wk-alert" role="alert">{error}</p>;
  const status = <p className="wk-toast" role="status">{toast}</p>;
  const time = <button className="wk-pill wk-glass" disabled={!rest} onClick={() => setResting(true)}><PortalIcon name="clock" />
    <Time startedAt={session.startedAt} rest={rest} /></button>;
  const target = panel && slots.find(item => item.id === panel.slotId);
  const sheet = panel && target && <ExerciseSheet
    key={`${panel.slotId}:${panel.panel}`} slot={target} panel={panel.panel} data={data}
    notes={session.reports.filter(item => item.slotId === target.id && item.kind === "NOTE")}
    onPanel={next => setPanel({ slotId: target.id, panel: next })} onClose={() => setPanel(null)}
    onSwap={choice => swap(target, choice)}
    onRest={seconds => {
      update({ restSeconds: { ...draft.restSeconds, [target.id]: seconds } });
      setPanel(null);
      setToast(`Rest set to ${clock(seconds)} for this workout.`);
    }}
    onReport={(kind, body) => report(target, kind, body)} />;

  if (ending) {
    return <div className="wk wk-message">
      <div><h1>{complete ? "Workout done" : "Finish early?"}</h1>
        <p>{summary}{!complete && logged > 0 && " The sets you logged will be saved."}</p></div>
      {alert}
      <button className="wk-primary" disabled={busy} onClick={() => onFinish(complete ? "COMPLETED" : "PARTIAL", summary)}>
        {busy ? "Saving…" : "Finish workout"}
      </button>
      <button className="wk-link" disabled={busy} onClick={() => goTo("table")}>Back to all sets</button>
    </div>;
  }

  if (resting && rest) {
    const nextIndex = nextOpen(index);
    const next = nextIndex < 0 ? null : slots[nextIndex];
    const nextRow = next?.rows.find(item => !item.done);
    const from = slots.find(item => item.id === rest.slotId);
    return <div className="wk wk-rest">
      <button className="wk-round wk-glass" aria-label="Back to the workout. Your rest keeps running" onClick={() => setResting(false)}><PortalIcon name="back" /></button>
      <div className="wk-rest-title"><p>Set {from?.done} logged</p><h1>Rest</h1></div>
      <RestRing rest={rest} onPause={() => update({ rest: { ...rest, paused: restLeft(rest) } })}
        onResume={() => update({ rest: { ...rest, end: Date.now() + restLeft(rest) * 1000, paused: null } })} />
      {next && nextRow && <div className="wk-next wk-glass">
        <small>Up next</small>
        <strong>{next.current.name} · set {nextRow.index + 1}</strong>
        <span>{nextRow.entry.kg && nextRow.entry.reps ? `${nextRow.entry.kg} kg × ${nextRow.entry.reps} reps` : next.reps && `Target ${next.reps} reps`}</span>
      </div>}
      <div className="wk-actions">
        <button className="wk-primary" onClick={endRest}>Skip rest</button>
        <button className="wk-secondary wk-glass" onClick={() => {
          const left = restLeft(rest) + 30;
          update({ rest: { ...rest, total: Math.max(rest.total, left), end: Date.now() + left * 1000, paused: rest.paused === null ? null : left } });
        }}>Add 30 seconds</button>
      </div>
    </div>;
  }

  if (view === "table") {
    return <div className="wk wk-table">
      <header className="wk-bar">
        <button className="wk-round wk-glass" aria-label="Back to workout details" onClick={onBack}><PortalIcon name="back" /></button>
        {time}
      </header>
      <h1>All sets</h1>
      {slots.map((item, position) => <section className="wk-card" key={item.id} aria-labelledby={`wk-${item.id}`}>
        <header>
          <h2 id={`wk-${item.id}`}><button onClick={() => goTo("focus", position)}>{item.current.name}</button></h2>
          <span className={item.held ? "wk-danger" : undefined}>{item.held ? "On hold" : `${item.done} of ${item.rows.length}`}</span>
          <button className="wk-more" aria-label={`Options for ${item.current.name}`} aria-haspopup="menu" aria-expanded={menu === item.id}
            onClick={() => { setToast(""); setMenu(menu === item.id ? "" : item.id); }}><PortalIcon name="more" /></button>
          {menu === item.id && <ExerciseMenu slot={item} onClose={() => setMenu("")}
            onPick={next => { setMenu(""); setPanel({ slotId: item.id, panel: next }); }} />}
        </header>
        <LastTime slot={item} data={data} />
        <table>
          <thead><tr><th scope="col">Set</th><th scope="col">kg</th><th scope="col">Reps</th><th scope="col">Done</th></tr></thead>
          <tbody>{item.rows.map(set => <tr key={set.key}>
            <th scope="row">{set.index + 1}</th>
            <td><NumberInput value={set.entry.kg} label={`${item.current.name}, set ${set.index + 1}, weight in kg`} decimal disabled={item.held} onChange={kg => edit(set, { kg })} /></td>
            <td><NumberInput value={set.entry.reps} label={`${item.current.name}, set ${set.index + 1}, reps`} disabled={item.held} onChange={reps => edit(set, { reps })} /></td>
            <td><button className="wk-tick" aria-pressed={set.done && !set.changed} aria-busy={saving === set.key} disabled={busy || Boolean(saving) || item.held}
              aria-label={set.changed ? `Save the change to ${item.current.name} set ${set.index + 1}` : `${item.current.name} set ${set.index + 1} done`}
              onClick={() => void log(item, set, !set.done || set.changed)}><PortalIcon name="check" /></button></td>
          </tr>)}</tbody>
        </table>
        {item.rows.some(set => set.done && set.log?.exerciseId !== item.current.id) && <p className="wk-hint">
          Sets already logged stay with {[...new Set(item.rows.flatMap(set => set.done && set.log && set.log.exerciseId !== item.current.id ? [set.log.exerciseName] : []))].join(" and ")}.
        </p>}
        {item.rows.length < MAX_SETS && !item.held && <button className="wk-link" onClick={() =>
          update({ added: { ...draft.added, [item.id]: item.rows.length + 1 - item.sets } })}>+ Add set</button>}
      </section>)}
      <button className="wk-link" onClick={() => setEnding(true)}>Finish workout</button>
      <div className="wk-actions">
        {alert}
        <button className="wk-primary" onClick={() => goTo("focus")}>Back to focus</button>
      </div>
      {status}{sheet}
    </div>;
  }

  const lastSet = slot.rows.findLast(item => item.done && item.log?.exerciseId === slot.current.id)?.log;
  const previous = data.previousPerformance[slot.current.id];
  const next = nextOpen(index + 1);
  const change = (field: keyof Entry, amount: number, first: number) => {
    if (!row) return;
    const value = Number(row.entry[field].replace(",", "."));
    const changed = row.entry[field] && Number.isFinite(value) ? value + amount : first;
    edit(row, { [field]: String(Math.max(field === "kg" ? 0 : 1, Math.round(changed * 100) / 100)) });
  };
  return <div className="wk wk-focus">
    <div className="wk-photo" data-photo="focus">
      <button className="wk-round wk-glass" aria-label="Back to workout details" onClick={onBack}><PortalIcon name="back" /></button>
      {time}
      <button className="wk-round wk-glass" aria-label="Exercise options" aria-haspopup="dialog" onClick={() => setPanel({ slotId: slot.id, panel: "menu" })}><PortalIcon name="more" /></button>
    </div>
    <div className="wk-heading">
      <small>Exercise {index + 1} of {slots.length}</small>
      <h1>{slot.current.name}</h1>
      <p>{slot.current.notes || (slot.reps && `Target ${slot.reps} reps`)}</p>
    </div>
    <div className="wk-dots" aria-hidden="true">
      {slot.rows.map(item => <span key={item.key} data-state={item.done ? "done" : item === row ? "now" : "next"} />)}
    </div>
    {slot.held ? <div className="wk-held">
      <strong>On hold</strong>
      <p>Sahmi will review the pain you reported before you do this exercise again. If the pain is severe or doesn’t settle, get medical help.</p>
    </div> : row ? <>
      <p className="wk-set">Set {row.index + 1} of {slot.rows.length} · {lastSet
        ? `Last set: ${weight(lastSet.weightKg)} kg × ${lastSet.reps}`
        : previous ? `Last time, ${previous.date}: ${previous.rows[0].join(" kg × ")}` : "No earlier record"}</p>
      <div className="wk-steppers">
        <Stepper label="kg" value={row.entry.kg} decimal name="weight in kg" onChange={kg => edit(row, { kg })}
          onLess={() => change("kg", -2.5, 0)} onMore={() => change("kg", 2.5, 2.5)} />
        <Stepper label="reps" value={row.entry.reps} name="reps" onChange={reps => edit(row, { reps })}
          onLess={() => change("reps", -1, lowestReps(slot.reps))} onMore={() => change("reps", 1, lowestReps(slot.reps))} />
      </div>
    </> : <p className="wk-set">All {slot.rows.length} sets logged.</p>}
    <div className="wk-actions">
      {alert}
      {row && !slot.held
        ? <button className="wk-primary" disabled={busy || Boolean(saving)} onClick={() => void log(slot, row)}><PortalIcon name="check" />{saving ? "Saving…" : "Log set"}</button>
        : next >= 0
          ? <button className="wk-primary" onClick={() => goTo("focus", next)}>Next: {slots[next].current.name}</button>
          : <button className="wk-primary" onClick={() => setEnding(true)}>Finish workout</button>}
      <div className="wk-pair">
        <button className="wk-secondary" onClick={() => goTo("table")}>All sets</button>
        {!slot.held && <button className="wk-stop" onClick={() => setPanel({ slotId: slot.id, panel: "pain" })}>Stop: pain</button>}
      </div>
    </div>
    {status}{sheet}
  </div>;
}

function Time({ startedAt, rest }: { startedAt: string; rest: Rest | null }) {
  const now = useNow();
  return rest
    ? <span><span className="wk-sr">Open rest timer. </span>Rest {clock(restLeft(rest, now))}</span>
    : <span><span className="wk-sr">Workout time </span>{clock((now - Date.parse(startedAt)) / 1000)}</span>;
}

function RestRing({ rest, onPause, onResume }: { rest: Rest; onPause: () => void; onResume: () => void }) {
  const left = restLeft(rest, useNow());
  return <div className="wk-ring" style={{ "--left": `${Math.min(100, left / rest.total * 100)}%` } as React.CSSProperties}>
    <div>
      <strong role="timer" aria-label="Rest left">{clock(left)}</strong>
      <small>of {clock(rest.total)}</small>
      <button className="wk-link" onClick={rest.paused === null ? onPause : onResume}>{rest.paused === null ? "Pause" : "Resume"}</button>
    </div>
  </div>;
}

function LastTime({ slot, data }: { slot: Slot; data: WorkoutData }) {
  const previous = data.previousPerformance[slot.current.id];
  return <p className="wk-hint">{previous
    ? `Last time, ${previous.date}: ${previous.rows.map(([kg, reps]) => `${kg} kg × ${reps}`).join(", ")}`
    : `${slot.reps ? `Target ${slot.reps} reps. ` : ""}No earlier record.`}</p>;
}

function NumberInput({ value, label, decimal, disabled, onChange }: {
  value: string; label: string; decimal?: boolean; disabled?: boolean; onChange: (value: string) => void;
}) {
  return <input type="text" inputMode={decimal ? "decimal" : "numeric"} autoComplete="off" maxLength={decimal ? 7 : 3}
    aria-label={label} placeholder="–" value={value} disabled={disabled}
    onFocus={event => event.target.select()} onChange={event => onChange(event.target.value)} />;
}

function Stepper({ label, name, value, decimal, onChange, onLess, onMore }: {
  label: string; name: string; value: string; decimal?: boolean;
  onChange: (value: string) => void; onLess: () => void; onMore: () => void;
}) {
  return <div className="wk-stepper">
    <span aria-hidden="true">{label}</span>
    <NumberInput value={value} label={name} decimal={decimal} onChange={onChange} />
    <div>
      <button aria-label={`Less ${name}`} onClick={onLess}><PortalIcon name="minus" /></button>
      <button aria-label={`More ${name}`} onClick={onMore}><PortalIcon name="plus" /></button>
    </div>
  </div>;
}
