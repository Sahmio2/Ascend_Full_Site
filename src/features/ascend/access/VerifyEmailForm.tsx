"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AccessShell from "./AccessShell";
import { errorText, requestError } from "./requestError";

/** Someone signing up goes back to the email question, with their other answers still saved. */
const changeEmail = { signup: "/register", recovery: "/auth/recover", client: "/login" };

export default function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [context, setContext] = useState<"client" | "recovery" | "signup">("client");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [devOtp, setDevOtp] = useState<string | null>(null);

  useEffect(() => {
    const qEmail = searchParams?.get("email");
    const qContext = searchParams?.get("context") as "client" | "recovery" | "signup" | null;

    if (qContext && qContext in changeEmail) setContext(qContext);

    if (qEmail) {
      setEmail(qEmail);
    } else {
      const stored = sessionStorage.getItem("ascend_login_email");
      if (stored) setEmail(stored);
    }

    const storedDevOtp = sessionStorage.getItem("ascend_dev_otp");
    if (storedDevOtp) {
      setDevOtp(storedDevOtp);
    }
  }, [searchParams]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError("We don’t know which email to check. Choose “Change it” above.");
      return;
    }
    if (code.trim().length !== 6) {
      setError("Enter all 6 digits of the code.");
      return;
    }

    setLoading(true);
    setError(null);

    const registrationToken = sessionStorage.getItem("ascend_registration_token");

    try {
      const res = await fetch("/api/auth/client/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: window.location.origin,
        },
        body: JSON.stringify({
          email,
          code: code.trim(),
          ...(registrationToken ? { registrationToken } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw requestError(data, "We couldn’t check that code. Please try again.");
      }

      sessionStorage.removeItem("ascend_registration_token");
      sessionStorage.removeItem("ascend_registration_draft");
      setSuccess("Code confirmed. Opening your account…");
      const destination = context === "signup" ? "/account" : data.nextPath || "/account";
      setTimeout(() => router.push(destination), 400);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !email) return;
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/auth/challenge/resend", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: window.location.origin,
        },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw requestError(data, "We couldn’t send a new code. Please try again.");
      }

      if (data.devCode) {
        sessionStorage.setItem("ascend_dev_otp", data.devCode);
        setDevOtp(data.devCode);
      }

      setSuccess("We’ve sent a new code.");
      setCooldown(60);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccessShell
      title="Check your inbox."
      description={
        <>
          We sent a 6-digit code to <strong>{email || "your email"}</strong>.{" "}
          <Link className="access-textlink" href={changeEmail[context]}>Wrong email? Change it</Link>
        </>
      }
    >
      <form className="access-panel" onSubmit={handleVerify}>
        {error && (
          <div className="access-alert err" role="alert">
            {error}
          </div>
        )}
        {success && (
          <div className="access-alert good" role="alert">
            {success}
          </div>
        )}

        <div className="access-field">
          <label htmlFor="otp-code">6-digit code</label>
          <input
            id="otp-code"
            name="code"
            type="text"
            className="access-input code"
            placeholder="••••••"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            maxLength={6}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            disabled={loading}
          />
        </div>

        {devOtp && (
          <div className="access-dev-code-banner">
            <span>Dev code: <strong>{devOtp}</strong></span>
            <button
              type="button"
              className="access-dev-code-fill"
              onClick={() => setCode(devOtp)}
            >
              Fill code
            </button>
          </div>
        )}

        <div className="access-stack">
          <button type="submit" className="access-btn-main" disabled={loading}>
            {loading ? "Please wait…" : "Confirm code"}
          </button>
          <button type="button" className="access-btn-secondary" onClick={handleResend} disabled={loading || cooldown > 0}>
            {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
          </button>
        </div>

        <p className="access-fine-print access-after">
          The code works for 10 minutes. Don’t share it with anyone.
        </p>
      </form>
    </AccessShell>
  );
}
