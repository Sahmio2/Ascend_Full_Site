"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccessShell from "./AccessShell";

const messages = {
  pending: "Paystack is still processing your payment. Check it again before you try to pay a second time.",
  unsuccessful: "Your payment wasn’t completed. You can try again from your account.",
  invalid: "We couldn’t match this payment to your account. Check your membership before you pay again.",
  retry: "We couldn’t check your payment. Please try again.",
  signedOut: "Sign in again to see your membership status.",
  missing: "There’s no payment to check. Your account shows your membership status.",
} as const;

export default function PaymentReturn({ reference }: { reference?: string }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<keyof typeof messages | "checking">(reference ? "checking" : "missing");

  useEffect(() => {
    if (!reference) return;
    const controller = new AbortController();
    const paymentReference = reference;

    async function checkPayment() {
      try {
        const response = await fetch(`/api/billing/verify?reference=${encodeURIComponent(paymentReference)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (response.ok && result.status === "ACTIVE") {
          router.replace("/account");
        } else if (response.status === 202) {
          setState("pending");
        } else if (response.status === 402) {
          setState("unsuccessful");
        } else if (response.status === 401) {
          setState("signedOut");
        } else if ([400, 404, 409].includes(response.status)) {
          setState("invalid");
        } else {
          setState("retry");
        }
      } catch {
        if (!controller.signal.aborted) setState("retry");
      }
    }

    void checkPayment();
    return () => controller.abort();
  }, [attempt, reference, router]);

  const canRetry = state === "pending" || state === "retry";

  return (
    <AccessShell title="Your payment" description="" signedIn>
      <p className="access-desc" role="status">
        {state === "checking" ? "Checking your payment…" : messages[state]}
      </p>
      {state !== "checking" && (
        <div className="access-stack">
          {canRetry && (
            <button
              type="button"
              className="access-btn-main"
              onClick={() => {
                setState("checking");
                setAttempt(value => value + 1);
              }}
            >
              Check payment again
            </button>
          )}
          <Link href={state === "signedOut" ? "/login" : "/account"} className={canRetry ? "access-btn-secondary" : "access-btn-main"}>
            {state === "signedOut" ? "Sign in" : "Back to your account"}
          </Link>
        </div>
      )}
    </AccessShell>
  );
}
