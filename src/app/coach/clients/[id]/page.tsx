import Link from "next/link";
import { notFound } from "next/navigation";
import CoachShell from "@/features/ascend/coach/CoachShell";
import HoldReviewPanel from "@/features/ascend/coach/HoldReviewPanel";
import { formatDate } from "@/features/ascend/coach/format";
import styles from "@/features/ascend/coach/Coach.module.css";
import { coachPage, getClient } from "@/server/coach";

export const metadata = { title: "ASCEND · Client review" };
export const dynamic = "force-dynamic";

export default async function CoachClientPage({ params }: { params: Promise<{ id: string }> }) {
  await coachPage();
  const client = await getClient((await params).id);
  if (!client) notFound();

  const { screening } = client;
  const registration = screening ? [
    ["Goal", screening.mainGoal],
    ["Age group", screening.ageRange],
    ["Gym experience", screening.gymExperience],
    ["Trains at", screening.trainingLocation],
    ["Days per week", screening.daysPerWeek],
    ["Advised to seek medical clearance", screening.medicalClearance],
    ["Ready within seven days", screening.readySevenDays],
    ["WhatsApp", screening.whatsappNumber],
  ] : [];

  return (
    <CoachShell>
      <Link href="/coach" className={styles.back}>← All clients</Link>
      <h1>{client.name}</h1>
      <p className={styles.muted}>
        {client.email}
        {client.submittedAt && ` · Submitted ${formatDate(client.submittedAt)}`}
        {client.dueAt && ` · Plan due ${formatDate(client.dueAt)}`}
        {client.paidThrough && ` · Paid through ${formatDate(client.paidThrough)}`}
      </p>

      <HoldReviewPanel clientId={client.id} holds={client.holds} reviews={client.holdReviews} />

      <section className={styles.card}>
        <h2>Registration</h2>
        {registration.length === 0 ? <p className={styles.muted}>This client has not completed registration.</p> : (
          <dl className={styles.facts}>
            {registration.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        )}
      </section>

      {!client.submittedAt ? (
        <section className={styles.card}>
          <h2>Assessment</h2>
          <p className={styles.muted}>Not submitted yet. The answers appear here once the client submits them.</p>
        </section>
      ) : client.earlierVersion ? (
        <section className={styles.card}>
          <h2>Assessment</h2>
          <p className={styles.muted}>This client answered the earlier nine-stage version. Those answers are stored, but this page cannot show them.</p>
        </section>
      ) : client.sections.map((section, index) => (
        <section key={section.name} className={styles.card}>
          <h2>Stage {index + 1}: {section.name}</h2>
          <dl className={styles.answers}>
            {section.answers.map(({ id, prompt, answer }) => (
              <div key={id}>
                <dt>{prompt}</dt>
                <dd>
                  {!answer && <span className={styles.muted}>Not answered</span>}
                  {answer?.selected.length ? <p>{answer.selected.join(", ")}</p> : null}
                  {answer?.text && <p className={styles.written}>{answer.text}</p>}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </CoachShell>
  );
}
