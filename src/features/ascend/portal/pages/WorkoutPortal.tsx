"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { readWorkoutProgramme, restSeconds, type Exercise, type Workout } from "../data/workoutProgramme";

type SetLog = { id: string; slotId: string; exerciseId: string; exerciseName: string; setIndex: number; isWarmup: boolean; weightKg: string; reps: number; completed: boolean };
type Session = { id: string; workoutId: string; workoutName: string; programmeDraftId: string | null; setLogs: SetLog[] };
type Programme = { id: string; version: string; training: unknown };
type PortalData = {
  status: "ACTIVE" | "NO_PLAN" | "SAFETY_HELD";
  activeProgramme: Programme | null;
  publishedProgramme: Programme | null;
  activeSession: Session | null;
  previousPerformance: Record<string, { date: string; rows: [string, string][] }>;
  completedSessionsCount: number;
  recentSessions: { id: string; workoutName: string; status: string; startedAt: string; completedAt: string | null }[];
};

const endpoint = "/api/client/workouts";
const restKey = "ascend-workout-rest";
const sessionDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

async function api<T>(init?: RequestInit): Promise<T> {
  const response = await fetch(endpoint, { cache: "no-store", ...init });
  if (response.status === 401) throw new Error("UNAUTHENTICATED");
  if (!response.ok) throw new Error("REQUEST_FAILED");
  return response.json();
}

