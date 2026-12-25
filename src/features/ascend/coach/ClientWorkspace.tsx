"use client";

import { useState } from "react";
import type { ToldFact } from "@/server/coach";
import type { ClientPlans } from "@/server/plans";
import PlanEditor from "./PlanEditor";
import styles from "./Coach.module.css";

export const TABS = ["assessment", "training", "meals"] as const;
export type Tab = (typeof TABS)[number];
const LABELS: Record<Tab, string> = { assessment: "Assessment", training: "Training", meals: "Meals" };

interface Props {
  client: { id: string; name: string; approved: boolean };
  initialTab: Tab;
  /** Why no plan can be written yet, or null when one can. */
  locked: { title: string; text: string } | null;
  plans: ClientPlans;
  told: { training: ToldFact[]; meals: ToldFact[] };
  heading: React.ReactNode;
  children: React.ReactNode;
}

export default function ClientWorkspace({ client, initialTab, locked, plans, told, heading, children }: Props) {
  const [tab, setTab] = useState(initialTab);
  const [part, setPart] = useState<"training" | "meals">(initialTab === "meals" ? "meals" : "training");

  function show(next: Tab) {
    setTab(next);
    if (next !== "assessment") setPart(next);
    window.history.replaceState(null, "", next === "assessment" ? window.location.pathname : `?tab=${next}`);
  }

  return (
    <>
      <div className={styles.clientHead}>
        {heading}
        <nav className={styles.tabs} aria-label={`${client.name}’s pages`}>
          {TABS.map(name => (
            <button key={name} type="button" aria-current={tab === name ? "page" : undefined} onClick={() => show(name)}>{LABELS[name]}</button>
          ))}
        </nav>
      </div>
      <div hidden={tab !== "assessment"} className={styles.assessment}>{children}</div>
      {/* The editor stays in place behind the assessment, so Undo and unsaved typing are kept. */}
      <div hidden={tab === "assessment"}>
        {locked ? (
          <section className={styles.panel}>
            <h2>{locked.title}</h2>
            <p>{locked.text}</p>
            <button type="button" className={styles.secondary} onClick={() => show("assessment")}>Open the assessment</button>
          </section>
        ) : <PlanEditor client={client} part={part} initial={plans} told={told} />}
      </div>
    </>
  );
}
