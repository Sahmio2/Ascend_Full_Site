import type { MealStatus, MealType } from "@/generated/prisma/enums";

export type Food = { name: string; grams: number; state?: string };

async function send(url: string, method: string, data: object) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  if (!response.ok) throw new Error("Save failed");
}

export const recordMeal = (meal: { date: string; mealType: MealType; mealName: string; status: MealStatus; customFoods?: Food[] }) =>
  send("/api/client/meals", "POST", meal);
export const addFoods = (date: string, foods: (Food & { requestId: string })[]) => send("/api/client/foods", "POST", { date, foods });
export const removeFood = (id: string) => send("/api/client/foods", "DELETE", { id });
