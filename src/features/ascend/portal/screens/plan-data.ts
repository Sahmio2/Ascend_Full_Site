import type { MealStatus, MealType } from "@/generated/prisma/enums";

type Row = Record<string, unknown>;
export const mealStates: Record<MealStatus, string> = {
  NOT_RECORDED: "", PLANNED: "Eaten", CHANGED: "Changed", SKIPPED: "Skipped",
};
const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const mealTypes: MealType[] = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];

export function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is Row => Boolean(entry && typeof entry === "object" && !Array.isArray(entry)));
}

export function field(row: Row, key: string) {
  const value = row[key];
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

/** Splits "Boiled eggs · 100 g" into a food and its weight. */
function plannedFood(text: string) {
  const match = text.match(/^(.*?)[\s·,]+([\d,.]+)\s*g$/i);
  return match ? { name: match[1], amount: `${match[2]} g` } : { name: text, amount: "" };
}

export function mealsFrom(value: unknown) {
  const meals = rows(value).flatMap((row, index) => {
    const name = field(row, "meal") || field(row, "name");
    const food = field(row, "food");
    if (!name && !food) return [];
    const kind = (field(row, "mealType") || name).toUpperCase();
    const other = field(row, "other");
    const ingredients = rows(row.ingredients).flatMap(item => {
      const name = field(item, "name");
      const amount = field(item, "grams");
      return name ? [{ name, amount: amount ? `${amount} g` : field(item, "amount") }] : [];
    });
    return [{
      key: `meal-${index + 1}`,
      kind: mealTypes.find(type => type === kind),
      name: name || food,
      food,
      amount: field(row, "amount"),
      time: field(row, "time"),
      /** The dish's ingredients, or the foods Sahmi listed for this meal. */
      foods: ingredients.length ? ingredients
        : [...(food ? [{ name: food, amount: field(row, "amount") }] : []), ...(other ? [plannedFood(other)] : [])],
      /** Sahmi writes one step on each line. Typed numbers are dropped because the list numbers itself. */
      steps: field(row, "steps").split("\n").map(step => step.trim().replace(/^\d{1,2}[.)]\s+/, "")).filter(Boolean),
    }];
  });
  // A day reads in the order it is eaten. Without a time for every meal, Sahmi's order stands.
  return meals.every(meal => clockTime.test(meal.time)) ? meals.sort((a, b) => a.time.localeCompare(b.time)) : meals;
}

/** The latest meal already due comes first, then the next one. Plans without times go in order. */
export function mealToRecord<T extends { time: string }>(open: T[], day: string, now: Date): T | undefined {
  const timed = open.flatMap(meal => {
    const time = mealDate(day, meal.time);
    return time ? [{ meal, time }] : [];
  }).sort((a, b) => +a.time - +b.time);
  return timed.findLast(item => item.time <= now)?.meal ?? timed[0]?.meal ?? open[0];
}

export function mealDate(day: string, time: string) {
  return clockTime.test(time)
    ? new Date(`${day}T${time}:00+01:00`)
    : null;
}
