import CoachShell from "@/features/ascend/coach/CoachShell";
import ClientTable, { type ClientRow } from "@/features/ascend/coach/ClientTable";
import Desk, { type Job } from "@/features/ascend/coach/Desk";
import { formatDay, formatToday } from "@/features/ascend/coach/format";
import { flagLabel } from "@/features/ascend/public-apply/assessment/assessmentData";
import styles from "@/features/ascend/coach/Coach.module.css";
import { coachPage, listClients } from "@/server/coach";

export const metadata = { title: "ASCEND · Coach" };
export const dynamic = "force-dynamic";

type Client = Awaited<ReturnType<typeof listClients>>[number];

const NUMBERS = ["Nothing needs", "One thing needs", "Two things need", "Three things need", "Four things need", "Five things need", "Six things need", "Seven things need", "Eight things need", "Nine things need"];

function toJob(client: Client): Job {
  const { registration } = client;
  const held = client.group === "decision";
  const again = client.published;
  const facts: [string, string | null | undefined][] = [
    ...(held ? [["Why", client.holds.flatMap(hold => hold.reasons).map(flagLabel).join(". ")] as [string, string]] : []),
    ["Goal", client.goal],
    ["Experience", registration?.experience],
    ["Trains at", registration && `${registration.location}, ${registration.days}`],
  ];
  return {
    id: client.id,
    name: client.name,
    held,
    due: held ? client.holds.find(hold => hold.canResolve)!.label : client.dueAt && !again ? `Due ${formatDay(client.dueAt)}` : "Plan paused",
    title: held ? "Decide on the hold" : again ? "Check and publish the plan again" : client.draftStarted ? "Finish the first plan" : "Write the first plan",
    headline: held ? "On hold" : client.dueAt && !again ? formatDay(client.dueAt) : "Paused",
    facts: facts.filter((fact): fact is [string, string] => Boolean(fact[1])),
    action: held ? "Review the hold" : client.draftStarted ? "Finish the plan" : "Open the plan",
    href: `/coach/clients/${client.id}${held ? "" : "?tab=training"}`,
  };
}

/** Pain reports and messages, for any client, beside whatever their plan needs. */
function toAnswer(client: Client): Job[] {
  const { pain, messages } = client;
  if (!pain.length && !messages.length) return [];
  const hurt = pain.length > 0;
  const kind = hurt ? "Pain report" : "Message";
  return [{
    id: `${client.id}-answer`,
    name: client.name,
    held: hurt,
    due: kind,
    title: hurt ? "Review the pain report" : "Answer the message",
    headline: kind,
    facts: [
      ...pain.map(({ exerciseName, body }): [string, string] => [exerciseName, body || "No details given"]),
      ...messages.map((body): [string, string] => ["Message", body]),
    ],
    action: "Open activity",
    href: `/coach/clients/${client.id}?tab=activity`,
  }];
}

function toRow(client: Client): ClientRow {
  const [hold] = client.holds;
  const [status, tone]: [string, ClientRow["tone"]] = hold
    ? [hold.label, hold.kind === "safety" || hold.kind === "age" ? "danger" : "warning"]
    : client.group === "active" ? [client.draftStarted ? "Plan published, new draft started" : "Plan published", "success"]
    : client.group === "submitted" ? [client.published ? "Plan paused" : client.draftStarted ? "Plan in draft" : "Plan to write", "warning"]
    : [client.started ? "Assessment started" : "Assessment not started", "muted"];
  return {
    id: client.id,
    name: client.name,
    email: client.email,
    goal: client.goal ?? "Not registered",
    status,
    tone,
    submitted: client.submittedAt ? formatDay(client.submittedAt) : "Not yet",
    due: client.group === "active" ? "Done" : client.dueAt ? formatDay(client.dueAt) : "Not set",
  };
}

export default async function CoachClientsPage() {
  await coachPage();
  const clients = await listClients();
  const jobs = clients.filter(client => client.group === "decision" || client.group === "submitted").map(toJob);
  const answers = clients.flatMap(toAnswer);
  // Pain comes first, because that exercise stays on hold until it is reviewed.
  jobs.unshift(...answers.filter(job => job.held));
  jobs.push(...answers.filter(job => !job.held));

  return (
    <CoachShell>
      <div className={styles.opening}>
        <h1>{NUMBERS[jobs.length] ?? `${jobs.length} things need`} you</h1>
        <p className={styles.muted}>{formatToday()}</p>
      </div>
      <Desk jobs={jobs} />
      <ClientTable clients={clients.map(toRow)} />
    </CoachShell>
  );
}
