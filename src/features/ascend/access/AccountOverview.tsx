"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccessShell from "./AccessShell";
import type { AccountSnapshot, AccountStatusKey } from "@/server/auth";

const membershipPath = "/account/membership";
const journeyLabel = "Begin your Ascension journey";
type OverviewAction = { label: string; href: string } | { label: string; guidance: string };

const overviewActions: Record<AccountStatusKey, OverviewAction | null> = {
  payment: null,
  active: { label: "Manage coaching membership", href: membershipPath },
  assessment: { label: journeyLabel, href: "/assessment" },
  review: { label: "Review submitted assessment", href: "/assessment" },
  cancelled: { label: "View cancellation details", href: `${membershipPath}#membership-renewal` },
  expired: { label: "View rejoining options", href: membershipPath },
  safety: {
    label: "View safety next steps",
    guidance: "Check the contact details you used to register for a message from Sahmi. If Sahmi has requested more information, reply there before continuing.",
  },
  guardian: {
    label: "View guardian requirements",
    guidance: "Ask a parent or legal guardian to help with verification. Wait for ASCEND to confirm consent before making a payment.",
  },
  waitlist: { label: "Join the waitlist", href: "/waitlist" },
  screening: { label: "View registration requirements", guidance: "A suitable training setup and readiness to begin are required before you can continue with coaching." },
  unregistered: { label: "Register for coaching", href: "/register" },
  under_16: { label: "Return to ASCEND", href: "/" },
};

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "long",
  timeZone: "Africa/Lagos",
});

export default function AccountOverview() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSnapshot() {
      try {
        const response = await fetch("/api/account/snapshot", { signal: controller.signal });
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Account unavailable.");

        const data: { snapshot: AccountSnapshot } = await response.json();
        if (!controller.signal.aborted) {
          setSnapshot(data.snapshot);
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadSnapshot();
    return () => controller.abort();
  }, [loadAttempt, router]);

  function retryLoad() {
    setLoading(true);
    setLoadAttempt((attempt) => attempt + 1);
  }

  async function handleCheckout() {
    setPaying(true);
    setCheckoutError(null);
    try {
      const response = await fetch("/api/billing/checkout", { method: "POST" });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await response.json().catch(() => null);
      if (data?.error === "CAPACITY_FULL_FOUNDING_10" || data?.error === "CAPACITY_FULL_WEEKLY_3") {
        throw new Error("Coaching is currently at capacity. Check your account again before trying to pay.");
      }
      if (!response.ok || !data?.authorizationUrl) {
        throw new Error("Payment could not start. Please try again.");
      }
      window.location.assign(data.authorizationUrl);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Payment could not start. Please try again.");
      setPaying(false);
    }
  }

  const needsPayment = snapshot?.status === "payment";
  const action = snapshot ? overviewActions[snapshot.status] : null;
  const actionHref = action && "href" in action ? action.href : null;
  const paidThrough = snapshot?.membership.paidThrough;

  return (
    <AccessShell title="Account overview" description="" crumb="YOUR ASCEND MEMBERSHIP" hideSideArt signedIn>
      <main className="access-layout access-layout-centered">
        <div className="access-side-art access-circle-form account-overview-card">
          <div className="access-circle-form-header">
            <div className="access-crumb">YOUR ASCEND MEMBERSHIP</div>
            <h1 className="access-headline">Account overview</h1>
            {snapshot && (
              <p className="account-overview-welcome">
                Welcome back, {snapshot.firstName}.
              </p>
            )}
          </div>

          <div className="access-circle-form-body">
            {loading ? (
              <div className="access-panel">
                <p role="status">Loading your account…</p>
              </div>
            ) : !snapshot ? (
              <div className="access-panel">
                <h2 className="account-overview-status-title" style={{ margin: "0 0 10px", fontSize: "18px" }}>We couldn’t load your account</h2>
                <p className="access-desc">Try again to see your coaching and membership details.</p>
                <button type="button" className="access-btn-main" onClick={retryLoad}>
                  Try again
                </button>
              </div>
            ) : (
              <div className="account-overview-inner">
                <div className={`access-tag ${snapshot.badgeVariant || ""}`} style={{ marginBottom: "14px" }}>
                  {snapshot.badge}
                </div>

                <h2 className="account-overview-status-title">
                  {snapshot.statusTitle}
                </h2>

                <p className="account-overview-status-desc">
                  {snapshot.statusDescription}
                </p>

                {needsPayment ? (
                  <div className="account-overview-journey">
                    <button
                      type="button"
                      className="access-btn-main account-overview-pay-btn"
                      onClick={handleCheckout}
                      disabled={paying}
                    >
                      {paying ? "Connecting to Paystack…" : `Pay membership · ${snapshot.membership.priceFormatted}/month →`}
                    </button>
                  </div>
                ) : action && (
                  "href" in action ? (
                    <div className="account-overview-journey">
                      <Link className="access-btn-main account-overview-journey-enabled" href={action.href}>
                        {action.label} →
                      </Link>
                      {snapshot.status === "assessment" && (
                        <p className="account-overview-unlock-note">Your progress is saved as you go.</p>
                      )}
                    </div>
                  ) : (
                    <details className="account-overview-guidance">
                      <summary className="access-btn-main">{action.label}</summary>
                      <p>{action.guidance}</p>
                    </details>
                  )
                )}

                {checkoutError && (
                  <div className="access-alert err" role="alert" style={{ marginTop: "14px", marginBottom: "0" }}>
                    {checkoutError}
                  </div>
                )}

                <div className="account-overview-divider" />

                <div className="account-overview-billing-section">
                  <div className="account-overview-billing-heading">
                    <h3>Membership &amp; billing</h3>
                    {actionHref?.split("#")[0] !== membershipPath && (
                      <Link href={membershipPath} className="account-overview-billing-link">
                        View billing →
                      </Link>
                    )}
                  </div>

                  <dl className="account-overview-details-list">
                    {needsPayment ? (
                      <div className="account-overview-detail-row">
                        <dt>Monthly membership</dt>
                        <dd>{snapshot.membership.priceFormatted}</dd>
                      </div>
                    ) : (
                      paidThrough && (
                        <div className="account-overview-detail-row">
                          <dt>{snapshot.status === "expired" ? "Paid period ended" : "Paid through"}</dt>
                          <dd>
                            <time dateTime={paidThrough}>{dateFormat.format(new Date(paidThrough))}</time>
                          </dd>
                        </div>
                      )
                    )}
                    <div className="account-overview-detail-row">
                      <dt>Account email</dt>
                      <dd className="account-overview-email">{snapshot.email}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </AccessShell>
  );
}
