"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccessShell from "./AccessShell";
import PayMembership from "./PayMembership";
import type { AccountSnapshot, AccountStatusKey } from "@/server/auth";

const billing = "/account/membership";
const links: Partial<Record<AccountStatusKey, { label: string; href: string }>> = {
  active: { label: "Manage membership", href: billing },
  review: { label: "View your answers", href: "/assessment" },
  cancelled: { label: "View membership", href: billing },
  expired: { label: "See how to rejoin", href: billing },
  waitlist: { label: "Join the waitlist", href: "/waitlist" },
  unregistered: { label: "Register for coaching", href: "/register" },
  under_16: { label: "Back to the home page", href: "/" },
};
const nextSteps: Partial<Record<AccountStatusKey, string>> = {
  safety: "Look out for a message from Sahmi on the WhatsApp number or email you signed up with. If Sahmi asks a question, reply there.",
  guardian: "Ask your parent or legal guardian to help with this. Please don’t pay until ASCEND confirms their consent.",
  screening: "You need somewhere suitable to train, and to be ready to start, before coaching can begin.",
};

const longDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Africa/Lagos" });
const dueDate = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" });
const calendarDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" });

function PlanDue({ date }: { date: string }) {
  const due = new Date(date);
  const late = calendarDay.format(new Date()) > calendarDay.format(due);
  return (
    <div className="access-note">
      <p>{late ? "Your plan was due by" : "Your plan is due by"}</p>
      <p><time className="access-figure" dateTime={date}>{dueDate.format(due)}</time></p>
      {late && <p>It is late. Sahmi hasn’t finished it yet.</p>}
    </div>
  );
}

export default function AccountOverview() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);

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
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadSnapshot();
    return () => controller.abort();
  }, [loadAttempt, router]);

  if (!snapshot) {
    return (
      <AccessShell
        title={loading ? "Your account" : "We couldn’t load your account"}
        description={loading ? "" : "Check your connection and try again."}
        signedIn
      >
        {loading ? <p className="access-desc" role="status">Loading your account…</p> : (
          <button
            type="button"
            className="access-btn-main"
            onClick={() => {
              setLoading(true);
              setLoadAttempt((attempt) => attempt + 1);
            }}
          >
            Try again
          </button>
        )}
      </AccessShell>
    );
  }

  const { status, membership } = snapshot;
  const link = status === "assessment"
    ? { label: snapshot.assessmentStarted ? "Continue your assessment" : "Start your assessment", href: "/assessment" }
    : links[status];

  return (
    <AccessShell
      title={snapshot.statusTitle}
      description={`Hi ${snapshot.firstName}. ${snapshot.statusDescription}`}
      signedIn
    >
      {snapshot.planDueAt && <PlanDue date={snapshot.planDueAt} />}
      {nextSteps[status] && (
        <div className="access-note">
          <p><strong>What happens next</strong></p>
          <p>{nextSteps[status]}</p>
        </div>
      )}

      {status === "payment" && <PayMembership />}
      {link && (
        <Link className={status === "review" ? "access-btn-secondary" : "access-btn-main"} href={link.href}>
          {link.label}
        </Link>
      )}
      {status === "assessment" && (
        <p className="access-fine-print access-after">Your answers are saved as you go.</p>
      )}

      <dl className="access-details">
        {membership.paidThrough && (
          <div>
            <dt>{status === "expired" ? "Paid period ended" : "Paid until"}</dt>
            <dd><time dateTime={membership.paidThrough}>{longDate.format(new Date(membership.paidThrough))}</time></dd>
          </div>
        )}
        <div>
          <dt>Email</dt>
          <dd>{snapshot.email}</dd>
        </div>
        {link?.href !== billing && (
          <div>
            <dt>Membership</dt>
            <dd><Link className="access-textlink" href={billing}>View billing</Link></dd>
          </div>
        )}
      </dl>
    </AccessShell>
  );
}
