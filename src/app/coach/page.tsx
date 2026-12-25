import Link from "next/link";
import CoachShell from "@/features/ascend/coach/CoachShell";
import { formatDate } from "@/features/ascend/coach/format";
import styles from "@/features/ascend/coach/Coach.module.css";
import { coachPage, listClients } from "@/server/coach";

export const metadata = { title: "ASCEND · Clients" };
export const dynamic = "force-dynamic";

const groups = [
  { key: "decision", title: "Needs your decision", empty: "No holds are waiting for you." },
  { key: "submitted", title: "Submitted assessments", empty: "No submitted assessments without a hold." },
  { key: "waiting", title: "Waiting on the client", empty: "Nobody here." },
] as const;

export default async function CoachClientsPage() {
  await coachPage();
  const clients = await listClients();

  return (
    <CoachShell>
      <h1>Clients</h1>
      {groups.map(({ key, title, empty }) => {
        const members = clients.filter(client => client.group === key);
        return (
          <section key={key} className={styles.group}>
            <h2>{title} <span>{members.length}</span></h2>
            {members.length === 0 ? <p className={styles.muted}>{empty}</p> : (
              <ul className={styles.clients}>
                {members.map(client => (
                  <li key={client.id}>
                    <Link href={`/coach/clients/${client.id}`}>
                      <span className={styles.who}>
                        <strong>{client.name}</strong>
                        <small>{client.goal ?? client.email}</small>
                      </span>
                      <span className={styles.state}>
                        {client.holds.map(hold => (
                          <span key={`${hold.source}-${hold.hold}`} className={styles.tag} data-kind={hold.kind}>{hold.label}</span>
                        ))}
                        <small>
                          {client.submittedAt
                            ? `Submitted ${formatDate(client.submittedAt)}${client.dueAt ? ` · plan due ${formatDate(client.dueAt)}` : ""}`
                            : client.started ? "Assessment started" : "Assessment not started"}
                        </small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </CoachShell>
  );
}
