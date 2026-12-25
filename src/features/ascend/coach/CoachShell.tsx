"use client";

import { useState } from "react";
import ThemeToggle from "@/features/ascend/shared/ThemeToggle";
import Wordmark from "@/features/ascend/shared/Wordmark";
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
    <div className={styles.wrapper}>
      <header className={styles.topbar}>
        <Wordmark href="/coach" label="ASCEND clients" tagline="COACH" />
        <div className={styles.tools}>
          <ThemeToggle />
          <button type="button" className={styles.secondary} onClick={signOut} disabled={state === "busy"}>
            {state === "busy" ? "Signing out…" : state === "failed" ? "Sign-out failed. Try again" : "Sign out"}
          </button>
        </div>
      </header>
      <main className={styles.page}>{children}</main>
    </div>
  );
}
