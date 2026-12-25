"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./Coach.module.css";

export interface Job {
  id: string;
  name: string;
  held: boolean;
  due: string;
  title: string;
  /** Written large in the open panel. */
  headline: string;
  facts: [string, string][];
  action: string;
  href: string;
}

/** The work waiting for Sahmi, with the chosen piece opened beside the list. */
export default function Desk({ jobs }: { jobs: Job[] }) {
  const [chosen, setChosen] = useState(jobs[0]?.id);
  const open = jobs.find(job => job.id === chosen) ?? jobs[0];
  if (!open) return <section className={styles.panel}><p className={styles.muted}>Submitted assessments, holds, pain reports and messages will appear here.</p></section>;

  return (
    <section className={styles.desk} aria-label="Work that needs you">
      <ul>
        {jobs.map(job => (
          <li key={job.id}>
            <button type="button" className={styles.job} aria-pressed={job === open} onClick={() => setChosen(job.id)}>
              <span data-held={job.held || undefined}>{job.due}</span>
              <span><b>{job.name}</b><small>{job.title}</small></span>
            </button>
          </li>
        ))}
      </ul>
      <div className={`${styles.work} ${styles.ink}`} data-held={open.held || undefined} aria-live="polite">
        <p className={styles.headline}>{open.headline}</p>
        <h2>{open.name}: {open.title.toLowerCase()}</h2>
        <dl className={styles.told}>
          {open.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <Link className={styles.primary} href={open.href}>{open.action}</Link>
      </div>
    </section>
  );
}
