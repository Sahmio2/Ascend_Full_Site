import Link from "next/link";
import type { ReactNode } from "react";
import { db } from "@/server/db";
import { calendarDay, getCalendar, getCheckIn, getPortalClient, portalTimeZone } from "@/server/client-portal";
import { mealDate, mealsFrom } from "./plan-data";
import { featuredWorkout, getTrainingWeek, type TrainingWeek } from "@/server/portal-week";
import PortalIcon from "./PortalIcon";
import MealActions from "./MealActions";

type Client = Awaited<ReturnType<typeof getPortalClient>>;
const fullDate = new Intl.DateTimeFormat("en-NG", { weekday: "long", month: "long", day: "numeric", timeZone: portalTimeZone });
const shortDate = new Intl.DateTimeFormat("en-NG", { weekday: "short", month: "short", day: "numeric", timeZone: portalTimeZone });
const clock = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: portalTimeZone });
const weekday = new Intl.DateTimeFormat("en-NG", { weekday: "short", timeZone: portalTimeZone });

function Title({ children, subtitle, back }: { children: ReactNode; subtitle?: string; back?: { href: string; label: string } }) {
  return <div className="ac-title">
    {back && <Link className="ac-round ac-glass" href={back.href} aria-label={back.label} prefetch={false}><PortalIcon name="back" /></Link>}
    <h1>{children}</h1>{subtitle && <p>{subtitle}</p>}
  </div>;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function weekSummary({ scheduled, completed }: TrainingWeek) {
  return scheduled.length >= completed && scheduled.length > 0
    ? `${completed} of ${scheduled.length} complete this week`
    : completed ? `${plural(completed, "workout")} complete this week` : "No workouts logged this week yet";
}

const workoutLabels = { open: "In progress", scheduled: "Next workout", done: "Done today", plan: "In your plan" } as const;
const workoutActions = { open: "Resume workout", scheduled: "View workout", done: "See your progress", plan: "View workout" } as const;

function WorkoutHero({ week, photo }: { week: TrainingWeek; photo: "training" | "weights" }) {
  const item = featuredWorkout(week);
  if (!item) {
    return <section className="ac-hero" data-photo={photo}>
      <h2>No workout yet</h2><p>Your workouts will appear here when Sahmi adds them.</p>
    </section>;
  }
  const isToday = item.at && calendarDay(item.at) === week.day;
  const when = item.at && `${isToday ? "" : `${weekday.format(item.at)}, `}${clock.format(item.at)}`;
  const detail = "exercises" in item && item.exercises
    ? [plural(item.exercises, "exercise"), item.focus].filter(Boolean).join(" · ") : "";
  const action = workoutActions[item.state];
  return <section className="ac-hero" data-photo={photo} aria-labelledby="ac-hero-title">
    <p className="ac-hero-label">{[workoutLabels[item.state], when].filter(Boolean).join(" · ")}</p>
    <h2 id="ac-hero-title">{item.name}</h2>
    {detail && <p>{detail}</p>}
    {photo === "training"
      ? <Link className="ac-primary" href={item.href} prefetch={false}>{action} <PortalIcon name="arrow" /></Link>
      : <Link className="ac-open" href={item.href} aria-label={`${action}: ${item.name}`} prefetch={false}><PortalIcon name="arrow" /></Link>}
  </section>;
}

export async function TodayPage({ client }: { client: Client }) {
  const { userId, programme } = client;
  const meals = mealsFrom(programme.nutritionJson);
  const [week, loggedMeals, checkIn] = await Promise.all([
    getTrainingWeek(client),
    db().dailyMealLog.findMany({
      where: { userId, date: getCalendar().day, status: { not: "NOT_RECORDED" } },
      select: { mealType: true },
    }),
    getCheckIn(userId),
  ]);

  const recorded = new Set(loggedMeals.map(item => item.mealType));
  const open = meals.filter(meal => meal.kind && !recorded.has(meal.kind));
  const timed = open.flatMap(meal => {
    const time = mealDate(week.day, meal.time);
    return time ? [{ meal, time }] : [];
  }).sort((a, b) => +a.time - +b.time);
  // The latest meal already due comes first, then the next one. Plans without times go in order.
  const nextMeal = timed.findLast(item => item.time <= week.now)?.meal ?? timed[0]?.meal ?? open[0];
  const mealTime = nextMeal && mealDate(week.day, nextMeal.time);

  return (
    <>
      <div className="ac-title ac-today-title">
        <div><p>{fullDate.format(week.now)}</p><h1>Today, {client.firstName}</h1></div>
        <Link href="/account" className="ac-round ac-glass" aria-label="Account" prefetch={false}>{client.firstName.slice(0, 1).toUpperCase()}</Link>
      </div>
      <ul className="ac-days" aria-label={`This week: ${weekSummary(week)}`}>
        {week.dates.map(date => {
          const day = calendarDay(date);
          const items = week.scheduled.filter(item => item.day === day);
          const done = items.some(item => item.done) || week.sessions.some(item => item.day === day);
          const planned = items.some(item => !item.done);
          const status = [done && "workout done", planned && "workout planned"].filter(Boolean).join(", ");
          return <li key={day} aria-current={day === week.day ? "date" : undefined}>
            <span className="ac-sr">{fullDate.format(date)}{status && `, ${status}`}</span>
            <span aria-hidden="true">{weekday.format(date).slice(0, 1)}</span>
            <b aria-hidden="true">{Number(day.slice(-2))}</b>
            <i aria-hidden="true">{done ? <PortalIcon name="check" /> : planned && <span />}</i>
          </li>;
        })}
      </ul>
      <div className="ac-today">
        <WorkoutHero week={week} photo="training" />
        <div className="ac-stack">
          {checkIn && checkIn.scheduledDate < week.end && <Link className="ac-meal-card" href="/client/check-ins" prefetch={false}>
            <span>Check-in due · {shortDate.format(checkIn.scheduledDate)}</span><strong>Your coaching review</strong>
          </Link>}
          {meals.length > 0 && <Link className="ac-meal-card" href={nextMeal ? `/client/nutrition#${nextMeal.key}` : "/client/nutrition"} prefetch={false}>
            <span>{nextMeal ? ["Next meal", nextMeal.food && nextMeal.name, mealTime && clock.format(mealTime)].filter(Boolean).join(" · ") : "Today’s meals"}</span>
            <strong>{nextMeal ? nextMeal.food || nextMeal.name : "All meals recorded"}</strong>
          </Link>}
        </div>
      </div>
    </>
  );
}

function PlanViews({ current }: { current: "workouts" | "nutrition" }) {
  return <nav className="ac-views" aria-label="Plan view">
    <Link href="/client/plan" aria-current={current === "workouts" ? "page" : undefined} prefetch={false}>Workouts</Link>
    <Link href="/client/nutrition" aria-current={current === "nutrition" ? "page" : undefined} prefetch={false}>Nutrition</Link>
  </nav>;
}

export async function PlanPage({ client }: { client: Client }) {
  const week = await getTrainingWeek(client);
  const hasSchedule = week.scheduled.length > 0;
  return (
    <>
      <Title subtitle={weekSummary(week)}>Plan</Title>
      <PlanViews current="workouts" />
      {hasSchedule && <div className="ac-week-bar" aria-hidden="true">
        {week.scheduled.map((item, index) => <span key={item.id} data-done={index < week.completed} />)}
      </div>}
      <div className="ac-today">
        <WorkoutHero week={week} photo="weights" />
        <div className="ac-stack">
          {hasSchedule && <section aria-labelledby="ac-week-title">
            <h2 id="ac-week-title">This week</h2>
            <ul className="ac-rows">{week.scheduled.map(item => <li key={item.id}>
              <PlanRow href={item.workout && !item.done ? `/client/workout-logger?workout=${encodeURIComponent(item.workout.id)}` : undefined}
                tile={<><span>{weekday.format(item.at)}</span><b>{Number(item.day.slice(-2))}</b></>} name={item.name}
                detail={[item.done && "Completed", item.workout && plural(item.workout.exercises.length, "exercise")].filter(Boolean).join(" · ")} />
            </li>)}</ul>
          </section>}
          {week.workouts.length > 1 && <section aria-labelledby="ac-workouts-title">
            <h2 id="ac-workouts-title">Your workouts</h2>
            <ul className="ac-rows">{week.workouts.map((workout, index) => <li key={workout.id}>
              <PlanRow href={`/client/workout-logger?workout=${encodeURIComponent(workout.id)}`} tile={<b>{index + 1}</b>} name={workout.name}
                detail={[week.sessions.some(item => item.workoutId === workout.id) && "Done this week", plural(workout.exercises.length, "exercise")].filter(Boolean).join(" · ")} />
            </li>)}</ul>
          </section>}
        </div>
      </div>
    </>
  );
}

function PlanRow({ href, tile, name, detail }: { href?: string; tile: ReactNode; name: string; detail: string }) {
  const content = <>
    <span className="ac-tile">{tile}</span>
    <span><strong>{name}</strong>{detail && <small>{detail}</small>}</span>
    {href && <PortalIcon name="chevron" />}
  </>;
  return href ? <Link className="ac-row" href={href} prefetch={false}>{content}</Link> : <div className="ac-row">{content}</div>;
}

function DetailCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className="ac-card ac-detail-card"><h2>{title}</h2>{children}</section>;
}

