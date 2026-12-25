import Link from "next/link";
import type { AchievementGroup, getAchievements, getProgress } from "@/server/progress";
import AchievementMedal, { MedalColours } from "./AchievementMedal";
import PortalIcon from "./PortalIcon";
import { Views } from "./PortalPages";
import { dayMonth, plural, shortDate } from "./view";
import WeighIns from "./WeighIns";

type Progress = Awaited<ReturnType<typeof getProgress>>;
type Achievements = Awaited<ReturnType<typeof getAchievements>>;

const views = [{ href: "/client/progress", label: "Overview" }, { href: "/client/achievements", label: "Achievements" }];

export function ProgressPage({ progress }: { progress: Progress }) {
  const { lifts, workouts, recent, meals, nextStep, weighIns } = progress;
  return (
    <>
      <div className="ac-title"><h1>Progress</h1><p>Your last 4 weeks</p></div>
      <Views label="Progress view" items={views} current="/client/progress" />
      <div className="ac-stack">
        <LiftsCard lifts={lifts} />
        {nextStep && <section className="ac-card ac-panel" aria-labelledby="ac-next-title">
          <h2 id="ac-next-title">What to do next</h2>
          <p className="ac-advice" data-long={nextStep.text.length > 90}>{nextStep.text}</p>
          <p className="ac-small">Sahmi, {dayMonth.format(nextStep.at)}</p>
        </section>}
        <WeighIns items={weighIns.map(({ id, kg, at }) => ({ id, kg, at: at.toISOString(), date: dayMonth.format(at) }))} />
        <section className="ac-card ac-panel" aria-labelledby="ac-done-title">
          <h2 id="ac-done-title" className="ac-count"><b>{workouts}</b> {workouts === 1 ? "workout" : "workouts"} finished in 4 weeks</h2>
          {recent.length ? <ul className="ac-list">{recent.map(item => <li key={item.id}>
            <strong>{item.workoutName}</strong><span className="ac-small">{shortDate.format(item.completedAt!)}</span>
          </li>)}</ul> : <p className="ac-small">A workout counts once every set in it is logged.</p>}
        </section>
        <Link className="ac-row" href="/client/meals" prefetch={false}>
          <span className="ac-tile"><PortalIcon name="meal" /></span>
          <span><strong>{plural(meals, "meal")} recorded</strong><small>This week</small></span>
          <PortalIcon name="chevron" />
        </Link>
      </div>
    </>
  );
}

function liftsTitle(lifts: Progress["lifts"]) {
  const up = lifts.filter(lift => lift.to > lift.from).length;
  if (!up) return "Weight on your main lifts";
  if (lifts.length === 1) return "More weight on your main lift";
  return up === lifts.length ? `More weight on all ${up} lifts` : `More weight on ${up} of ${lifts.length} lifts`;
}

function LiftsCard({ lifts }: { lifts: Progress["lifts"] }) {
  const heaviest = Math.max(...lifts.flatMap(lift => [lift.from, lift.to]));
  const share = (kg: number) => `${kg / heaviest * 100}%`;
  const anyUp = lifts.some(lift => lift.to > lift.from);
  return <section className="ac-hero ac-lifts" aria-labelledby="ac-lifts-title">
    <p className="ac-hero-label">Your lifts</p>
    <h2 id="ac-lifts-title">{lifts.length ? liftsTitle(lifts) : "Nothing to compare yet"}</h2>
    {lifts.length ? <>
      <ul>{lifts.map(lift => <li key={lift.id}>
        <span><strong>{lift.name}</strong> <span><span className="ac-sr">from </span>{lift.from} <span aria-hidden="true">→</span><span className="ac-sr">to</span> <b>{lift.to} kg</b></span></span>
        <span className="ac-lift-bar" aria-hidden="true">
          <i style={{ width: share(Math.min(lift.from, lift.to)) }} />
          {lift.to > lift.from && <i data-added style={{ width: share(lift.to - lift.from) }} />}
        </span>
      </li>)}</ul>
      {anyUp && <p className="ac-lift-key"><i /> First workout <i data-added /> Added since</p>}
      <p className="ac-lift-note">Your heaviest set in the first and latest workout of these 4 weeks.</p>
    </> : <p>Log an exercise with weight in two workouts and the change shows here.</p>}
  </section>;
}

