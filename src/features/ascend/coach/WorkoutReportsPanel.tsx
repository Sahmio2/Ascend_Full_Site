"use client";

import { useState, type FormEvent } from "react";

export interface CoachWorkoutReport {
  id: string;
  kind: "NOTE" | "PAIN";
  exerciseName: string;
  body: string;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  reviewerEmail: string | null;
  session: { workoutName: string };
}

const reportDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

interface Props {
  clientId: string;
  reports: CoachWorkoutReport[];
  onReviewed: (reports: CoachWorkoutReport[]) => void;
}

/** What this client told Sahmi during workouts, with open pain reports first. */
export default function WorkoutReportsPanel({ clientId, reports, onReviewed }: Props) {
  const isOpen = (report: CoachWorkoutReport) => report.kind === "PAIN" && !report.reviewedAt;
  const open = reports.filter(isOpen);
  const past = reports.filter((report) => !isOpen(report));
  return (
    <>
      {open.map((report) => <PainReview key={report.id} clientId={clientId} report={report} onReviewed={onReviewed} />)}
      {past.length > 0 && (
        <>
          <div className="section-title">Workout notes and past reports</div>
          <ol className="hold-history">
            {past.map((report) => (
              <li key={report.id}>
                <strong>{report.exerciseName}: {report.kind === "PAIN" ? "pain, reviewed" : "note"}</strong>
                <small>{reportDate.format(new Date(report.createdAt))} · {report.session.workoutName}</small>
                {report.body && <p>{report.body}</p>}
                {report.reviewNote && <p><b>Your decision:</b> {report.reviewNote}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="rule" />
    </>
  );
}

function PainReview({ clientId, report, onReviewed }: Omit<Props, "reports"> & { report: CoachWorkoutReport }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/coach/clients/${clientId}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId: report.id, note }),
      });
      const result = await response.json();
      if (response.ok) return onReviewed(result.reports);
      setError(result.error === "REPORT_CHANGED"
        ? "This report was already reviewed. Reload the page to see the decision."
        : result.error === "UNAUTHENTICATED" ? "Your session has ended. Sign in again to record this decision."
          : "The decision was not saved. Try again.");
    } catch {
      setError("The decision was not saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="hold-review">
      <div className="info-banner danger">
        <div>
          <strong>Pain reported: {report.exerciseName}.</strong> {reportDate.format(new Date(report.createdAt))}, {report.session.workoutName}.
          <p>{report.body || "The client did not add details."}</p>
          <p>The client cannot log this exercise until you take it off hold.</p>
        </div>
      </div>
      <form onSubmit={save}>
        <label className="input-label" htmlFor={`pain-${report.id}`}>What you decided and why (private)</label>
        <textarea id={`pain-${report.id}`} className="text-field" required maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} />
        <p className="workspace-hint">You cannot give medical clearance. Leave the exercise on hold if you are not sure.</p>
        {error && <p className="hold-error" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Take off hold"}</button>
      </form>
    </div>
  );
}
