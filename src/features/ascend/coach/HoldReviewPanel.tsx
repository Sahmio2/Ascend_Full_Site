"use client";

import { useState } from "react";

export interface CoachHold {
  source: "REGISTRATION" | "ASSESSMENT";
  hold: string;
  kind: "safety" | "setup" | "guardian" | "age";
  label: string;
  reasons: string[];
  canResolve: boolean;
}

export interface CoachHoldReview {
  id: string;
  source: CoachHold["source"];
  hold: string;
  reasons: string[];
  decision: "KEEP_HOLD" | "RESOLVE";
  note: string;
  evidence: string | null;
  clientMessage: string | null;
  reviewerEmail: string;
  createdAt: string;
}

const HOLD_NAMES: Record<string, string> = {
  SAFETY_HOLD: "Registration safety hold",
  SAFETY_HELD: "Assessment safety hold",
  EQUIPMENT_HOLD: "Equipment hold",
  NOT_READY: "Not ready to start",
};

const ERRORS: Record<string, string> = {
  HOLD_CHANGED: "This client’s answers or hold changed while you were reviewing. Reload the page and review the latest answers.",
  EVIDENCE_REQUIRED: "Record the professional guidance or evidence you relied on before clearing a safety hold.",
  UNAUTHENTICATED: "Your session has ended. Sign in again to record this decision.",
};

const LOCKED_NOTES = {
  guardian: "This stays on hold until verified guardian consent and the young person’s agreement are recorded. ASCEND cannot record those yet.",
  age: "Paid coaching stays on hold for under-16s until the age policy is settled.",
};

const reviewDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos",
});

interface Props {
  clientId: string;
  holds: CoachHold[];
  reviews: CoachHoldReview[];
  onReviewed: (result: { holds: CoachHold[]; holdReviews: CoachHoldReview[] }) => void;
}

export default function HoldReviewPanel({ clientId, holds, reviews, onReviewed }: Props) {
  return (
    <div className="section">
      {holds.length === 0 && (
        <div className="info-banner">
          <div><strong>No open holds.</strong> This is not medical clearance. You still review the assessment and publish the plan yourself.</div>
        </div>
      )}
      {holds.map((hold) => (
        <HoldForm key={`${hold.source}-${hold.hold}`} clientId={clientId} hold={hold} onReviewed={onReviewed} />
      ))}

      <div className="rule" />
      <div className="section-title">Decision history</div>
      {reviews.length === 0 ? (
        <p className="workspace-hint">No decisions recorded yet.</p>
      ) : (
        <ol className="hold-history">
          {reviews.map((review) => (
            <li key={review.id}>
              <strong>
                {HOLD_NAMES[review.hold] || review.hold}: {review.decision === "RESOLVE" ? "cleared" : "kept on hold"}
              </strong>
              <small>{reviewDate.format(new Date(review.createdAt))} · {review.reviewerEmail}</small>
              <p>{review.note}</p>
              {review.evidence && <p><b>Evidence:</b> {review.evidence}</p>}
              {review.clientMessage && <p><b>Message to client:</b> {review.clientMessage}</p>}
              <p><b>Reason for hold:</b> {review.reasons.join("; ")}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function HoldForm({ clientId, hold, onReviewed }: Omit<Props, "holds" | "reviews"> & { hold: CoachHold }) {
  const [decision, setDecision] = useState<CoachHoldReview["decision"]>("KEEP_HOLD");
  const [note, setNote] = useState("");
  const [evidence, setEvidence] = useState("");
  const [clientMessage, setClientMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const id = `hold-${hold.source.toLowerCase()}`;
  const resolving = decision === "RESOLVE";
  const evidenceNeeded = resolving && hold.kind === "safety";

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/coach/clients/${clientId}/holds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: hold.source, hold: hold.hold, reasons: hold.reasons, decision, note, evidence,
          clientMessage: resolving ? "" : clientMessage,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(ERRORS[result.error] || "The decision was not saved. Try again.");
        return;
      }
      setNote("");
      setEvidence("");
      setClientMessage("");
      setDecision("KEEP_HOLD");
      onReviewed(result);
    } catch {
      setError("The decision was not saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="hold-review">
      <div className={`info-banner ${hold.kind === "setup" ? "warn" : "danger"}`}>
        <div>
          <strong>{hold.label} from {hold.source === "REGISTRATION" ? "registration" : "the private assessment"}.</strong>
          <ul>{hold.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        </div>
      </div>

      {!hold.canResolve ? (
        <p className="workspace-hint">{hold.kind === "age" ? LOCKED_NOTES.age : LOCKED_NOTES.guardian}</p>
      ) : (
        <form onSubmit={save}>
          <fieldset className="hold-choice">
            <legend className="input-label">Decision</legend>
            <label><input type="radio" name={`${id}-decision`} checked={!resolving} onChange={() => setDecision("KEEP_HOLD")} /> Keep on hold</label>
            <label><input type="radio" name={`${id}-decision`} checked={resolving} onChange={() => setDecision("RESOLVE")} /> Clear this hold</label>
          </fieldset>

          {resolving && (
            <p className="workspace-hint">
              Only clear what is within coaching scope. You cannot give medical clearance. Any other hold stays in place, and no plan is published.
            </p>
          )}

          <label className="input-label" htmlFor={`${id}-note`}>Reason for this decision (private)</label>
          <textarea id={`${id}-note`} className="text-field" required maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />

          <label className="input-label" htmlFor={`${id}-evidence`}>
            Professional guidance or evidence (private{evidenceNeeded ? ", required" : ", optional"})
          </label>
          <textarea id={`${id}-evidence`} className="text-field" required={evidenceNeeded} maxLength={4000} value={evidence} onChange={(e) => setEvidence(e.target.value)} />

          {!resolving && (
            <>
              <label className="input-label" htmlFor={`${id}-message`}>Next step shown to the client (optional)</label>
              <textarea id={`${id}-message`} className="text-field" maxLength={1000} value={clientMessage} onChange={(e) => setClientMessage(e.target.value)} />
            </>
          )}

          {error && <p className="hold-error" role="alert">{error}</p>}
          <button className="btn primary" type="submit" disabled={saving}>
            {saving ? "Saving…" : resolving ? "Clear this hold" : "Save and keep on hold"}
          </button>
        </form>
      )}
    </div>
  );
}
