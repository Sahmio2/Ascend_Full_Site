import type { MealType } from "@/generated/prisma/enums";

type Row = Record<string, unknown>;
const mealTypes: MealType[] = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];

export function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is Row => Boolean(entry && typeof entry === "object" && !Array.isArray(entry)));
}

export function field(row: Row, key: string) {
  const value = row[key];
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

export function mealsFrom(value: unknown) {
  return rows(value).flatMap((row, index) => {
    const name = field(row, "meal") || field(row, "name");
    const food = field(row, "food");
    if (!name && !food) return [];
    const kind = (field(row, "mealType") || name).toUpperCase();
    return [{
      key: `meal-${index + 1}`,
      kind: mealTypes.find(type => type === kind),
      name: name || food,
      food,
      amount: field(row, "amount"),
      other: field(row, "other"),
      time: field(row, "time"),
      ingredients: rows(row.ingredients).flatMap(item => {
        const name = field(item, "name");
        const amount = field(item, "grams");
        return name ? [{ name, amount: amount ? `${amount} g` : field(item, "amount") }] : [];
      }),
    }];
  });
}

export function mealDate(day: string, time: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? new Date(`${day}T${time}:00+01:00`)
    : null;
}
