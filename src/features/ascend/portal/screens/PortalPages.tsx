import Link from "next/link";
import type { ReactNode } from "react";
import { db } from "@/server/db";
import { calendarDay, getCalendar, getCheckIn, getPortalClient, portalTimeZone } from "@/server/client-portal";
import { field, mealDate, mealsFrom, rows } from "./plan-data";
import PortalIcon from "./PortalIcon";
import MealActions from "./MealActions";

type Client = Awaited<ReturnType<typeof getPortalClient>>;
const fullDate = new Intl.DateTimeFormat("en-NG", { weekday: "long", month: "long", day: "numeric", timeZone: portalTimeZone });
const shortDate = new Intl.DateTimeFormat("en-NG", { weekday: "short", month: "short", day: "numeric", timeZone: portalTimeZone });
const clock = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", timeZone: portalTimeZone });
const weekday = new Intl.DateTimeFormat("en-NG", { weekday: "short", timeZone: portalTimeZone });

function Title({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return <div className="ac-title">{subtitle && <p>{subtitle}</p>}<h1>{children}</h1></div>;
}

function Utility({ title, detail, href, icon }: {
  title: string; detail: string; href: string; icon: "calendar" | "meal" | "lift";
}) {
  return <Link className="ac-card ac-utility" href={href} prefetch={false}>
    <PortalIcon name={icon} /><strong>{title}</strong><span>{detail}</span>
  </Link>;
}

export async function TodayPage({ client }: { client: Client }) {
  const { userId, programme } = client;
  const prisma = db();
  const week = getCalendar();
  const meals = mealsFrom(programme.nutritionJson);
  const [scheduled, completed, inProgress, loggedMeals, checkIn] = await Promise.all([
    prisma.workout.findMany({
      where: { userId, scheduledAt: { gte: week.weekStart, lt: week.weekEnd } },
      orderBy: { scheduledAt: "asc" },
      select: { id: true, prescriptionId: true, scheduledAt: true, completedAt: true },
    }),
    prisma.clientWorkoutSession.findMany({
      where: { userId, completedAt: { gte: week.weekStart, lt: week.weekEnd }, status: "COMPLETED" },
      select: { workoutId: true, completedAt: true },
    }),
    prisma.clientWorkoutSession.findFirst({
      where: { userId, status: "IN_PROGRESS" }, orderBy: { startedAt: "desc" },
      select: { workoutName: true },
    }),
    prisma.dailyMealLog.findMany({
      where: { userId, date: week.day, status: { not: "NOT_RECORDED" } },
      select: { mealType: true },
    }),
    getCheckIn(userId),
  ]);

  const completedIds = new Set(completed.map(item => item.workoutId));
  const linkedCompletions = new Set(scheduled.flatMap(item => [item.id, item.prescriptionId ?? item.id]));
  const isComplete = (item: typeof scheduled[number]) =>
    Boolean(item.completedAt || completedIds.has(item.id) || (item.prescriptionId && completedIds.has(item.prescriptionId)));
  const otherCompletions = completed.filter(item => !linkedCompletions.has(item.workoutId));
  const completedCount = scheduled.filter(isComplete).length + otherCompletions.length;
  const showWorkoutTarget = scheduled.length > 0 && otherCompletions.length === 0;
  const nextWorkout = scheduled.find(item => item.scheduledAt && item.scheduledAt >= week.start &&
    item.scheduledAt < week.end && !isComplete(item));
  const recorded = new Set(loggedMeals.map(item => item.mealType));
  const timedMeals = meals.flatMap(meal => {
    const time = mealDate(week.day, meal.time);
    return time && meal.kind && !recorded.has(meal.kind) ? [{ meal, time }] : [];
  }).sort((a, b) => +a.time - +b.time);
  const dueMeal = timedMeals.findLast(item => item.time <= week.now);
  const upcomingMeal = dueMeal ?? timedMeals[0];
  const workoutTime = nextWorkout?.scheduledAt;
  const showMeal = upcomingMeal && !inProgress && (!workoutTime || (workoutTime <= week.now
    ? Boolean(dueMeal && dueMeal.time >= workoutTime)
    : upcomingMeal.time < workoutTime));
  const checkInDue = checkIn && checkIn.scheduledDate < week.end;

  const action = checkInDue
    ? { type: "checkin", label: "Coaching review", title: "Your check-in is due", detail: shortDate.format(checkIn.scheduledDate), href: "/client/check-ins", cta: "View check-in" }
    : showMeal
      ? { type: "meal", label: "Next meal", title: upcomingMeal.meal.food || upcomingMeal.meal.name, detail: [upcomingMeal.meal.name !== upcomingMeal.meal.food && upcomingMeal.meal.name, clock.format(upcomingMeal.time)].filter(Boolean).join(" · "), href: `/client/nutrition#${upcomingMeal.meal.key}`, cta: "View meal" }
      : inProgress || nextWorkout
        ? { type: "workout", label: inProgress ? "Workout in progress" : "Next workout", title: inProgress?.workoutName ?? "Your scheduled workout", detail: inProgress || !workoutTime ? programme.version : `${clock.format(workoutTime)} · ${programme.version}`, href: inProgress ? "/client/workout-logger" : "/client/workouts", cta: inProgress ? "Resume workout" : "View workout" }
        : { type: "plan", label: "Your coaching programme", title: "Your plan is ready", detail: programme.version, href: "/client/plan", cta: "View plan" };

  return (
    <>
      <Title subtitle={fullDate.format(week.now)}>Today, {client.firstName}</Title>
      <div className="ac-today-grid">
        <section className="ac-card ac-week" aria-labelledby="ac-week-title">
          <div className="ac-week-head">
            <h2 id="ac-week-title">This week</h2>
            <p>{completedCount}{showWorkoutTarget ? ` of ${scheduled.length}` : ""} {(showWorkoutTarget ? scheduled.length : completedCount) === 1 ? "workout" : "workouts"} complete</p>
          </div>
          <ul className="ac-week-days">
            {week.dates.map(date => {
              const day = calendarDay(date);
              const items = scheduled.filter(item => item.scheduledAt && calendarDay(item.scheduledAt) === day);
              const finished = items.some(isComplete) || otherCompletions.some(item =>
                item.completedAt && calendarDay(item.completedAt) === day);
              const remaining = items.some(item => !isComplete(item));
              const status = finished && remaining ? "Completed and scheduled" : finished ? "Completed" : remaining ? "Scheduled" : "";
              return <li key={day} aria-current={day === week.day ? "date" : undefined}
                aria-label={`${fullDate.format(date)}${status ? `, ${status}` : ""}`}>
                <span>{weekday.format(date)}</span><time dateTime={day}>{Number(day.slice(-2))}</time>
                <span className="ac-day-marker" aria-hidden="true">{status === "Completed and scheduled" ? "✓ •" : finished ? "✓" : remaining ? "•" : ""}</span>
              </li>;
            })}
          </ul>
        </section>
        <section className="ac-feature" data-kind={action.type} aria-labelledby="ac-feature-title">
          <div>
            <p className="ac-feature-label">{action.label}</p>
            <h2 id="ac-feature-title">{action.title}</h2>
            {action.detail && <p>{action.detail}</p>}
            <Link className="ac-primary" href={action.href} prefetch={false}>{action.cta}</Link>
          </div>
        </section>
        <div className="ac-utilities">
          {action.type === "meal"
            ? <Utility title="Today’s workout" detail={inProgress?.workoutName ?? (nextWorkout ? "Scheduled today" : "View your training plan")} href="/client/workouts" icon="lift" />
            : <Utility title="Today’s meals" detail={`${loggedMeals.length} ${loggedMeals.length === 1 ? "meal update" : "meal updates"} recorded`} href="/client/nutrition" icon="meal" />}
          {action.type === "checkin"
            ? <Utility title="Training plan" detail={programme.version} href="/client/workouts" icon="lift" />
            : <Utility title="Next check-in" detail={checkIn ? shortDate.format(checkIn.scheduledDate) : "Nothing scheduled yet"} href="/client/check-ins" icon="calendar" />}
        </div>
      </div>
    </>
  );
}

export async function PlanPage({ client }: { client: Client }) {
  const week = getCalendar();
  const meals = mealsFrom(client.programme.nutritionJson);
  const training = rows(client.programme.trainingJson).filter(item => field(item, "name"));
  const ingredientsCount = new Set(meals.flatMap(meal =>
    meal.ingredients.map(item => `${item.name.toLowerCase()}|${item.amount}`))).size;

  const [sessions, loggedMeals] = await Promise.all([
    db().workout.findMany({
      where: { userId: client.userId, scheduledAt: { gte: week.weekStart, lt: week.weekEnd } },
      select: { completedAt: true },
    }),
    db().dailyMealLog.count({
      where: { userId: client.userId, date: week.day, status: { not: "NOT_RECORDED" } },
    }),
  ]);

  const workoutSummary = sessions.length
    ? `${client.programme.version} · ${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} this week`
    : training.length
      ? `${client.programme.version} · ${training.length} prescribed exercises`
      : client.programme.version;

  const mealSummary = meals.length
    ? `${meals.length} planned ${meals.length === 1 ? "meal" : "meals"} · ${loggedMeals} logged today`
    : "Meals and food logging";

  const grocerySummary = ingredientsCount
    ? `${ingredientsCount} ${ingredientsCount === 1 ? "ingredient" : "ingredients"} from your meal plan`
    : "Ingredients from your meal plan";

  const sections = [
    { title: "Workout plan", detail: workoutSummary, href: "/client/workouts", icon: "lift" },
    { title: "Meal plan", detail: mealSummary, href: "/client/nutrition", icon: "meal" },
    { title: "Grocery list", detail: grocerySummary, href: "/client/groceries", icon: "basket" },
  ] as const;
  return (
    <>
      <Title subtitle={client.programme.version}>Your plan</Title>
      <div className="ac-detail ac-plan">
        {sections.map(item => <Link className="ac-card ac-plan-link" key={item.href} href={item.href} prefetch={false}>
          <PortalIcon name={item.icon} />
          <span><strong>{item.title}</strong><span>{item.detail}</span></span>
          <PortalIcon name="chevron" />
        </Link>)}
      </div>
    </>
  );
}

function DetailCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className="ac-card ac-detail-card"><h2>{title}</h2>{children}</section>;
}

