"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import AccessShell from "./AccessShell";
import { errorText, requestError } from "./requestError";

export default function WaitlistConsentForm({ signedIn }: { signedIn: boolean }) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // If user is logged in, fetch email from account snapshot
    async function fetchAccount() {
      try {
        const res = await fetch("/api/account/snapshot");
        if (res.ok) {
          const data = await res.json();
          if (data?.snapshot?.email) {
            setEmail(data.snapshot.email);
          }
        }
      } catch {}
    }
    fetchAccount();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setError("Tick the box so we can contact you about a place.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: window.location.origin,
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          consentGiven: true,
          channel: "email_whatsapp",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw requestError(data, "We couldn’t add you to the waitlist. Please try again.");
      }

      setSuccess(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccessShell
      title="Join the waitlist."
      description="We’ll contact you when a coaching place opens. Joining is free, but it doesn’t guarantee a place."
      signedIn={signedIn}
    >
      <form className="access-panel" onSubmit={handleSubmit}>
        {error && (
          <div className="access-alert err" role="alert">
            {error}
          </div>
        )}
        {success && (
          <div className="access-alert good" role="alert">
            You’re on the waitlist. We’ll contact you when a place opens.
          </div>
        )}

        <div className="access-field">
          <label htmlFor="waitlist-email">Email address</label>
          <input
            id="waitlist-email"
            name="email"
            type="email"
            className="access-input"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            disabled={loading || success}
          />
        </div>

        <label className="access-cancel-check">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            disabled={loading || success}
          />
          <span>
            ASCEND can contact me by email or WhatsApp about coaching places. I can opt out. This isn’t
            consent to marketing.
          </span>
        </label>

        <button
          type="submit"
          className="access-btn-main"
          disabled={loading || success}
        >
          {loading ? "Joining…" : success ? "You’re on the waitlist" : "Join the waitlist"}
        </button>

        <p className="access-fine-print access-after">
          Before you can pay, we check again that a place is free, coaching is safe for you and any guardian has agreed.
        </p>

        {signedIn && (
          <div className="access-mini-foot">
            <Link href="/account">Back to your account</Link>
          </div>
        )}
      </form>
    </AccessShell>
  );
}