function save<T>(payload: object) {
  return api<T>({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
}

function prescription(exercise: Exercise) {
  return [`${exercise.sets} ${exercise.sets === 1 ? "set" : "sets"}`, exercise.reps && `${exercise.reps} reps`, exercise.rest && `Rest ${exercise.rest}`].filter(Boolean).join("  /  ");
}

export default function WorkoutPortal({ firstName }: { firstName: string }) {
  const router = useRouter();
  const [data, setData] = useState<PortalData | null>(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [historyStale, setHistoryStale] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    const result = await api<PortalData>({ signal });
    if (!signal?.aborted) setData(result);
    return result;
  }, []);

  const report = useCallback((error: unknown, message: string) => {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") router.replace("/login");
    else setError(message);
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).catch(error => {
      if (!controller.signal.aborted) report(error, "Your programme could not load. Try again.");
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

  function begin(workout: Workout) {
    void perform(async () => {
      setNotice("");
      await save({ action: "start_or_resume", workoutId: workout.id, workoutName: workout.name });
      await load();
      heading.current?.focus();
    }, "Couldn’t open the workout. Try starting it again to resume where you left off.");
  }

  async function logSet(payload: object) {
    setError("");
    const { setLog } = await save<{ setLog: SetLog }>({ action: "log_set", ...payload });
    setData(current => current?.activeSession ? {
      ...current,
      activeSession: {
        ...current.activeSession,
        setLogs: [...current.activeSession.setLogs.filter(log => log.id !== setLog.id), setLog],
      },
    } : current);
    return setLog;
  }

  function finish(session: Session, status: "COMPLETED" | "PARTIAL") {
    void perform(async () => {
      await save({ action: "complete_session", sessionId: session.id, status });
      setData(current => current ? {
        ...current, activeSession: null, completedSessionsCount: current.completedSessionsCount + 1,
      } : current);
      setNotice(status === "COMPLETED" ? "Workout complete. Your sets are saved." : "Partial workout saved.");
      heading.current?.focus();
      try {
        await load();
        setHistoryStale(false);
      } catch (error) {
        setHistoryStale(true);
        report(error, "Your workout was saved. Refresh to see the latest history.");
      }
    }, "Couldn’t confirm that the workout ended. Try again.");
  }

  const workouts = readWorkoutProgramme(data?.activeProgramme?.training);
  const workout = workouts.find(workout => workout.id === selected) ?? workouts[0];
  const recoveryWorkouts = readWorkoutProgramme(data?.publishedProgramme?.training);
  const recoveryWorkout = recoveryWorkouts.find(item => item.id === selected) ?? recoveryWorkouts[0];
  const session = data?.activeSession;
  const normalizedName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
  const matchingNames = session ? workouts.filter(item => normalizedName(item.name) === normalizedName(session.workoutName)) : [];
  const activeWorkout = session?.programmeDraftId && session.programmeDraftId === data?.activeProgramme?.id
    ? workouts.find(item => item.id === session.workoutId) ?? (matchingNames.length === 1 ? matchingNames[0] : undefined)
    : undefined;

  function replaceUnmatchedSession(session: Session, workout: Workout) {
    void perform(async () => {
      await save({ action: "complete_session", sessionId: session.id, status: "PARTIAL" });
      setData(current => current ? {
        ...current, activeSession: null, completedSessionsCount: current.completedSessionsCount + 1,
      } : current);
      setNotice("Previous session saved as partial.");
      try {
        await save({ action: "start_or_resume", workoutId: workout.id, workoutName: workout.name });
        await load();
      } catch (error) {
        report(error, "Your previous session was saved. Select Start workout to try again.");
      }
    }, "Couldn’t save the previous session. Try again.");
  }

  return (
    <div className="workoutPortal">
      <Link className="wpBack" href="/client/workouts">Workout plan</Link>
      <div className="wpBody">
        <div className="wpIntro">
          <div><p>{firstName ? `${firstName}’s training` : "Your training"}</p><h1 ref={heading} tabIndex={-1}>Workouts</h1></div>
          {data && data.status !== "SAFETY_HELD" && <div className="wpTotal"><strong>{data.completedSessionsCount}</strong><span>Sessions logged</span></div>}
        </div>
        {notice && <p className="wpNotice" role="status">{notice}</p>}
        {error && <p className="wpError" role="alert">{error}</p>}
        {historyStale && <button className="wpOutline wpRefresh" disabled={busy} onClick={() => void perform(async () => {
          await load();
          setHistoryStale(false);
        }, "Your workout was saved. Refresh to see the latest history.")}>Refresh history</button>}
        {loading ? <p className="wpPanel" role="status">Loading your programme…</p> : !data ? (
          <button className="wpButton" disabled={busy} onClick={() => void perform(() => load().then(() => undefined), "Your programme could not load. Try again.")}>Try again</button>
        ) : data.status === "SAFETY_HELD" ? (
          <section className="wpPanel"><h2>Coaching on hold</h2><p>Check your account for next steps while your coach reviews your assessment.</p><Link href="/account">View account</Link></section>
        ) : session && activeWorkout ? (
          <SessionLogger key={session.id} session={session} workout={activeWorkout} previous={data.previousPerformance} busy={busy} onLog={logSet} onFinish={status => finish(session, status)} onError={report} />
        ) : session ? (
          <section className="wpPanel">
            <h2>{session.workoutName}</h2>
            <p>This session can’t be matched to its original workout. Save it as partial to keep your logged sets.</p>
            {session.setLogs.length > 0 && <details>
              <summary>Previously saved sets ({session.setLogs.length})</summary>
              <ul>{session.setLogs.map(log => <li key={log.id}>
                {log.exerciseName} / {log.isWarmup ? "Warm-up" : "Set"} {log.setIndex + 1} / {log.weightKg} kg × {log.reps}
              </li>)}</ul>
            </details>}
            <div className="wpSessionFooter">
              {recoveryWorkout && <>
                <label>Next workout <select className="wpOutline" value={recoveryWorkout.id} disabled={busy} onChange={event => setSelected(event.target.value)}>
                  {recoveryWorkouts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></label>
                <button className="wpButton" disabled={busy} onClick={() => replaceUnmatchedSession(session, recoveryWorkout)}>Save and start new workout</button>
              </>}
              <button className="wpOutline" disabled={busy} onClick={() => finish(session, "PARTIAL")}>Close as partial</button>
            </div>
          </section>
        ) : workout ? (
          <>
            <section className="wpHero" aria-labelledby="wpWorkout">
              <div>
                <p className="wpVersion">Programme {data.activeProgramme?.version}</p>
                <h2 id="wpWorkout">{workout.name}</h2>
                <p>{workout.exercises.length} {workout.exercises.length === 1 ? "exercise" : "exercises"}{workout.focus && ` / ${workout.focus}`}</p>
                <button className="wpButton" disabled={busy} onClick={() => begin(workout)}>{busy ? "Opening workout…" : "Start workout"} <span aria-hidden="true">›</span></button>
              </div>
            </section>
            <div className="wpPlan">
              <section className="wpPanel">
                <h2>Your programme</h2>
                {workouts.map((item, index) => (
                  <button key={item.id} className="wpWorkoutChoice" aria-pressed={item.id === workout.id} onClick={() => setSelected(item.id)} disabled={busy}>
                    <span className="wpIndex">{String(index + 1).padStart(2, "0")}</span>
                    <span><strong>{item.name}</strong><small>{item.exercises.length} {item.exercises.length === 1 ? "exercise" : "exercises"}</small></span>
                  </button>
                ))}
              </section>
              <section className="wpPanel">
                <h2>Exercise breakdown</h2>
                <ol className="wpExercises">
                  {workout.exercises.map(exercise => <li key={exercise.id}><strong>{exercise.name}</strong><small>{prescription(exercise)}</small>{exercise.notes && <p>{exercise.notes}</p>}</li>)}
                </ol>
              </section>
            </div>
          </>
        ) : (
          <section className="wpHero"><div><h2>Your programme</h2><p>Your workouts will appear here when your coach publishes your training plan.</p><Link className="wpButton" href="/account">Back to account</Link></div></section>
        )}
        {data && data.status !== "SAFETY_HELD" && !session && data.recentSessions.length > 0 && (
          <section className="wpPanel wpHistory">
            <h2>Recent workouts</h2>
            <ul>
              {data.recentSessions.map(item => <li key={item.id}>
                <div><strong>{item.workoutName}</strong><small>{sessionDate.format(new Date(item.completedAt ?? item.startedAt))}</small></div>
                <span>{item.status === "PARTIAL" ? "Partial" : "Complete"}</span>
              </li>)}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function SessionLogger({ session, workout, previous, busy, onLog, onFinish, onError }: {
  session: Session;
  workout: Workout;
  previous: PortalData["previousPerformance"];
  busy: boolean;
  onLog: (payload: object) => Promise<SetLog>;
  onFinish: (status: "COMPLETED" | "PARTIAL") => void;
  onError: (error: unknown, message: string) => void;
}) {
  const [mode, setMode] = useState<"focus" | "table">("focus");
  const [focus, setFocus] = useState(() => {
    const index = workout.exercises.findIndex(exercise =>
      session.setLogs.filter(log => log.slotId === exercise.id && !log.isWarmup && log.completed).length < exercise.sets
    );
    return Math.max(index, 0);
  });
  const [pending, setPending] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const saving = useRef(false);

  useEffect(() => {
    try {
      const stored = Number(sessionStorage.getItem(`${restKey}:${session.id}`));
      if (stored > Date.now()) {
        setNow(Date.now());
        setDeadline(stored);
      }
    } catch { /* Logging can continue if timer storage is unavailable. */ }
  }, [session.id]);

  useEffect(() => {
    if (!deadline || now >= deadline) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 250);
    return () => window.clearTimeout(timer);
  }, [deadline, now]);

  function updateTimer(seconds: number) {
    const time = Date.now();
    const end = seconds ? time + seconds * 1000 : 0;
    setNow(time);
    setDeadline(end);
    try { sessionStorage.setItem(`${restKey}:${session.id}`, String(end)); }
    catch { /* The timer still runs for this page visit. */ }
  }

  async function submitSet(event: FormEvent<HTMLFormElement>, exercise: Exercise, setIndex: number, existing?: SetLog) {
    event.preventDefault();
    if (saving.current || busy) return;
    const values = new FormData(event.currentTarget);
    saving.current = true;
    setPending(`${exercise.id}:${setIndex}`);
    try {
      await onLog({
        sessionId: session.id, exerciseId: existing?.exerciseId ?? exercise.id,
        exerciseName: existing?.exerciseName ?? exercise.name, setIndex,
        weightKg: Number(values.get("weight")), reps: Number(values.get("reps")),
        ...(existing?.exerciseId && existing.exerciseId !== exercise.id ? { targetExerciseId: exercise.id, isSwap: true } : {}),
      });
      if (!existing?.completed && restSeconds(exercise.rest)) updateTimer(restSeconds(exercise.rest));
    } catch (error) {
      onError(error, "This set couldn’t be saved. Your entries are still in the form.");
    } finally {
      saving.current = false;
      setPending("");
    }
  }

  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const total = workout.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const logged = workout.exercises.reduce((sum, exercise) => sum + session.setLogs.filter(log =>
    !log.isWarmup && log.completed && log.slotId === exercise.id && log.setIndex >= 0 && log.setIndex < exercise.sets
  ).length, 0);

  return (
    <section className="wpSession" aria-label="Workout session">
      <header className="wpSessionHead">
        <div><p className="wpVersion">Workout in progress</p><h2>{session.workoutName}</h2><p>{logged} of {total} working sets logged</p></div>
        <div className="wpSwitch" aria-label="Logger layout" role="group">
          <button aria-pressed={mode === "focus"} onClick={() => setMode("focus")} disabled={!!pending}>Focus</button>
          <button aria-pressed={mode === "table"} onClick={() => setMode("table")} disabled={!!pending}>All exercises</button>
        </div>
      </header>
      {deadline > 0 && <div className="wpTimer"><span role="timer" aria-label="Rest timer">{seconds ? `Rest ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Rest complete"}</span><button className="wpTextButton" onClick={() => updateTimer(0)}>{seconds ? "Skip rest" : "Dismiss"}</button>{!seconds && <span className="wpSrOnly" role="status">Rest timer complete</span>}</div>}
      {mode === "focus" && <div className="wpFocus">
        <button className="wpTextButton" disabled={focus === 0 || !!pending} onClick={() => setFocus(focus - 1)}>Previous</button>
        <span>Exercise {focus + 1} of {workout.exercises.length}</span>
        <button className="wpTextButton" disabled={focus === workout.exercises.length - 1 || !!pending} onClick={() => setFocus(focus + 1)}>Next</button>
      </div>}
      <div className="wpLogger">
        {workout.exercises.map((exercise, index) => {
          const performance = Object.hasOwn(previous, exercise.id) ? previous[exercise.id] : undefined;
          return <section className="wpPanel" key={exercise.id} hidden={mode === "focus" && index !== focus}>
            <h3>{exercise.name}</h3>
            <p>{prescription(exercise)}</p>
            {exercise.notes && <p>{exercise.notes}</p>}
            {performance && <details><summary>Previous performance</summary><p>{performance.date} / {performance.rows.map(([weight, reps]) => `${weight} kg × ${reps}`).join(", ")}</p></details>}
            <div className="wpSetList">
              {Array.from({ length: exercise.sets }, (_, setIndex) => {
                const existing = session.setLogs.find(log => (log.slotId || log.exerciseId) === exercise.id && !log.isWarmup && log.setIndex === setIndex);
                return (
                  <form className="wpSet" key={setIndex} onSubmit={event => void submitSet(event, exercise, setIndex, existing)}>
                    <strong>Set {setIndex + 1}</strong>
                    <label>Weight (kg)<input name="weight" type="number" min="0" max="1000" step="0.01" placeholder="0" defaultValue={existing?.weightKg} /></label>
                    <label>Reps<input name="reps" type="number" min="1" max="500" required defaultValue={existing?.reps} /></label>
                    <button className="wpOutline" disabled={busy || !!pending} aria-label={`${existing?.completed ? "Update" : "Log"} ${exercise.name} set ${setIndex + 1}`}>
                      {pending === `${exercise.id}:${setIndex}` ? "Saving…" : existing?.completed ? "✓ Update" : "Log set"}
                    </button>
                  </form>
                );
              })}
            </div>
          </section>;
        })}
      </div>
      <footer className="wpSessionFooter">
        <button className="wpButton" disabled={busy || !!pending || logged === 0} onClick={() => onFinish(logged === total ? "COMPLETED" : "PARTIAL")}>{logged > 0 && logged < total ? "Save partial workout" : "Finish workout"}</button>
        {logged === 0 && <button className="wpTextButton" disabled={busy || !!pending} onClick={() => onFinish("PARTIAL")}>End session</button>}
        <Link href="/client/workouts">Back to workout plan</Link>
      </footer>
    </section>
  );
}
