"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./Coach.module.css";

export interface ClientRow {
  id: string;
  name: string;
  email: string;
  goal: string;
  status: string;
  tone: "danger" | "warning" | "success" | "muted";
  submitted: string;
  due: string;
}

export default function ClientTable({ clients }: { clients: ClientRow[] }) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const found = clients.filter(client => `${client.name} ${client.email} ${client.goal} ${client.status}`.toLowerCase().includes(words));

  return (
    <section className={styles.panel}>
      <div className={styles.tableHead}>
        <h2>All clients</h2>
        <input type="search" className={styles.input} aria-label="Find a client" placeholder="Find a client" value={query} onChange={event => setQuery(event.target.value)} />
      </div>
      {found.length === 0 ? <p className={styles.muted}>{clients.length ? "No client matches that. Try another name." : "Nobody has registered yet."}</p> : (
        <table className={styles.table}>
          <thead><tr><th scope="col">Client</th><th scope="col">Goal</th><th scope="col">Where they are</th><th scope="col">Submitted</th><th scope="col">Plan due</th></tr></thead>
          <tbody>
            {found.map(client => (
              <tr key={client.id}>
                <th scope="row"><Link href={`/coach/clients/${client.id}`}>{client.name}</Link></th>
                <td data-label="Goal">{client.goal}</td>
                <td data-label="Where they are"><b data-tone={client.tone}>{client.status}</b></td>
                <td data-label="Submitted">{client.submitted}</td>
                <td data-label="Plan due">{client.due}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
