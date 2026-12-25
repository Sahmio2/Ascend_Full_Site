"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { HoldReview } from "@/generated/prisma/client";
import type { OpenHold } from "@/server/holds";
import { flagLabel } from "../public-apply/assessment/assessmentData";
import { formatDateTime } from "./format";
import styles from "./Coach.module.css";

type Decision = HoldReview["decision"];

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

interface Props {
  clientId: string;
  holds: OpenHold[];
  reviews: HoldReview[];
}

const reasonsOf = (reasons: unknown) => (Array.isArray(reasons) ? reasons : []).map(reason => flagLabel(String(reason)));

export default function HoldReviewPanel({ clientId, holds, reviews }: Props) {
  return (
    <>
      {holds.length === 0 && (
        <p className={styles.notice}>
          <strong>No open holds.</strong> This is not medical clearance. Read the assessment before you plan any training.
        </p>
      )}
      {holds.map(hold => <HoldForm key={`${hold.source}-${hold.hold}`} clientId={clientId} hold={hold} />)}

      {reviews.length > 0 && (
        <section className={styles.card}>
          <h2>Your decisions</h2>
          <ol className={styles.history}>
            {reviews.map(review => (
              <li key={review.id}>
                <strong>{HOLD_NAMES[review.hold] || review.hold}: {review.decision === "RESOLVE" ? "cleared" : "kept on hold"}</strong>
                <small>{formatDateTime(review.createdAt)} · {review.reviewerEmail}</small>
                <p>{review.note}</p>
                {review.evidence && <p><b>Evidence:</b> {review.evidence}</p>}
                {review.clientMessage && <p><b>Shown to the client:</b> {review.clientMessage}</p>}
                <p><b>Why it was held:</b> {reasonsOf(review.reasons).join("; ")}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function HoldForm({ clientId, hold }: { clientId: string; hold: OpenHold }) {
  const router = useRouter();
  const [decision, setDecision] = useState<Decision>("KEEP_HOLD");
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
      router.refresh();
    } catch {
      setError("The decision was not saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${styles.card} ${styles.ink}`} data-hold={hold.kind}>
      <h2>{hold.label} from {hold.source === "REGISTRATION" ? "registration" : "the assessment"}</h2>
      <ul className={styles.reasons}>{reasonsOf(hold.reasons).map(reason => <li key={reason}>{reason}</li>)}</ul>

      {!hold.canResolve ? (
        <p className={styles.muted}>{hold.kind === "age" ? LOCKED_NOTES.age : LOCKED_NOTES.guardian}</p>
      ) : (
        <form onSubmit={save} className={styles.form}>
          <fieldset>
            <legend>Decision</legend>
            <label><input type="radio" name={`${id}-decision`} checked={!resolving} onChange={() => setDecision("KEEP_HOLD")} /> Keep on hold</label>
            <label><input type="radio" name={`${id}-decision`} checked={resolving} onChange={() => setDecision("RESOLVE")} /> Clear this hold</label>
          </fieldset>

          {resolving && (
            <p className={styles.muted}>
              Only clear what is within coaching scope. You cannot give medical clearance. Any other hold stays in place.
            </p>
          )}

          <label htmlFor={`${id}-note`}>Reason for this decision (private)</label>
          <textarea id={`${id}-note`} rows={3} required maxLength={4000} value={note} onChange={event => setNote(event.target.value)} />

          <label htmlFor={`${id}-evidence`}>Professional guidance or evidence (private{evidenceNeeded ? ", required" : ", optional"})</label>
          <textarea id={`${id}-evidence`} rows={2} required={evidenceNeeded} maxLength={4000} value={evidence} onChange={event => setEvidence(event.target.value)} />

          {!resolving && (
            <>
              <label htmlFor={`${id}-message`}>Message shown on the client’s account page (optional)</label>
              <textarea id={`${id}-message`} rows={2} maxLength={1000} value={clientMessage} onChange={event => setClientMessage(event.target.value)} />
            </>
          )}

          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.primary} type="submit" disabled={saving}>
            {saving ? "Saving…" : resolving ? "Clear this hold" : "Save and keep on hold"}
          </button>
        </form>
      )}
    </section>
  );
}
