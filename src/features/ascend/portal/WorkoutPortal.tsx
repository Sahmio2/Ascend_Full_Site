"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { failure, send } from "./api";
import PortalIcon from "./PortalIcon";
import WorkoutLogger from "./WorkoutLogger";
import { forgetDraft, lastView, rememberView, type View } from "./useWorkoutDraft";
import { plural } from "./view";
import { isHeld, setText, type HeldExercise, type Report, type SetLog, type Workout, type WorkoutData, type WorkoutSession } from "./workout";

type Props = {
  workout: Workout;
  programmeId: string;
  day: string;
  /** Sets, reps and rest for each exercise, as Sahmi wrote them. */
  details: string[];
  initial: WorkoutData;
};

export default function WorkoutPortal({ workout, programmeId, day, details, initial }: Props) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [logging, setLogging] = useState(false);
  const [view, setView] = useState<View>("focus");
  const [finished, setFinished] = useState<{ title: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const changed = useRef(false);

  // A page reached with the back button can be older than the workout it shows.
  useEffect(() => {
    const controller = new AbortController();
    setView(lastView());
    fetch("/api/client/workouts", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then((latest: WorkoutData | null) => { if (latest && !changed.current) setData(latest); })
      .catch(() => { /* The page already has what the server sent with it. */ });
    return () => controller.abort();
  }, []);

  const perform = useCallback(async (action: () => Promise<void>, fallback: string) => {
    if (lock.current) return;
    lock.current = true;
    changed.current = true;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (error) { setError(failure(error, fallback)); }
    finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  function show(next: View) {
    rememberView(next);
    setView(next);
    setLogging(true);
    window.scrollTo(0, 0);
  }

  const { open } = data;
  const session = open && open.workoutId === workout.id && open.programmeDraftId === programmeId ? open : null;
  const other = open && !session ? open : null;
  const updateSession = (change: (session: WorkoutSession) => WorkoutSession) =>
    setData(current => current.open ? { ...current, open: change(current.open) } : current);

  async function finish(id: string) {
    const { saved } = await send<{ saved: boolean }>("workouts", "POST", { action: "finish", sessionId: id });
    forgetDraft(id);
    setData(current => ({ ...current, open: null }));
    return saved;
  }

  const start = (next: View, replace?: WorkoutSession) => void perform(async () => {
    if (replace) await finish(replace.id);
    const { session } = await send<{ session: WorkoutSession }>("workouts", "POST", { action: "start", workoutId: workout.id });
    setData(current => ({ ...current, open: session }));
    show(next);
  }, "The workout didn’t open. Check your connection and try again.");

  const end = (id: string, summary: string) => void perform(async () => {
    const saved = await finish(id);
    setFinished(saved ? { title: "Workout saved", text: summary } : { title: "Workout closed", text: "You hadn’t logged any sets, so nothing was saved." });
    router.refresh();
  }, "Your workout didn’t save. Your sets are safe. Try again.");

  async function logSet(payload: object) {
    changed.current = true;
    const { setLog } = await send<{ setLog: SetLog }>("workouts", "POST", { action: "log_set", ...payload });
    updateSession(session => ({ ...session, setLogs: [...session.setLogs.filter(log => log.id !== setLog.id), setLog] }));
  }

  async function sendReport(payload: object) {
    changed.current = true;
    const { report, held } = await send<{ report: Report; held: HeldExercise[] }>("workouts", "POST", payload);
    updateSession(session => ({ ...session, reports: [...session.reports, report] }));
    setData(current => ({ ...current, held }));
  }

  const alert = error && <p className="wk-alert" role="alert">{error}</p>;

  if (finished) {
    return <Message title={finished.title} text={finished.text}>
      <Link className="wk-primary" href="/client" prefetch={false}>Back to Today</Link>
      <Link className="wk-link" href="/client/progress" prefetch={false}>See your progress</Link>
    </Message>;
  }
  if (session && logging) {
    return <WorkoutLogger key={session.id} session={session} workout={workout} data={data} view={view} busy={busy} error={error}
      onView={show} onBack={() => { setError(""); setLogging(false); window.scrollTo(0, 0); }} onLog={logSet} onReport={sendReport}
      onFinish={summary => end(session.id, summary)} onError={setError} />;
  }

  const otherView: View = view === "focus" ? "table" : "focus";
  const loggedSets = other?.setLogs.filter(log => log.completed).length ?? 0;
  return (
    <div className="wk wk-details">
      <div className="wk-photo" data-photo="training">
        <Link className="wk-round wk-glass" href="/client/plan" aria-label="Back to your plan" prefetch={false}><PortalIcon name="back" /></Link>
      </div>
      <div className="wk-heading">
        <h1>{workout.name}</h1>
        <p>{[workout.name.startsWith(day) ? "" : day, workout.focus].filter(Boolean).join(" · ")}</p>
      </div>
      <ol className="wk-plan">
        {workout.exercises.map((exercise, index) => {
          const last = data.previous[exercise.id]?.rows[0];
          const held = isHeld(data.held, exercise.id, exercise.id);
          return <li key={exercise.id}>
            <span className="wk-number" aria-hidden="true">{index + 1}</span>
            <div>
              <strong>{exercise.name}</strong>
              <small>{details[index]}</small>
              {exercise.swaps.length > 0 && <small>You can swap it for: {exercise.swaps.map(item => item.name).join(", ")}</small>}
            </div>
            <span className={held ? "wk-danger" : undefined}>{held ? "On hold" : last ? `Last ${setText(last.kg, last.reps, exercise.timed)}` : ""}</span>
          </li>;
        })}
      </ol>
      <div className="wk-actions">
        {alert}
        {other ? <>
          <p>{other.programmeDraftId === programmeId
            ? `You still have ${other.workoutName} open, with ${plural(loggedSets, "set")} logged.`
            : `Your plan has changed since you started ${other.workoutName}. Your ${plural(loggedSets, "logged set")} will be kept.`}</p>
          <button className="wk-primary" disabled={busy} onClick={() => start(view, other)}>{busy ? "Opening…" : "Save it and start this one"}</button>
          {other.programmeDraftId === programmeId && <Link className="wk-link" href={`/client/plan/${other.workoutId}`} prefetch={false}>Go back to {other.workoutName}</Link>}
        </> : <>
          <button className="wk-primary" disabled={busy} onClick={() => session ? show(view) : start(view)}>
            <PortalIcon name="play" />{busy ? "Opening…" : session ? "Resume workout" : "Start workout"}
          </button>
          <button className="wk-link" disabled={busy} onClick={() => session ? show(otherView) : start(otherView)}>
            {otherView === "table" ? "Open all sets" : "One set at a time"}
          </button>
        </>}
      </div>
    </div>
  );
}

function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="wk wk-message">
    <div role="status"><h1>{title}</h1>{text && <p>{text}</p>}</div>
    {children}
  </div>;
}