export async function NutritionPage({ client }: { client: Client }) {
  const { day } = getCalendar();
  const meals = mealsFrom(client.programme.nutritionJson);
  const logs = await db().dailyMealLog.findMany({
    where: { userId: client.userId, date: day },
    select: { mealType: true, status: true },
  });
  const status = new Map(logs.map(log => [log.mealType, log.status]));
  return (
    <>
      <Title subtitle={meals.length ? `${logs.filter(log => log.status !== "NOT_RECORDED").length} of ${plural(meals.length, "meal")} recorded today` : undefined}>Plan</Title>
      <PlanViews current="nutrition" />
      <div className="ac-detail">
        {meals.length ? meals.map(meal => (
          <section key={meal.key} id={meal.key} className="ac-card ac-detail-card">
            <h2>{meal.name}{meal.time && <small> · {meal.time}</small>}</h2>
            <p>{[meal.food, meal.amount].filter(Boolean).join(" · ")}</p>
            {meal.other && <p className="ac-muted">{meal.other}</p>}
            {meal.kind && <MealActions date={day} name={meal.name} type={meal.kind} status={status.get(meal.kind) ?? "NOT_RECORDED"} />}
          </section>
        )) : <DetailCard title="Meal plan"><p className="ac-muted">Your coach hasn’t added any meals yet.</p></DetailCard>}
        {meals.some(meal => meal.ingredients.length) && <Link className="ac-inline-link" href="/client/groceries" prefetch={false}>Grocery list</Link>}
      </div>
    </>
  );
}

