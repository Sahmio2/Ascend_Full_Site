import Link from "next/link";
import type { ReactNode } from "react";
import type { TrainingWeek } from "@/server/workouts";
import type { Plan, PlanDay, PlanMeal } from "../coach/plan";
import PortalIcon from "./PortalIcon";
import { dayKey, fullDate, mealFoods, muscles, nextWorkout, plural, slug, weekOf, workoutName } from "./view";

type ClientPlan = Pick<Plan, "training" | "nutrition">;

const dayHref = (day: PlanDay) => `/client/plan/${slug(day.day)}`;
const mealHref = (meal: PlanMeal) => `/client/meals/${slug(meal.meal)}`;
const workoutDetail = (day: PlanDay) => [plural(day.exercises.length, "exercise"), muscles(day)].filter(Boolean).join(" · ");

export function OlderPlan() {
  return (
    <>
      <div className="ac-title"><h1>Your plan</h1></div>
      <p className="ac-muted">Your plan was written in an older format, so we can’t show it here. Please ask Sahmi for a copy.</p>
      <Link className="ac-textlink" href="/account" prefetch={false}>Back to your account</Link>
    </>
  );
}

/** The planned workouts finished this week, and those of them finished today. */
function done(week: TrainingWeek, today: Date) {
  return { ids: week.finished.map(item => item.workoutId), today: week.finished.filter(item => item.day === dayKey(today)) };
}

type TodayProps = { plan: ClientPlan; firstName: string; now: Date; week: TrainingWeek; meal: PlanMeal | null };

export function TodayPage({ plan, firstName, now, week, meal }: TodayProps) {
  const { today, todayIndex, dates } = weekOf(now);
  const finished = done(week, today);
  const next = nextWorkout(plan.training, todayIndex, finished.ids);
  const open = week.open && plan.training.find(day => day.exercises.length && slug(day.day) === week.open!.workoutId);
  const [last] = finished.today.slice(-1);
  const hero = open ? { label: "In progress", name: week.open!.workoutName, detail: workoutDetail(open), href: dayHref(open), action: "Resume workout" }
    : last && !next?.isToday ? { label: "Done today", name: last.name, detail: next ? `Next workout: ${next.day.day}` : "", href: "/client/progress", action: "See your progress" }
    : next && {
      label: next.isToday ? "Today’s workout" : `${plan.training[todayIndex].exercises.length ? "" : "Rest day today. "}Next workout: ${next.day.day}`,
      name: workoutName(next.day), detail: workoutDetail(next.day), href: dayHref(next.day), action: "View workout",
    };
  return (
    <>
      <div className="ac-title ac-today-title">
        <div><p>{fullDate.format(today)}</p><h1>Today, {firstName}</h1></div>
        <Link href="/account" className="ac-round ac-glass" aria-label="Your account" prefetch={false}>{firstName.charAt(0).toUpperCase()}</Link>
      </div>
      <ul className="ac-days" aria-label="This week">
        {dates.map((date, index) => {
          const training = plan.training[index].exercises.length > 0;
          const logged = week.finished.some(item => item.day === dayKey(date));
          return (
            <li key={index} aria-current={index === todayIndex ? "date" : undefined}>
              <span className="ac-sr">{fullDate.format(date)}, {logged ? "workout done" : training ? "workout" : "rest day"}</span>
              <span aria-hidden="true">{plan.training[index].day.charAt(0)}</span>
              <b aria-hidden="true">{date.getUTCDate()}</b>
              <i aria-hidden="true">{logged ? <PortalIcon name="check" /> : training && <span />}</i>
            </li>
          );
        })}
      </ul>
      <div className="ac-stack">
        {hero && (
          <section className="ac-hero" aria-labelledby="ac-hero-title">
            <p className="ac-hero-label">{hero.label}</p>
            <h2 id="ac-hero-title">{hero.name}</h2>
            <p>{hero.detail}</p>
            <Link className="ac-primary" href={hero.href} prefetch={false}>{hero.action}</Link>
          </section>
        )}
        <Link className="ac-meal-card" href={meal ? mealHref(meal) : "/client/meals"} prefetch={false}>
          <span>{meal ? meal.meal : "Today’s meals"}</span>
          <strong>{meal ? mealFoods(meal) : "All recorded"}</strong>
        </Link>
      </div>
    </>
  );
}

export function Views({ label, items, current }: { label: string; items: { href: string; label: string }[]; current: string }) {
  return (
    <nav className="ac-views" aria-label={label}>
      {items.map(item => <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined} prefetch={false}>{item.label}</Link>)}
    </nav>
  );
}

export function PlanViews({ current }: { current: "workouts" | "meals" }) {
  return <Views label="Plan view" current={current === "meals" ? "/client/meals" : "/client/plan"}
    items={[{ href: "/client/plan", label: "Workouts" }, { href: "/client/meals", label: "Nutrition" }]} />;
}

export function PlanPage({ plan, now, week }: { plan: ClientPlan; now: Date; week: TrainingWeek }) {
  const { today, todayIndex, dates } = weekOf(now);
  const finished = done(week, today);
  const next = nextWorkout(plan.training, todayIndex, finished.ids);
  const days = plan.training.map((day, index) => ({ day, index })).filter(({ day }) => day.exercises.length);
  const others = days.filter(({ day, index }) => index !== next?.index || finished.ids.includes(slug(day.day)));
  const count = days.filter(({ day }) => finished.ids.includes(slug(day.day))).length;
  return (
    <>
      <div className="ac-title"><h1>Plan</h1><p>{count} of {plural(days.length, "workout")} done this week</p></div>
      <PlanViews current="workouts" />
      <div className="ac-week-bar" aria-hidden="true">{days.map(({ index }, position) => <span key={index} data-done={position < count} />)}</div>
      <div className="ac-stack">
        {next && (
          <section className="ac-hero" data-photo="weights" aria-labelledby="ac-hero-title">
            <p className="ac-hero-label">{next.isToday ? "Today" : `Next: ${next.day.day}`}</p>
            <h2 id="ac-hero-title">{workoutName(next.day)}</h2>
            <p>{workoutDetail(next.day)}</p>
            <Link className="ac-open" href={dayHref(next.day)} aria-label={`Open ${workoutName(next.day)}`} prefetch={false}><PortalIcon name="arrow" /></Link>
          </section>
        )}
        {others.length > 0 && (
          <section aria-labelledby="ac-week-title">
            <h2 id="ac-week-title">This week</h2>
            <ul className="ac-rows">
              {others.map(({ day, index }) => (
                <li key={day.day}>
                  <Link className="ac-row" href={dayHref(day)} prefetch={false}>
                    <span className="ac-tile"><span>{day.day.slice(0, 3)}</span><b>{dates[index].getUTCDate()}</b></span>
                    <span><strong>{workoutName(day)}</strong><small>{finished.ids.includes(slug(day.day)) && "Done · "}{workoutDetail(day)}</small></span>
                    <PortalIcon name="chevron" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link className="ac-round ac-glass ac-back" href={href} aria-label={label} prefetch={false}><PortalIcon name="back" /></Link>;
}

export function Swap({ children }: { children: ReactNode }) {
  return <small>You can swap it for: {children}</small>;
}

/** The heading of a page reached from another one. */
export function BackTitle({ href, title, detail }: { href: string; title: string; detail?: ReactNode }) {
  return (
    <div className="ac-title ac-back-title">
      <Link className="ac-round ac-glass" href={href} aria-label="Back" prefetch={false}><PortalIcon name="back" /></Link>
      <h1>{title}</h1>{detail && <p>{detail}</p>}
    </div>
  );
}
