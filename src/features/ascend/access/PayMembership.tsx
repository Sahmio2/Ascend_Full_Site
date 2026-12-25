"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MONTHLY_PRICE } from "@/features/ascend/price";
import { errorText, requestError } from "./requestError";

export default function PayMembership({ rejoin = false }: { rejoin?: boolean }) {
  const router = useRouter();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setPaying(true);
    setError(null);
    try {
      const response = await fetch("/api/billing/checkout", { method: "POST" });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await response.json();
      if (!response.ok || !data.authorizationUrl) {
        throw requestError(data, "Payment could not start. Please try again.");
      }
      window.location.assign(data.authorizationUrl);
    } catch (err) {
      setError(errorText(err));
      setPaying(false);
    }
  }

  return (
    <>
      <div className="access-note">
        <p><strong className="access-figure">{MONTHLY_PRICE}</strong> a month</p>
        <p><strong>Your card is charged today, then every month until you cancel.</strong></p>
      </div>
      {error && <div className="access-alert err" role="alert">{error}</div>}
      <button type="button" className="access-btn-main" onClick={pay} disabled={paying}>
        {paying ? "Opening Paystack…" : `${rejoin ? "Rejoin for" : "Pay"} ${MONTHLY_PRICE}`}
      </button>
      <p className="access-fine-print access-after">
        Cancel renewal in your account at any time. You keep the time you have paid for. Paystack handles your payment.
      </p>
    </>
  );
}
