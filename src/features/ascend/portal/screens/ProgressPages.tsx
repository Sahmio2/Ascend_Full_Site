import Link from "next/link";
import { notFound } from "next/navigation";
import { getCheckIn, portalTimeZone } from "@/server/client-portal";
import { awardsOn, getAchievements, getProgress, type AchievementGroup } from "@/server/portal-progress";
import AchievementMedal, { MedalColours } from "./AchievementMedal";
import PortalIcon from "./PortalIcon";
import { plural, shortDate, Title, Views, type Client } from "./PortalPages";
import WeighIns from "./WeighIns";

type Lifts = Awaited<ReturnType<typeof getProgress>>["lifts"];

const dayMonth = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: portalTimeZone });
const views = [{ href: "/client/progress", label: "Overview" }, { href: "/client/achievements", label: "Achievements" }];

export async function ProgressPage({ client }: { client: Client }) {
  const [progress, nextCheckIn] = await Promise.all([getProgress(client.userId), getCheckIn(client.userId)]);
  const { lifts, workouts, recent, meals, review, weighIns } = progress;
  const advice = review?.coachFeedback || review?.coachDecision;
  return (
    <>
      <Title subtitle="Your last 4 weeks">Progress</Title>
      <Views label="Progress view" items={views} current="/client/progress" />
      <div className="ac-today">
        <LiftsCard lifts={lifts} />
        <div className="ac-stack">
          <Link className="ac-card ac-panel" href="/client/check-ins" prefetch={false}>
            <h2>{advice ? "What to do next" : "Your check-ins"}</h2>
            <p className="ac-advice" data-long={Boolean(advice && advice.length > 90)}>{advice || "No coach review yet"}</p>
            <p className="ac-muted">{[
              advice && review && `Sahmi, ${dayMonth.format(review.reviewedAt ?? review.scheduledDate)}`,
              nextCheckIn ? `Next check-in ${shortDate.format(nextCheckIn.scheduledDate)}` : "No check-in booked",
            ].filter(Boolean).join(" · ")}</p>
          </Link>
          <WeighIns items={weighIns.map(({ id, kg, at }) => ({ id, kg, at: at.toISOString(), date: dayMonth.format(at) }))} />
          <section className="ac-card ac-panel" aria-labelledby="ac-done-title">
            <h2 id="ac-done-title" className="ac-count"><b>{workouts}</b> {workouts === 1 ? "workout" : "workouts"} in 4 weeks</h2>
            {recent.length ? <ul className="ac-list">{recent.map(item => <li key={item.id}>
              <strong>{item.workoutName}</strong>{item.completedAt && <span className="ac-muted">{shortDate.format(item.completedAt)}</span>}
            </li>)}</ul> : <p className="ac-muted">Finished workouts show here.</p>}
          </section>
          <Link className="ac-row" href="/client/nutrition" prefetch={false}>
            <span className="ac-tile"><PortalIcon name="meal" /></span>
            <span><strong>{plural(meals, "meal update")}</strong><small>This week</small></span>
            <PortalIcon name="chevron" />
          </Link>
        </div>
      </div>
    </>
  );
}

function liftsTitle(lifts: Lifts) {
  const up = lifts.filter(lift => lift.to > lift.from).length;
  if (!up) return "Weight on your main lifts";
  if (lifts.length === 1) return "More weight on your main lift";
  return up === lifts.length ? `More weight on all ${up} lifts` : `More weight on ${up} of ${lifts.length} lifts`;
}

function LiftsCard({ lifts }: { lifts: Lifts }) {
  const heaviest = Math.max(...lifts.flatMap(lift => [lift.from, lift.to]));
  const share = (kg: number) => `${kg / heaviest * 100}%`;
  return <section className="ac-hero ac-lifts" data-photo="training" aria-labelledby="ac-lifts-title">
    <p className="ac-hero-label">Your lifts</p>
    <h2 id="ac-lifts-title">{lifts.length ? liftsTitle(lifts) : "Nothing to compare yet"}</h2>
    {lifts.length ? <>
      <ul>{lifts.map(lift => <li key={lift.id} title={`${lift.name}: ${lift.from} kg, then ${lift.to} kg`}>
        <span><strong>{lift.name}</strong> <span><span className="ac-sr">from </span>{lift.from} <span aria-hidden="true">→</span><span className="ac-sr">to</span> <b>{lift.to} kg</b></span></span>
        <span className="ac-lift-bar" aria-hidden="true">
          <i style={{ width: share(Math.min(lift.from, lift.to)) }} />
          {lift.to > lift.from && <i data-added style={{ width: share(lift.to - lift.from) }} />}
        </span>
      </li>)}</ul>
      <p className="ac-lift-key"><i /> First workout{lifts.some(lift => lift.to > lift.from) && <><i data-added /> Added since</>}</p>
      <p className="ac-lift-note">Your heaviest set in the first and latest workout of these 4 weeks.</p>
    </> : <p>Log an exercise in two workouts and the change shows here.</p>}
  </section>;
}

