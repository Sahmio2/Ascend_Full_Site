"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccessShell from "./AccessShell";
import PayMembership from "./PayMembership";
import { formatNaira, MONTHLY_PRICE } from "@/features/ascend/price";
import type { AccountSnapshot } from "@/server/auth";

interface PaymentRecord {
  reference: string;
  amountKobo: number;
  status: "SUCCESS" | "REFUNDED";
  paidAt: string | null;
}

const longDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Africa/Lagos" });

const cancelUnknown = "We couldn’t check whether your membership was cancelled. Refresh this page to see its status.";
const cancelErrors: Record<string, string> = {
  CANCELLATION_NOT_CONFIRMED:
    "Not cancelled yet. Paystack hasn’t confirmed it, so you could still be charged. Please try again in a few minutes.",
  SUBSCRIPTION_NOT_LINKED:
    "Not cancelled. We can’t find your Paystack subscription, so you could still be charged. Please contact Sahmi before your next payment date.",
};

export default function MembershipBilling() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const cancelDialog = useRef<HTMLDialogElement>(null);
  const [cancelAck, setCancelAck] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [openingCard, setOpeningCard] = useState(false);
  const [canUpdateCard, setCanUpdateCard] = useState(false);
  const [payments, setPayments] = useState<PaymentRecord[] | null>(null);
  const [msg, setMsg] = useState<{ text: string; good?: boolean } | null>(null);

  const handleUpdateCard = async () => {
    setOpeningCard(true);
    setMsg(null);
    try {
      const res = await fetch("/api/billing/payment-method", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error();
      window.location.assign(data.url);
    } catch {
      setMsg({ text: "We couldn’t open Paystack’s card page. Please try again." });
      window.scrollTo({ top: 0 });
      setOpeningCard(false);
    }
  };

  const loadData = async () => {
    try {
      const res = await fetch("/api/account/snapshot");
      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        throw new Error("Failed to load membership.");
      }
      const data = await res.json();
      setSnapshot(data.snapshot);

      const billing = await fetch("/api/billing/membership");
      if (!billing.ok) throw new Error("Failed to load payments.");
      const { membership, payments: records } = await billing.json();
      setCanUpdateCard(Boolean(membership?.canUpdateCard));
      setPayments(records);
    } catch {
      setMsg({ text: "We couldn’t load all your membership details. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [router]);

  const handleConfirmCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    setMsg(null);

    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: window.location.origin,
        },
      });

      if (!res.ok) {
        const data = await res.json();
        setCancelError(cancelErrors[data.error] ?? cancelUnknown);
        return;
      }

      cancelDialog.current?.close();
      setMsg({
        text: "Your renewal is cancelled. You won’t be charged again.",
        good: true,
      });
      await loadData();
      window.scrollTo({ top: 0 });
    } catch {
      setCancelError(cancelUnknown);
    } finally {
      setCancelling(false);
    }
  };

  const membership = snapshot?.membership;
  const paidUntil = membership?.paidThrough ? new Date(membership.paidThrough) : null;
  const isPaid = Boolean(
    paidUntil && paidUntil > new Date() && ["ACTIVE_RENEWING", "NON_RENEWING"].includes(membership?.status ?? ""),
  );
  const isCancelled = Boolean(membership?.cancelAtPeriodEnd);
  const endDate = paidUntil ? longDate.format(paidUntil) : "the end of your paid period";
  const canCancel = (isPaid || canUpdateCard) && !isCancelled;
  const isFull = snapshot?.status === "expired" && !snapshot.capacity.isAvailable;
  const canPay = snapshot?.status === "payment" || (snapshot?.status === "expired" && !isFull);

  return (
    <AccessShell title="Membership and billing" description="" signedIn>
      {msg && (
        <div className={`access-alert ${msg.good ? "good" : "err"}`} role="alert">{msg.text}</div>
      )}

      {!snapshot ? (
        loading ? <p className="access-desc" role="status">Loading your membership…</p> : (
          <button type="button" className="access-btn-main" onClick={() => window.location.reload()}>Try again</button>
        )
      ) : (
        <>
          <section id="membership-renewal" aria-label="Your membership">
            {canPay ? <PayMembership rejoin={snapshot.status === "expired"} /> : (
              <div className="access-note">
                <p><strong className="access-figure">{MONTHLY_PRICE}</strong> a month</p>
                <p>
                  <strong>
                    {isPaid
                      ? isCancelled ? "Renewal cancelled" : "Active"
                      : membership?.status === "PAYMENT_ACTION_REQUIRED" ? "Payment needs attention" : "Not active"}
                  </strong>
                </p>
                {paidUntil && (
                  <p>{isPaid ? (isCancelled ? "Coaching ends on" : "Renews on") : "Paid period ended on"} {endDate}</p>
                )}
              </div>
            )}

            {isFull && (
              <>
                <p className="access-desc">Coaching is full right now, so you can’t rejoin yet.</p>
                <Link href="/waitlist" className="access-btn-main">Join the waitlist</Link>
              </>
            )}

            {(canUpdateCard || canCancel) && (
              <div className="access-stack">
                {canUpdateCard && (
                  <button type="button" className="access-btn-secondary" onClick={handleUpdateCard} disabled={openingCard}>
                    {openingCard ? "Opening Paystack…" : "Update card"}
                  </button>
                )}
                {canCancel && (
                  <button
                    type="button"
                    className="access-btn-secondary"
                    onClick={() => {
                      setCancelError(null);
                      cancelDialog.current?.showModal();
                    }}
                  >
                    Cancel renewal
                  </button>
                )}
              </div>
            )}

            {isPaid && (
              <p className="access-fine-print access-after">
                {isCancelled
                  ? `You won’t be charged again. You keep your coaching until ${endDate}.`
                  : `If you cancel, you keep your coaching until ${endDate}. You can’t pause a membership.`}{" "}
                Paystack handles your card details, and ASCEND doesn’t collect them.
              </p>
            )}
          </section>

          <section className="access-section">
            <h2>Payments</h2>
            {payments === null ? (
              <p className="access-fine-print">
                {loading ? "Loading your payments…" : "We couldn’t load your payments. Refresh the page to try again."}
              </p>
            ) : payments.length === 0 ? (
              <p className="access-fine-print">No payments yet.</p>
            ) : (
              <ul className="access-payments">
                {payments.map((payment) => (
                  <li key={payment.reference}>
                    <div>
                      <span>{payment.paidAt ? longDate.format(new Date(payment.paidAt)) : "Date not recorded"}</span>
                      <strong>{formatNaira(payment.amountKobo)} {payment.status === "REFUNDED" ? "refunded" : "paid"}</strong>
                    </div>
                    <small>Reference {payment.reference}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <div className="access-mini-foot"><Link href="/account">Back to your account</Link></div>

      <dialog
        ref={cancelDialog}
        className="access-modal-panel"
        aria-labelledby="cancel-title"
        onCancel={(event) => cancelling && event.preventDefault()}
      >
        <h2 id="cancel-title">Cancel your renewal?</h2>
        <p>You won’t be charged again. You keep your coaching until {endDate}.</p>

        {cancelError && <div className="access-alert err" role="alert">{cancelError}</div>}

        <label className="access-cancel-check">
          <input type="checkbox" checked={cancelAck} onChange={(e) => setCancelAck(e.target.checked)} />
          <span>I understand that I won’t get an automatic refund for unused days.</span>
        </label>

        <div className="access-stack">
          <button type="button" className="access-btn-secondary" onClick={() => cancelDialog.current?.close()} disabled={cancelling}>
            Keep membership
          </button>
          <button type="button" className="access-btn-main" onClick={handleConfirmCancel} disabled={cancelling || !cancelAck}>
            {cancelling ? "Checking with Paystack…" : "Cancel renewal"}
          </button>
        </div>
      </dialog>
    </AccessShell>
  );
}