const about: Record<string, string> = {
  "The Iron Total": "Your squat, bench and deadlift added together.",
  Forge: "Weight milestones on five barbell lifts.",
  Rise: "Strength with your own bodyweight.",
  Balance: "Your lifts compared with your bodyweight.",
  Beyond: "Personal records on any exercise in your plan.",
  "The Practice": "Workouts you finish. Totals never expire.",
  Mastery: "Confirmed by Sahmi, not by your logs alone.",
  "The Path": "The three phases of your coaching.",
};

const units: Record<string, { value: (threshold: number) => string; label: string }> = {
  lb: { value: n => n.toLocaleString("en-GB"), label: "lb combined. 500 lb is about 227 kg." },
  kg: { value: String, label: "kg, including the bar" },
  reps: { value: String, label: "reps in one set" },
  added_kg: { value: n => `+${n}`, label: "kg added" },
  bodyweight_ratio: { value: n => `${n}×`, label: "your bodyweight" },
  percent: { value: n => `${n}%`, label: "above your starting weight" },
  sessions: { value: String, label: "workouts" },
};

export function AchievementsPage({ data: { groups, awards }, group, earnedOnly }: { data: Achievements; group?: AchievementGroup; earnedOnly: boolean }) {
  const latest = awards[0];
  return (
    <>
      <MedalColours />
      <div className="ac-title"><h1>Progress</h1><p>{awards.length ? `${plural(awards.length, "achievement")} earned` : "No achievements yet"}</p></div>
      <Views label="Progress view" items={views} current="/client/achievements" />
      {group ? <GroupView group={group} /> : <>
        <nav className="ac-filter" aria-label="Show">
          <Link href="/client/achievements" aria-current={earnedOnly ? undefined : "page"} prefetch={false}>All</Link>
          <Link href="/client/achievements?show=earned" aria-current={earnedOnly ? "page" : undefined} prefetch={false}>Earned</Link>
        </nav>
        {earnedOnly ? (awards.length ? <ul className="ac-rows">{awards.map(award => <li key={award.id}>
          <Link className="ac-row ac-award" href={`/client/achievements?group=${award.group.id}`} prefetch={false}>
            <AchievementMedal group={award.group.name} earned />
            <span><strong>{award.name}</strong>{award.target}<small>Earned {dayMonth.format(award.at)}</small></span>
            <PortalIcon name="chevron" />
          </Link>
        </li>)}</ul> : <p className="ac-muted">Finish your first full workout to earn one.</p>) : <div className="ac-stack">
          <section className="ac-latest" aria-labelledby="ac-latest-title">
            <p className="ac-hero-label">{latest ? "Latest" : "Your first one"}</p>
            <h2 id="ac-latest-title">{latest?.name ?? "The Beginning"}</h2>
            <p>{latest ? <>{latest.target}<br />{dayMonth.format(latest.at)}</> : "Finish one full workout from your plan to earn it."}</p>
            <AchievementMedal group={latest?.group.name ?? "The Practice"} earned={Boolean(latest)} />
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
  return <>
    <Link className="ac-textlink" href="/client/achievements" prefetch={false}><PortalIcon name="back" /> All groups</Link>
    <div className="ac-group-title">
      <AchievementMedal group={group.name} earned={group.earned > 0} />
      <div><h2>{group.name}</h2><p>{about[group.name]}{group.name !== "The Practice" && " Not open yet."}</p></div>
    </div>
    <ul className="ac-rows">{group.families.map(({ target, levels, current }) => {
      const earned = levels.filter(level => level.earnedAt).length;
      const unit = units[current.unit ?? ""];
      return <li key={target} className="ac-card ac-panel">
        <div className="ac-panel-line">
          <h3>{current.name}</h3>
          <span className="ac-small">{levels.length > 1 && earned ? `${earned} of ${levels.length} earned`
            : current.earnedAt ? `Earned ${dayMonth.format(current.earnedAt)}` : "Not earned yet"}</span>
        </div>
        <p className="ac-small">{target}</p>
        {levels.length > 1 && unit && <>
          <ol className="ac-levels">{levels.map(level => <li key={level.id} data-earned={Boolean(level.earnedAt)}>
            {unit.value(Number(level.threshold))}<span className="ac-sr">{level.earnedAt ? ", earned" : ", not earned"}</span>
          </li>)}</ol>
          <p className="ac-small">{unit.label}</p>
        </>}
      </li>;
    })}</ul>
  </>;
}
