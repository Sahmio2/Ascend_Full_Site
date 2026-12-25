"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./Coach.module.css";

export default function CoachShell({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function signOut() {
    setState("busy");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign-out failed");
      window.location.assign("/coach/login");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className={styles.wrapper} data-theme="dark">
      <header className={styles.topbar}>
        <Link href="/coach" className={styles.brand} aria-label="ASCEND clients">
          <strong>ASCEND</strong>
          <span>COACH</span>
        </Link>
        <button type="button" className={styles.secondary} onClick={signOut} disabled={state === "busy"}>
          {state === "busy" ? "Signing out…" : state === "failed" ? "Sign-out failed. Try again" : "Sign out"}
        </button>
      </header>
      <main className={styles.page}>{children}</main>
    </div>
  );
}