const about: Record<string, string> = {
  "The Iron Total": "Your squat, bench and deadlift added together.",
  Forge: "Weight milestones on five barbell lifts.",
  Rise: "Strength with your own bodyweight.",
  Balance: "Your lifts compared with your bodyweight. Optional.",
  Beyond: "Personal records on any exercise in your plan.",
  "The Practice": "Workouts you complete. Totals never expire.",
  Mastery: "Confirmed by Sahmi, not by your logs alone.",
  "The Path": "The three phases of your coaching.",
};

const units: Record<string, { value: (threshold: number) => string; label: string }> = {
  lb: { value: n => n.toLocaleString("en-NG"), label: "lb combined. 500 lb is about 227 kg." },
  kg: { value: String, label: "kg, including the bar" },
  reps: { value: String, label: "reps in one set" },
  added_kg: { value: n => `+${n}`, label: "kg added" },
  bodyweight_ratio: { value: n => `${n}×`, label: "your bodyweight" },
  percent: { value: n => `${n}%`, label: "above your starting weight" },
  sessions: { value: String, label: "workouts" },
};

export async function AchievementsPage({ client, search }: { client: Client; search: Record<string, string | string[] | undefined> }) {
  const { groups, awards } = await getAchievements(client.userId);
  const group = search.group === undefined ? null : groups.find(item => item.id === search.group);
  if (group === undefined) notFound();
  const earnedOnly = search.show === "earned";
  const latest = awards[0];
  return (
    <>
      <MedalColours />
      <Title subtitle={awards.length ? `${awards.length} earned` : "None earned yet"}>Progress</Title>
      <Views label="Progress view" items={views} current="/client/achievements" />
      {group ? <GroupView group={group} /> : <>
        <nav className="ac-views ac-filter" aria-label="Show">
          <Link href="/client/achievements" aria-current={earnedOnly ? undefined : "page"} prefetch={false}>All</Link>
          <Link href="/client/achievements?show=earned" aria-current={earnedOnly ? "page" : undefined} prefetch={false}>Earned {awards.length}</Link>
        </nav>
        {earnedOnly ? <div className="ac-detail">
          {awards.length ? <ul className="ac-rows">{awards.map(award => <li key={award.id}>
            <Link className="ac-row ac-award" href={`/client/achievements?group=${award.group.id}`} prefetch={false}>
              <AchievementMedal group={award.group.name} earned />
              <span><strong>{award.name}</strong>{award.target}<small>Earned {dayMonth.format(award.at)}</small></span>
              <PortalIcon name="chevron" />
            </Link>
          </li>)}</ul> : <p className="ac-muted ac-empty">Achievements you earn will show here.</p>}
        </div> : <div className="ac-today">
          <section className="ac-latest" aria-labelledby="ac-latest-title">
            <p className="ac-hero-label">{latest ? "Latest" : awardsOn ? "Achievements" : "Coming later"}</p>
            <h2 id="ac-latest-title">{latest ? latest.name : awardsOn ? "None earned yet" : "Awards aren’t on yet"}</h2>
            <p>{latest ? <>{latest.target}<br />{dayMonth.format(latest.at)}</>
              : awardsOn ? "Your first one will show here." : "Sahmi is still setting the rules. See what each group is about."}</p>
            <AchievementMedal group={latest?.group.name ?? "Beyond"} earned={Boolean(latest)} />
          </section>
          <section className="ac-card ac-groups" aria-labelledby="ac-groups-title">
            <h2 id="ac-groups-title">Browse by group</h2>
            <ul>{groups.map(item => <li key={item.id}>
              <Link href={`/client/achievements?group=${item.id}`} prefetch={false}>
                <AchievementMedal group={item.name} earned={item.earned > 0} />
                <strong>{item.name.replace("The Iron", "Iron")}</strong><small>{item.earned} of {item.total}</small>
              </Link>
            </li>)}</ul>
          </section>
        </div>}
      </>}
    </>
  );
}

function GroupView({ group }: { group: AchievementGroup }) {
  return <div className="ac-detail">
    <Link className="ac-back" href="/client/achievements" prefetch={false}><PortalIcon name="back" /> All groups</Link>
    <div className="ac-group-title">
      <AchievementMedal group={group.name} earned={group.earned > 0} />
      <div><h2>{group.name}</h2><p className="ac-muted">{about[group.name]}</p></div>
    </div>
    <ul className="ac-rows">{group.families.map(({ target, levels, current }) => {
      const earned = levels.filter(level => level.earnedAt).length;
      const unit = units[current.unit ?? ""];
      return <li key={target} className="ac-card ac-panel">
        <div className="ac-panel-line">
          <h3>{current.name}</h3>
          <span className="ac-muted">{levels.length > 1 && earned ? `${earned} of ${levels.length} earned`
            : current.earnedAt ? `Earned ${dayMonth.format(current.earnedAt)}` : "Not earned yet"}</span>
        </div>
        <p>{target}</p>
        {levels.length > 1 && unit && <>
          <ol className="ac-levels">{levels.map(level => <li key={level.id} data-earned={Boolean(level.earnedAt)}>
            {unit.value(Number(level.threshold))}<span className="ac-sr">{level.earnedAt ? ", earned" : ", not earned"}</span>
          </li>)}</ol>
          <p className="ac-muted">{unit.label}</p>
        </>}
      </li>;
    })}</ul>
  </div>;
}
