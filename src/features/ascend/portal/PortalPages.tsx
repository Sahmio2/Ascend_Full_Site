import Link from "next/link";
import type { ReactNode } from "react";
import type { Plan, PlanDay, PlanMeal } from "../coach/plan";
import PortalIcon from "./PortalIcon";
import { mealFoods, mealForNow, muscles, nextWorkout, plural, portion, prescription, slug, weekOf, workoutName } from "./view";

type ClientPlan = Pick<Plan, "training" | "nutrition">;

// Week dates are noon UTC on the Lagos calendar day, so they are formatted in UTC.
const fullDate = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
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

export function TodayPage({ plan, firstName, now }: { plan: ClientPlan; firstName: string; now: Date }) {
  const { today, todayIndex, dates } = weekOf(now);
  const workout = nextWorkout(plan.training, todayIndex);
  const meal = mealForNow(plan.nutrition, now);
  return (
    <>
      <div className="ac-title ac-today-title">
        <div><p>{fullDate.format(today)}</p><h1>Today, {firstName}</h1></div>
        <Link href="/account" className="ac-round ac-glass" aria-label="Your account" prefetch={false}>{firstName.charAt(0).toUpperCase()}</Link>
      </div>
      <ul className="ac-days" aria-label="This week">
        {dates.map((date, index) => {
          const training = plan.training[index].exercises.length > 0;
          return (
            <li key={index} aria-current={index === todayIndex ? "date" : undefined}>
              <span className="ac-sr">{fullDate.format(date)}, {training ? "workout" : "rest day"}</span>
              <span aria-hidden="true">{plan.training[index].day.charAt(0)}</span>
              <b aria-hidden="true">{date.getUTCDate()}</b>
              <i aria-hidden="true">{training && <span />}</i>
            </li>
          );
        })}
      </ul>
      <div className="ac-stack">
        {workout && (
          <section className="ac-hero" aria-labelledby="ac-hero-title">
            <p className="ac-hero-label">{workout.isToday ? "Today’s workout" : `Rest day today. Next workout: ${workout.day.day}`}</p>
            <h2 id="ac-hero-title">{workoutName(workout.day)}</h2>
            <p>{workoutDetail(workout.day)}</p>
            <Link className="ac-primary" href={dayHref(workout.day)} prefetch={false}>View workout</Link>
          </section>
        )}
        {meal && (
          <Link className="ac-meal-card" href={mealHref(meal)} prefetch={false}>
            <span>{meal.meal}</span>
            <strong>{mealFoods(meal)}</strong>
          </Link>
        )}
      </div>
    </>
  );
}

function PlanViews({ current }: { current: "workouts" | "meals" }) {
  return (
    <nav className="ac-views" aria-label="Plan view">
      <Link href="/client/plan" aria-current={current === "workouts" ? "page" : undefined} prefetch={false}>Workouts</Link>
      <Link href="/client/meals" aria-current={current === "meals" ? "page" : undefined} prefetch={false}>Nutrition</Link>
    </nav>
  );
}

export function PlanPage({ plan, now }: { plan: ClientPlan; now: Date }) {
  const { todayIndex, dates } = weekOf(now);
  const next = nextWorkout(plan.training, todayIndex);
  const days = plan.training.map((day, index) => ({ day, index })).filter(({ day }) => day.exercises.length);
  const others = days.filter(({ index }) => index !== next?.index);
  return (
    <>
      <div className="ac-title"><h1>Plan</h1><p>{plural(days.length, "workout")} a week</p></div>
      <PlanViews current="workouts" />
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
                    <span><strong>{workoutName(day)}</strong><small>{workoutDetail(day)}</small></span>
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

function BackLink({ href, label }: { href: string; label: string }) {
  return <Link className="ac-round ac-glass ac-back" href={href} aria-label={label} prefetch={false}><PortalIcon name="back" /></Link>;
}

function Swap({ children }: { children: ReactNode }) {
  return <small>You can swap it for: {children}</small>;
}

export function WorkoutPage({ day }: { day: PlanDay }) {
  return (
    <>
      <div className="ac-photo"><BackLink href="/client/plan" label="Back to your plan" /></div>
      <div className="ac-title ac-detail-title">
        <h1>{workoutName(day)}</h1>
        <p>{[day.focus.trim() && day.day, muscles(day)].filter(Boolean).join(" · ")}</p>
      </div>
      <ol className="ac-exercises">
        {day.exercises.map((exercise, index) => (
          <li key={index}>
            <span aria-hidden="true">{index + 1}</span>
            <div>
              <strong>{exercise.name}</strong>
              <small>{prescription(exercise)}</small>
              {exercise.swap.trim() && <Swap>{exercise.swap}</Swap>}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export function MealsPage({ plan }: { plan: ClientPlan }) {
  const meals = plan.nutrition.filter(meal => meal.foods.length);
  return (
    <>
      <div className="ac-title"><h1>Plan</h1><p>{plural(meals.length, "meal")} a day, the same every day</p></div>
      <PlanViews current="meals" />
      <ul className="ac-rows ac-meals">
        {meals.map(meal => (
          <li key={meal.meal}>
            <Link className="ac-meal" href={mealHref(meal)} prefetch={false}>
              <span><small>{meal.meal}</small><strong>{mealFoods(meal)}</strong></span>
              <i><PortalIcon name="meal" /></i>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function MealPage({ meal }: { meal: PlanMeal }) {
  return (
    <>
      <div className="ac-meal-top"><BackLink href="/client/meals" label="Back to your meals" /><PortalIcon name="meal" /></div>
      <div className="ac-title ac-detail-title">
        <p>{meal.meal}</p>
        <h1>{mealFoods(meal)}</h1>
      </div>
      <ul className="ac-foods">
        {meal.foods.map((food, index) => (
          <li key={index}>
            <div><strong>{food.name}</strong>{food.swap.trim() && <Swap>{food.swap}</Swap>}</div>
            <span>{portion(food)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
