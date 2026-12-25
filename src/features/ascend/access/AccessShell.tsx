"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import ThemeToggle from "@/features/ascend/shared/ThemeToggle";
import Wordmark from "@/features/ascend/shared/Wordmark";
import "@/styles/ascend-access.css";

interface AccessShellProps {
  children: React.ReactNode;
  title: string;
  description: string;
  crumb?: string;
  hideSideArt?: boolean;
  hideSteps?: boolean;
  /** Shows "Sign out" in the header instead of "Client login". */
  signedIn?: boolean;
}

function SignOut() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function signOut() {
    setState("busy");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok && response.status !== 401) throw new Error("Sign-out failed.");
      router.replace("/login");
    } catch {
      setState("failed");
    }
  }

  return (
    <button type="button" className="access-navlink" onClick={signOut} disabled={state === "busy"}>
      <span aria-live="polite">
        {state === "busy" ? "Signing out…" : state === "failed" ? "Sign-out failed. Try again" : "Sign out"}
      </span>
    </button>
  );
}

export default function AccessShell({
  children,
  title,
  description,
  crumb,
  hideSideArt = false,
  hideSteps = false,
  signedIn = false,
}: AccessShellProps) {
  const onLogin = usePathname() === "/login";

  return (
    <div className={signedIn ? "ascend-access-scope account-overview-shell" : "ascend-access-scope"}>
      <header className="ascend-access-nav">
        <Wordmark />
        <nav className="access-nav-actions" aria-label="Account">
          {signedIn ? <SignOut /> : !onLogin && <Link className="access-navlink" href="/login">Client login</Link>}
          <ThemeToggle />
        </nav>
      </header>

      {hideSideArt ? (
        children
      ) : (
        <main className="access-layout access-layout-centered">
          <div className="access-side-art access-circle-form">
            <div className="access-circle-form-header">
              {crumb && <div className="access-crumb">{crumb}</div>}
              <h1 className="access-headline" id="access-title" tabIndex={-1}>{title}</h1>
              <p className="access-desc">{description}</p>
            </div>

            <div className="access-circle-form-body">
              {children}
            </div>

            {!hideSteps && (
              <div className="access-art-bottom">
                <strong>How ASCEND works</strong>
                <div className="access-art-steps">
                  <div className="access-art-step">
                    <b>01</b>
                    <span>Register</span>
                  </div>
                  <div className="access-art-step">
                    <b>02</b>
                    <span>Get your plan</span>
                  </div>
                  <div className="access-art-step">
                    <b>03</b>
                    <span>Progress</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      )}

      <footer className="access-footer">
        <span>© ASCEND by Sahmi El</span>
        <div className="access-linkrow">
          {!signedIn && !onLogin && <Link href="/login">Login</Link>}
          <Link href="/auth/recover">Help accessing account</Link>
          <Link href="/privacy">Privacy notice</Link>
        </div>
      </footer>
    </div>
  );
}
