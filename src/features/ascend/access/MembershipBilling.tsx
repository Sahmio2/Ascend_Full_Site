"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccessShell from "./AccessShell";
import { formatNaira, MONTHLY_PRICE } from "@/features/ascend/price";
import type { AccountSnapshot } from "@/server/auth";

interface PaymentRecord {
  reference: string;
  amountKobo: number;
  status: "SUCCESS" | "REFUNDED";
  paidAt: string | null;
}

const paymentDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "long", timeZone: "Africa/Lagos" });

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
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelAck, setCancelAck] = useState(false);
  const [paying, setPaying] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [openingCard, setOpeningCard] = useState(false);
  const [canUpdateCard, setCanUpdateCard] = useState(false);
  const [payments, setPayments] = useState<PaymentRecord[] | null>(null);
  const [msg, setMsg] = useState<{ text: string; good?: boolean } | null>(null);

  const handleCheckout = async () => {
    setPaying(true);
    setMsg(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: window.location.origin,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Failed to initialize checkout.");
      }
      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      }
    } catch (err: any) {
      setMsg({ text: err.message || "Failed to initialize payment." });
      setPaying(false);
    }
  };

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
      setMsg({ text: "Failed to load membership details." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [router]);

  const handleConfirmCancel = async () => {
    if (!cancelAck) {
      alert("Please confirm you understand the cancellation terms.");
      return;
    }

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

      setShowCancelModal(false);
      setMsg({
        text: "Subscription renewal cancelled. Paid access remains active until the end of your billing cycle.",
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

  const isPaidPeriod =
    snapshot &&
    (snapshot.status === "active" ||
      snapshot.status === "cancelled" ||
      snapshot.status === "assessment" ||
      snapshot.status === "review" ||
      snapshot.status === "safety");

  const isCancelled = snapshot?.membership.cancelAtPeriodEnd || snapshot?.status === "cancelled";
  const canStartCheckout = snapshot?.status === "payment" ||
    (snapshot?.status === "expired" && snapshot.capacity.isAvailable);

  const formattedDate = snapshot?.membership.paidThrough
    ? new Date(snapshot.membership.paidThrough).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <AccessShell title="Membership" description="" hideSideArt>
      <main className="access-account-layout">
        <div className="access-crumb">ACCOUNT / MEMBERSHIP</div>
        <div className="access-account-head">
          <div>
            <h1>Membership & billing</h1>
            <p>Your coaching subscription, payment status and cancellation preferences.</p>
          </div>
          <Link href="/account" className="access-btn-secondary">
            ← Account overview
          </Link>
        </div>

        <nav className="access-nav-account" aria-label="Account navigation">
          <Link href="/account">Overview</Link>
          <Link className="active" href="/account/membership">
            Membership & billing
          </Link>
          <Link href="/waitlist">Waitlist</Link>
        </nav>

        {msg && (
          <div className={`access-alert ${msg.good ? "good" : "err"}`} role="alert">
            {msg.text}
          </div>
        )}

        <div className="access-account-grid">
          <section>
            <div className="access-account-intro">
              <div className="access-art-kicker" style={{ color: "var(--access-gold-text)" }}>
                ASCEND COACHING
              </div>
              <h2>
                {MONTHLY_PRICE}{" "}
                <span style={{ fontWeight: 400, color: "var(--access-muted)", fontSize: "16px" }}>
                  / billing month
                </span>
              </h2>
              <p>
                The current founding price is provisional. ASCEND absorbs payment-processing fees.
              </p>
              <span className={`access-tag ${isPaidPeriod ? "green" : ""}`}>
                {isPaidPeriod
                  ? isCancelled
                    ? "Non-renewing"
                    : "Active subscription"
                  : "No active subscription"}
              </span>
            </div>

            <div className="access-action-card">
              <div className="access-art-kicker" style={{ color: "var(--access-gold-text)" }}>
                SUBSCRIPTION MANAGEMENT
              </div>
              <h3 id="membership-renewal">{isCancelled ? "Your cancellation is recorded" : "Control your renewal"}</h3>
              <p>
                {isCancelled
                  ? "Future billing is disabled. Your paid-period access is retained until your cycle end date."
                  : "You may cancel before your renewal date. Cancellation stops future billing and preserves already-paid access. There is no subscription pause."}
              </p>

              <div className="access-button-row">
                {snapshot?.status === "expired" && !snapshot.capacity.isAvailable && (
                  <Link href="/waitlist" className="access-btn-secondary">Join the waitlist</Link>
                )}
                {canStartCheckout && (
                  <button
                    type="button"
                    className="access-btn-main"
                    onClick={handleCheckout}
                    disabled={paying}
                  >
                    {paying ? "Redirecting to checkout…" : snapshot.status === "expired" ? "Rejoin membership" : "Pay membership"}
                  </button>
                )}
                {(isPaidPeriod || canUpdateCard) && !isCancelled && (
                  <button
                    type="button"
                    className="access-btn-secondary"
                    onClick={() => {
                      setCancelError(null);
                      setShowCancelModal(true);
                    }}
                  >
                    Cancel future renewal
                  </button>
                )}
                {canUpdateCard && (
                  <button
                    type="button"
                    className="access-btn-secondary"
                    onClick={handleUpdateCard}
                    disabled={openingCard}
                  >
                    {openingCard ? "Opening Paystack…" : "Update card"}
                  </button>
                )}
              </div>

              <p className="access-fine-print" style={{ marginTop: "16px" }}>
                No raw bank-card details are collected by ASCEND. Transactions are handled through
                an approved payment provider.
              </p>
            </div>
          </section>

          <aside>
            <div className="access-action-card">
              <div className="access-art-kicker" style={{ color: "var(--access-gold-text)" }}>
                BILLING RECORD
              </div>
              <h3>Account summary</h3>
              <div className="access-muted-row">
                <span>Amount</span>
                <strong>{MONTHLY_PRICE}</strong>
              </div>
              <div className="access-muted-row">
                <span>Billing cadence</span>
                <strong>Monthly</strong>
              </div>
              <div className="access-muted-row">
                <span>Status</span>
                <strong>
                  {isPaidPeriod
                    ? isCancelled
                      ? "Non-renewing"
                      : "Paid · Active"
                    : "Not active"}
                </strong>
              </div>
              <div className="access-muted-row">
                <span>Paid through</span>
                <strong>{formattedDate || "Not scheduled"}</strong>
              </div>
            </div>

            <div className="access-action-card">
              <div className="access-art-kicker" style={{ color: "var(--access-gold-text)" }}>
                PAYMENTS
              </div>
              <h3>Payment history</h3>
              {payments === null ? (
                <p>{loading ? "Loading your payments…" : "We couldn’t load your payments. Refresh the page to try again."}</p>
              ) : payments.length === 0 ? (
                <p>No payments yet. Each payment will be listed here with its date and reference.</p>
              ) : (
                <ul className="access-payments">
                  {payments.map((payment) => (
                    <li key={payment.reference}>
                      <div>
                        <span>{payment.paidAt ? paymentDate.format(new Date(payment.paidAt)) : "Date not recorded"}</span>
                        <strong>{formatNaira(payment.amountKobo)}</strong>
                      </div>
                      <small>
                        {payment.status === "REFUNDED" ? "Refunded" : "Paid"} · Reference {payment.reference}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>

        {showCancelModal && (
          <div
            className="access-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm cancellation"
          >
            <div className="access-modal-panel">
              <div className="access-crumb">CONFIRM CANCELLATION</div>
              <h2>Stop your next renewal?</h2>
              <p className="access-fine-print" style={{ margin: "14px 0" }}>
                Cancellation takes effect at the end of your currently paid period ({formattedDate || "cycle end"}).
                You keep full coaching access until then.
              </p>

              {cancelError && (
                <div className="access-alert err" role="alert">{cancelError}</div>
              )}

              <label className="access-cancel-check">
                <input
                  type="checkbox"
                  checked={cancelAck}
                  onChange={(e) => setCancelAck(e.target.checked)}
                />
                <span>
                  I understand future renewal will stop and no automatic partial-period refund is
                  created.
                </span>
              </label>

              <div className="access-button-row" style={{ marginTop: "20px" }}>
                <button
                  type="button"
                  className="access-btn-secondary"
                  onClick={() => setShowCancelModal(false)}
                  disabled={cancelling}
                >
                  Keep membership
                </button>
                <button
                  type="button"
                  className="access-btn-main"
                  onClick={handleConfirmCancel}
                  disabled={cancelling || !cancelAck}
                >
                  {cancelling ? "Checking with Paystack…" : "Confirm cancellation"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </AccessShell>
  );
}
