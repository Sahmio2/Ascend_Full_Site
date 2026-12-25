import { redirect } from "next/navigation";
import { AddFoodPage } from "@/features/ascend/portal/MealPages";
import { slug } from "@/features/ascend/portal/view";
import { getPlanClient } from "@/server/client-plan";
import { getKnownFoods, getMealDay } from "@/server/meals";

export const metadata = { title: "ASCEND · Add food" };

type Search = Promise<{ day?: string | string[]; meal?: string | string[] }>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const client = await getPlanClient();
  const { day, meal: name } = await searchParams;
  const [data, known] = await Promise.all([getMealDay(client, String(day)), getKnownFoods(client)]);
  const meal = data.meals.find(item => slug(item.meal) === name);
  if (data.isFuture || (name !== undefined && !meal)) redirect("/client/meals");
  return <AddFoodPage key={name ? String(name) : "extra"} data={data} meal={meal} known={known} />;
}
