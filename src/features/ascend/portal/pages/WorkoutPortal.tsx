"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadWorkouts, saveWorkout, type HeldExercise, type Report, type SetLog, type WorkoutData, type WorkoutSession } from "../data/workoutApi";
import { readWorkoutProgramme, type Exercise, type Workout } from "../data/workoutProgramme";
import PortalIcon from "../screens/PortalIcon";
import WorkoutLogger from "./WorkoutLogger";
import { forgetDraft, lastView, rememberView, type View } from "./useWorkoutDraft";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const plain = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

function prescription({ sets, reps }: Exercise) {
  return [plural(sets, "set"), reps && `${reps} reps`].filter(Boolean).join(" · ");
}

/** The workout an open session belongs to, if the programme it started on is still the one shown. */
function workoutFor(session: WorkoutSession, workouts: Workout[], programmeId?: string) {
  if (!session.programmeDraftId || session.programmeDraftId !== programmeId) return undefined;
  const sameName = workouts.filter(item => plain(item.name) === plain(session.workoutName));
  return workouts.find(item => item.id === session.workoutId) ?? (sameName.length === 1 ? sameName[0] : undefined);
}

export default function WorkoutPortal({ initialWorkout }: { initialWorkout: string }) {
  const router = useRouter();
  const [data, setData] = useState<WorkoutData | null>(null);
  const [selected, setSelected] = useState(initialWorkout);
  const [open, setOpen] = useState(true);
  const [view, setView] = useState<View>("focus");
  const [finished, setFinished] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const lock = useRef(false);

  const report = useCallback((error: unknown, message: string) => {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") router.replace("/login");
    else setError(message);
  }, [router]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const result = await loadWorkouts(signal);
    if (!signal?.aborted) setData(result);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setView(lastView());
    load(controller.signal).catch(error => {
      if (!controller.signal.aborted) report(error, "Your workout could not load. Check your connection and try again.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [load, report]);

  async function perform(action: () => Promise<void>, failure: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (error) { report(error, failure); }
    finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function show(next: View) {
    rememberView(next);
    setView(next);
    setOpen(true);
  }

  function start(workout: Workout, next: View) {
    void perform(async () => {
      await saveWorkout({ action: "start_or_resume", workoutId: workout.id, workoutName: workout.name });
      await load();
      show(next);
    }, "Couldn’t open the workout. Try again.");
  }

  function updateSession(change: (session: WorkoutSession) => WorkoutSession) {
    setData(current => current?.activeSession ? { ...current, activeSession: change(current.activeSession) } : current);
  }

  async function logSet(payload: object) {
    const { setLog } = await saveWorkout<{ setLog: SetLog }>({ action: "log_set", ...payload });
    updateSession(session => ({
      ...session, setLogs: [...session.setLogs.filter(log => log.id !== setLog.id), setLog],
    }));
  }

  async function sendReport(payload: object) {
    const { report, heldExercises } = await saveWorkout<{ report: Report; heldExercises: HeldExercise[] }>(payload);
    updateSession(session => ({ ...session, reports: [...session.reports, report] }));
    setData(current => current && { ...current, heldExercises });
  }

  function finish(session: WorkoutSession, status: "COMPLETED" | "PARTIAL", summary: string) {
    void perform(async () => {
      await saveWorkout({ action: "complete_session", sessionId: session.id, status });
      forgetDraft(session.id);
      setFinished(summary);
    }, "Couldn’t save the end of your workout. Your sets are safe. Try again.");
  }

  function replaceSession(session: WorkoutSession, workout: Workout) {
    void perform(async () => {
      await saveWorkout({ action: "complete_session", sessionId: session.id, status: "PARTIAL" });
      forgetDraft(session.id);
      setData(current => current && { ...current, activeSession: null, activeProgramme: current.publishedProgramme });
      await saveWorkout({ action: "start_or_resume", workoutId: workout.id, workoutName: workout.name });
      await load();
      show("focus");
    }, "Couldn’t open the new workout. Try again.");
  }

  const session = data?.activeSession;
  const workouts = readWorkoutProgramme(data?.activeProgramme?.training);
  const sessionWorkout = session ? workoutFor(session, workouts, data?.activeProgramme?.id) : undefined;
  const workout = sessionWorkout ?? workouts.find(item => item.id === selected) ?? workouts[0];
  const alert = error && <p className="wk-alert" role="alert">{error}</p>;

  if (finished) {
    return <Message title="Workout saved" text={finished}>
      <Link className="wk-primary" href="/client/dashboard">Back to Today</Link>
      <Link className="wk-link" href="/client/progress">See your progress</Link>
    </Message>;
  }
  if (loading) return <Message title="Your workout" text="Loading…" />;
  if (!data) {
    return <Message title="Your workout" text="">
      {alert}
      <button className="wk-primary" disabled={busy} onClick={() => void perform(() => load(), "Your workout could not load. Check your connection and try again.")}>Try again</button>
      <Link className="wk-link" href="/client/dashboard">Back to Today</Link>
    </Message>;
  }
  if (data.status === "SAFETY_HELD") {
    return <Message title="Coaching on hold" text="Your account shows the next step while Sahmi reviews your assessment.">
      <Link className="wk-primary" href="/account">View account</Link>
    </Message>;
  }
  if (session && !sessionWorkout) {
    return <UnmatchedSession session={session} workouts={readWorkoutProgramme(data.publishedProgramme?.training)}
      busy={busy} alert={alert} onReplace={next => replaceSession(session, next)}
      onClose={() => finish(session, "PARTIAL", "Your logged sets are saved.")} />;
  }
  if (!workout) {
    return <Message title="No workout yet" text="Your workouts will appear here when Sahmi publishes your plan.">
      <Link className="wk-primary" href="/client/dashboard">Back to Today</Link>
    </Message>;
  }
  if (session && open) {
    return <WorkoutLogger key={session.id} session={session} workout={workout} data={data} view={view} busy={busy} error={error}
      onView={show} onBack={() => setOpen(false)} onLog={logSet} onReport={sendReport}
      onFinish={(status, summary) => finish(session, status, summary)} onError={report} onClearError={() => setError("")} />;
  }

  const other: View = view === "focus" ? "table" : "focus";
  return (
    <div className="wk wk-details">
      <div className="wk-photo" data-photo="training">
        <Link className="wk-round wk-glass" href="/client/plan" aria-label="Back to Plan"><PortalIcon name="back" /></Link>
      </div>
      <div className="wk-heading">
        <h1>{workout.name}</h1>
        <p>{[plural(workout.exercises.length, "exercise"), workout.focus].filter(Boolean).join(" · ")}</p>
      </div>
      {!session && workouts.length > 1 && <div className="wk-chips" role="group" aria-label="Choose a workout">
        {workouts.map(item => <button key={item.id} aria-pressed={item.id === workout.id} onClick={() => setSelected(item.id)}>{item.name}</button>)}
      </div>}
      <ol className="wk-plan">
        {workout.exercises.map((exercise, index) => {
          const last = data.previousPerformance[exercise.id]?.rows[0]?.[0];
          const held = data.heldExercises.some(item => item.slotId === exercise.id || item.exerciseId === exercise.id);
          return <li key={exercise.id}>
            <span className="wk-number" aria-hidden="true">{index + 1}</span>
            <div><strong>{exercise.name}</strong><small>{prescription(exercise)}</small></div>
            <span className={held ? "wk-danger" : undefined}>{held ? "On hold" : last ? `Last ${last} kg` : ""}</span>
          </li>;
        })}
      </ol>
      <div className="wk-actions">
        {alert}
        <button className="wk-primary" disabled={busy} onClick={() => session ? show(view) : start(workout, view)}>
          <PortalIcon name="play" />{busy ? "Opening…" : session ? "Resume workout" : "Start workout"}
        </button>
        <button className="wk-link" disabled={busy} onClick={() => session ? show(other) : start(workout, other)}>
          {session ? other === "table" ? "See all sets" : "Open Focus" : other === "table" ? "Start with all sets" : "Start in Focus"}
        </button>
      </div>
    </div>
  );
}

function Message({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return <div className="wk wk-message">
    <div role="status"><h1>{title}</h1>{text && <p>{text}</p>}</div>
    {children}
  </div>;
}

/** An open session whose programme has since changed. Its sets are kept, but it can't be carried on. */
function UnmatchedSession({ session, workouts, busy, alert, onReplace, onClose }: {
  session: WorkoutSession; workouts: Workout[]; busy: boolean; alert: React.ReactNode;
  onReplace: (workout: Workout) => void; onClose: () => void;
}) {
  const [selected, setSelected] = useState("");
  const next = workouts.find(item => item.id === selected) ?? workouts[0];
  const sets = session.setLogs.filter(log => log.completed);
  return <Message title={session.workoutName} text="Your plan has changed since you started this workout. Save it to keep the sets you logged.">
    {alert}
    {sets.length > 0 && <details className="wk-saved">
      <summary>{plural(sets.length, "set")} logged</summary>
      <ul>{sets.map(log => <li key={log.id}>{log.exerciseName}: {log.weightKg} kg × {log.reps}</li>)}</ul>
    </details>}
    {workouts.length > 1 && <label className="wk-field">Next workout
      <select value={next.id} disabled={busy} onChange={event => setSelected(event.target.value)}>
        {workouts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {next && <button className="wk-primary" disabled={busy} onClick={() => onReplace(next)}>Save and start {next.name}</button>}
    <button className="wk-link" disabled={busy} onClick={onClose}>Save and close</button>
  </Message>;
}