export function GroceriesPage({ client }: { client: Client }) {
  const ingredients = [...new Map(mealsFrom(client.programme.nutritionJson).flatMap(meal =>
    meal.ingredients.map(item => [`${item.name.toLowerCase()}|${item.amount}`, item] as const))).values()];
  return (
    <>
      <Title back={{ href: "/client/nutrition", label: "Back to meals" }}>Grocery list</Title>
      <div className="ac-detail"><DetailCard title="Meal plan ingredients">
        {ingredients.length ? <ul className="ac-list">{ingredients.map(item => <li key={`${item.name}|${item.amount}`}>
          <label className="ac-grocery"><input type="checkbox" /><span>{item.name}</span>{item.amount && <span className="ac-muted">{item.amount}</span>}</label>
        </li>)}</ul> : <p className="ac-muted">A grocery list will appear when your coach adds ingredients to your meal plan.</p>}
      </DetailCard></div>
    </>
  );
}

export async function ProgressPage({ client }: { client: Client }) {
  const { userId } = client;
  const prisma = db();
  const [workouts, weighIn, awards, nextCheckIn, checkIns] = await Promise.all([
    prisma.clientWorkoutSession.findMany({
      where: { userId, status: "COMPLETED", completedAt: { not: null } },
      orderBy: { completedAt: "desc" }, take: 10, select: { id: true, workoutName: true, completedAt: true },
    }),
    prisma.observation.findFirst({
      where: { userId, metric: "BODYWEIGHT_KG", voidedAt: null },
      orderBy: { measuredAt: "desc" }, select: { value: true, measuredAt: true },
    }),
    prisma.achievementAward.findMany({
      where: { userId }, orderBy: { awardedAt: "desc" }, take: 6,
      select: { id: true, awardedAt: true, definition: { select: { name: true } } },
    }),
    getCheckIn(userId),
    prisma.coachingCheckIn.findMany({
      where: { clientUserId: userId, status: { in: ["SUBMITTED", "REVIEWED"] } },
      orderBy: { scheduledDate: "desc" }, take: 4,
      select: { id: true, scheduledDate: true, status: true, coachDecision: true, coachFeedback: true },
    }),
  ]);
  return (
    <>
      <Title>Progress</Title>
      <div className="ac-detail">
        <DetailCard title="Most recent weigh-in">
          {weighIn ? <p>{weighIn.value.toString()} kg · {shortDate.format(weighIn.measuredAt)}</p> : <p className="ac-muted">No weigh-ins recorded yet.</p>}
        </DetailCard>
        <DetailCard title="Recent workouts">
          {workouts.length ? <ul className="ac-list">{workouts.map(item => <li key={item.id}>
            <strong>{item.workoutName}</strong>{item.completedAt && <p>{shortDate.format(item.completedAt)}</p>}
          </li>)}</ul> : <p className="ac-muted">No completed workouts recorded yet.</p>}
        </DetailCard>
        <DetailCard title="Check-in results">
          {nextCheckIn && <p className="ac-muted">Next scheduled check-in · {shortDate.format(nextCheckIn.scheduledDate)}</p>}
          {checkIns.length ? <ul className="ac-list">{checkIns.map(item => <li key={item.id}>
            <strong>{shortDate.format(item.scheduledDate)} · {item.status === "REVIEWED" ? "Reviewed" : "Submitted"}</strong>
            <p>{item.coachFeedback || item.coachDecision || (item.status === "REVIEWED" ? "Coach review recorded" : "Awaiting coach review")}</p>
          </li>)}</ul> : <p className="ac-muted">No check-in results recorded yet.</p>}
          <Link className="ac-inline-link" href="/client/check-ins" prefetch={false}>View check-ins</Link>
        </DetailCard>
        <DetailCard title="Milestones">
          {awards.length ? <ul className="ac-list">{awards.map(award => <li key={award.id}><strong>{award.definition.name}</strong>
            <p>{shortDate.format(award.awardedAt)}</p></li>)}</ul> : <p className="ac-muted">No milestones earned yet.</p>}
        </DetailCard>
      </div>
    </>
  );
}

export async function CheckInsPage({ client }: { client: Client }) {
  const [next, items] = await Promise.all([
    getCheckIn(client.userId),
    db().coachingCheckIn.findMany({
      where: { clientUserId: client.userId, status: { in: ["SUBMITTED", "REVIEWED"] } },
      orderBy: { scheduledDate: "desc" }, take: 12,
      select: { id: true, scheduledDate: true, status: true, coachFeedback: true },
    }),
  ]);
  return (
    <>
      <Title back={{ href: "/client/progress", label: "Back to progress" }}>Check-ins</Title>
      <div className="ac-detail">
        <DetailCard title="Next check-in">
          <p>{next ? fullDate.format(next.scheduledDate) : "Nothing scheduled yet."}</p>
        </DetailCard>
        <DetailCard title="Previous check-ins">
          {items.length ? <ul className="ac-list">{items.map(item =>
            <li key={item.id}><strong>{shortDate.format(item.scheduledDate)}</strong>
              <p>{item.status === "REVIEWED" ? item.coachFeedback || "Reviewed" : "Awaiting coach review"}</p>
            </li>)}</ul> : <p className="ac-muted">No submitted check-ins yet.</p>}
        </DetailCard>
      </div>
    </>
  );
}