export async function WorkoutsPage({ client }: { client: Client }) {
  const week = getCalendar();
  const training = rows(client.programme.trainingJson).filter(item => field(item, "name"));
  const sessions = await db().workout.findMany({
    where: { userId: client.userId, scheduledAt: { gte: week.weekStart, lt: week.weekEnd } },
    orderBy: { scheduledAt: "asc" }, select: { id: true, scheduledAt: true, completedAt: true },
  });
  return (
    <>
      <Title subtitle={client.programme.version}>Workout plan</Title>
      <div className="ac-detail">
        <DetailCard title="This week">
          <Link className="ac-primary" href="/client/workout-logger" prefetch={false}>Open workout logger</Link>
          {sessions.length ? <ul className="ac-plain-list">{sessions.map(item =>
            item.scheduledAt && <li key={item.id}>{fullDate.format(item.scheduledAt)}{item.completedAt ? " · Complete" : " · Scheduled"}</li>)}</ul>
            : <p className="ac-muted">Your coach hasn’t scheduled any sessions for this week.</p>}
        </DetailCard>
        <DetailCard title="Prescribed exercises">
          {training.length ? <ul className="ac-list">{training.map((row, index) => {
            const sets = field(row, "sets"), reps = field(row, "reps"), rest = field(row, "rest");
            return <li key={index}><strong>{field(row, "name")}</strong>
              <p>{[sets && `${sets} sets`, reps && `${reps} reps`, rest && `Rest ${rest}`].filter(Boolean).join(" · ")}</p>
              {field(row, "swap") && <p>Approved substitution · {field(row, "swap")}</p>}
            </li>;
          })}</ul> : <p className="ac-muted">No exercises are listed in this programme yet.</p>}
        </DetailCard>
      </div>
    </>
  );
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
      <Title subtitle={client.programme.version}>Today’s meals</Title>
      <div className="ac-detail">
        {meals.length ? meals.map(meal => (
          <section key={meal.key} id={meal.key} className="ac-card ac-detail-card">
            <h2>{meal.name}{meal.time && <small> · {meal.time}</small>}</h2>
            <p>{[meal.food, meal.amount].filter(Boolean).join(" · ")}</p>
            {meal.other && <p className="ac-muted">{meal.other}</p>}
            {meal.kind && <MealActions date={day} name={meal.name} type={meal.kind} status={status.get(meal.kind) ?? "NOT_RECORDED"} />}
          </section>
        )) : <DetailCard title="Meal plan"><p className="ac-muted">Your coach hasn’t added any meals yet.</p></DetailCard>}
      </div>
    </>
  );
}

export function GroceriesPage({ client }: { client: Client }) {
  const ingredients = [...new Map(mealsFrom(client.programme.nutritionJson).flatMap(meal =>
    meal.ingredients.map(item => [`${item.name.toLowerCase()}|${item.amount}`, item] as const))).values()];
  return (
    <>
      <Title>Grocery list</Title>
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
      <Title>Check-ins</Title>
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
