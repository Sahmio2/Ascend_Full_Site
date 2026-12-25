"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Activity } from "@/server/activity";
import { fullDate, mealStates, dayDate } from "../portal/view";
import { formatDate, formatDateTime } from "./format";
import styles from "./Coach.module.css";

const ERRORS: Record<string, string> = {
  ALREADY_ANSWERED: "This was already answered, perhaps in another tab. Reload the page to see it.",
  UNAUTHENTICATED: "Your session has ended. Sign in again to save this.",
};
const STATUS: Record<string, string> = { COMPLETED: "Every set logged", PARTIAL: "Ended early", IN_PROGRESS: "Not finished yet" };

/** One box and one button, for each thing Sahmi can write back. */
function Answer({ clientId, action, id, label, button, rows = 3 }: {
  clientId: string; action: "review_pain" | "reply" | "next_step"; id?: string; label: string; button: string; rows?: number;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const field = `${action}-${id ?? "new"}`;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/coach/clients/${clientId}/activity`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, id, text }),
      });
      if (response.ok) {
        setText("");
        router.refresh();
      } else {
        const result = await response.json().catch(() => ({}));
        setError(ERRORS[result.error] ?? "This was not saved. Try again.");
      }
    } catch {
      setError("This was not saved. Check your connection and try again.");
    }
    setSaving(false);
  }

  return (
    <form className={styles.form} onSubmit={save}>
      <label htmlFor={field}>{label}</label>
      <textarea id={field} rows={rows} required maxLength={action === "next_step" ? 600 : 4000} value={text} onChange={event => setText(event.target.value)} />
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={styles.primary} disabled={saving || !text.trim()}>{saving ? "Saving…" : button}</button>
    </form>
  );
}

export default function ActivityPanel({ clientId, name, activity }: { clientId: string; name: string; activity: Activity }) {
  const { pain, notes, messages, nextSteps, workouts, meals, weighIns } = activity;
  const openPain = pain.filter(item => !item.reviewedAt);
  const waiting = messages.filter(item => !item.repliedAt);
  const answered = messages.filter(item => item.repliedAt);
  const reviewed = pain.filter(item => item.reviewedAt);

  return (
    <div className={styles.assessment}>
      <div className={styles.aside}>
        {openPain.map(item => (
          <section key={item.id} className={`${styles.card} ${styles.ink}`} data-hold="safety">
            <h2>Pain report: {item.exerciseName}</h2>
            <p className={styles.written}>{item.body || `${name} did not add any details.`}</p>
            <small>{item.session.workoutName}, {formatDateTime(item.createdAt)}</small>
            <p className={styles.muted}>{name} can’t log this exercise until you review it. You cannot give medical clearance.</p>
            <Answer clientId={clientId} action="review_pain" id={item.id} label="What you decided (private)" button="Take off hold" />
          </section>
        ))}
        {waiting.map(item => (
          <section key={item.id} className={styles.card}>
            <h2>Message from {name}</h2>
            <p className={styles.written}>{item.body}</p>
            <small>{formatDateTime(item.createdAt)}</small>
            <Answer clientId={clientId} action="reply" id={item.id} label="Your reply" button="Send reply" />
          </section>
        ))}
        <section className={styles.card}>
          <h2>What to do next</h2>
          <p className={styles.muted}>{name} sees the latest one on the Progress page.</p>
          <Answer clientId={clientId} action="next_step" label="Next step for this client" button="Share next step" rows={2} />
          {nextSteps.length > 0 && <ol className={styles.history}>{nextSteps.map(item => <li key={item.id}><p className={styles.written}>{item.text}</p><small>{formatDate(item.at)}</small></li>)}</ol>}
        </section>
        {weighIns.length > 0 && <section className={styles.card}>
          <h2>Bodyweight</h2>
          <dl className={styles.told}>{weighIns.map(item => <div key={item.id}><dt>{formatDate(item.at)}</dt><dd>{item.kg} kg</dd></div>)}</dl>
        </section>}
        {(answered.length > 0 || reviewed.length > 0 || notes.length > 0) && <section className={styles.card}>
          <h2>Earlier messages and notes</h2>
          <ol className={styles.history}>
            {notes.map(item => <li key={item.id}><strong>Note on {item.exerciseName}</strong><p className={styles.written}>{item.body}</p><small>{formatDateTime(item.createdAt)}</small></li>)}
            {answered.map(item => <li key={item.id}><strong>Message</strong><p className={styles.written}>{item.body}</p><p className={styles.written}><b>You replied:</b> {item.reply}</p><small>{formatDateTime(item.repliedAt!)}</small></li>)}
            {reviewed.map(item => <li key={item.id}><strong>Pain on {item.exerciseName}, reviewed</strong>{item.body && <p className={styles.written}>{item.body}</p>}<p className={styles.written}><b>You decided:</b> {item.reviewNote}</p><small>{formatDateTime(item.reviewedAt!)}</small></li>)}
          </ol>
        </section>}
      </div>
      <div className={styles.answersColumn}>
        <section className={styles.card}>
          <h2>Workouts</h2>
          {workouts.length === 0 ? <p className={styles.muted}>{name} hasn’t logged a workout yet.</p> : <ol className={styles.history}>{workouts.map(workout => (
            <li key={workout.id}>
              <h3>{workout.name}</h3>
              <small>{formatDate(workout.at)}. {STATUS[workout.status] ?? workout.status}</small>
              <dl className={styles.told}>{workout.exercises.map(item => <div key={item.name}><dt>{item.name}</dt><dd>{item.sets}</dd></div>)}</dl>
            </li>
          ))}</ol>}
        </section>
        <section className={styles.card}>
          <h2>Meals</h2>
          {meals.length === 0 ? <p className={styles.muted}>{name} hasn’t recorded a meal yet.</p> : <ol className={styles.history}>{meals.map(day => (
            <li key={day.date}>
              <h3>{fullDate.format(dayDate(day.date))}</h3>
              <dl className={styles.told}>
                {day.meals.map(item => <div key={item.id}><dt>{item.name}</dt><dd>{mealStates[item.status]}{item.foods && `: ${item.foods}`}</dd></div>)}
                {day.extras && <div><dt>Also ate</dt><dd>{day.extras}</dd></div>}
              </dl>
            </li>
          ))}</ol>}
        </section>
      </div>
    </div>
  );
}
