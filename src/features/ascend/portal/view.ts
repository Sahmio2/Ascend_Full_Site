import type { MealStatus } from "@/generated/prisma/enums";
import { DAYS, MEALS, type PlanDay, type PlanExercise, type PlanFood, type PlanMeal } from "../coach/plan";

const timeZone = "Africa/Lagos";
const dayInLagos = new Intl.DateTimeFormat("en-CA", { timeZone });
const hourInLagos = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone });

/** The calendar day in Lagos, as YYYY-MM-DD. */
export const dayKey = (date: Date) => dayInLagos.format(date);
/** Noon in Lagos, so the day stays the same in every time zone used here. */
export const dayDate = (day: string) => new Date(`${day}T12:00:00+01:00`);
export const dayStart = (day: string) => new Date(`${day}T00:00:00+01:00`);

/** Monday to Sunday of the week that `now` falls in, as Lagos calendar days. */
export function weekOf(now: Date) {
  const today = new Date(`${dayInLagos.format(now)}T12:00:00Z`);
  const todayIndex = (today.getUTCDay() + 6) % 7;
  const dates = DAYS.map((_, index) => new Date(today.getTime() + (index - todayIndex) * 86_400_000));
  return { today, todayIndex, dates };
}

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone });
export const fullDate = format({ weekday: "long", day: "numeric", month: "long" });
export const shortDate = format({ weekday: "short", day: "numeric", month: "short" });
export const dayMonth = format({ day: "numeric", month: "short" });

export const mealStates: Record<MealStatus, string> = { NOT_RECORDED: "", PLANNED: "Eaten", CHANGED: "Changed", SKIPPED: "Skipped" };

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
export const slug = (name: string) => name.toLowerCase();
export const workoutName = (day: PlanDay) => day.focus.trim() || `${day.day} workout`;

/** "Back and arms", from the exercises in the workout. */
export function muscles(day: PlanDay) {
  const names = [...new Set(day.exercises.map(item => item.muscle.trim().toLowerCase()).filter(Boolean))];
  const last = names.pop();
  const text = names.length ? `${names.join(", ")} and ${last}` : last ?? "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Today's workout, or the next one still to do. The plan repeats, so Sunday can lead to Monday. */
export function nextWorkout(training: PlanDay[], todayIndex: number, doneThisWeek: string[] = []) {
  for (let step = 0; step <= DAYS.length; step += 1) {
    const index = (todayIndex + step) % DAYS.length;
    const thisWeek = todayIndex + step < DAYS.length;
    if (training[index].exercises.length && !(thisWeek && doneThisWeek.includes(slug(training[index].day)))) {
      return { index, day: training[index], isToday: step === 0 };
    }
  }
  return null;
}

/** The meal that fits the time of day. Sahmi doesn't set meal times, so pages must not call it due. */
export function mealForNow(nutrition: PlanMeal[], now: Date) {
  const hour = Number(hourInLagos.format(now));
  const start = hour < 11 ? 0 : hour < 15 ? 1 : hour < 18 ? 2 : 3;
  const ordered = [...nutrition.slice(start), ...nutrition.slice(0, start).reverse()];
  return ordered.find(meal => meal.foods.length) ?? null;
}

export const mealFoods = (meal: PlanMeal) => meal.foods.map(food => food.name.trim()).join(", ");
export const portion = (food: PlanFood) => [`${food.grams.trim()} g`, food.weighed.trim().toLowerCase()].filter(Boolean).join(" ");

export function prescription({ sets, reps, rest }: PlanExercise) {
  const repText = reps.trim();
  return [plural(Number(sets), "set"), /^[\d\s–-]+$/.test(repText) ? `${repText} reps` : repText, `${rest.trim()} rest`].join(" · ");
}

export const findDay = (training: PlanDay[], value: string) => training.find(day => slug(day.day) === value && day.exercises.length);
export const findMeal = (nutrition: PlanMeal[], value: string) =>
  MEALS.some(meal => slug(meal) === value) ? nutrition.find(meal => slug(meal.meal) === value && meal.foods.length) : undefined;
