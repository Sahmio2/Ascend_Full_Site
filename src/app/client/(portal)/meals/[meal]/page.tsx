import { redirect } from "next/navigation";
import { MealPage } from "@/features/ascend/portal/MealPages";
import { slug } from "@/features/ascend/portal/view";
import { getPlanClient } from "@/server/client-plan";
import { getMealDay } from "@/server/meals";

export const metadata = { title: "ASCEND · Meal" };

type Props = { params: Promise<{ meal: string }>; searchParams: Promise<{ day?: string | string[] }> };

export default async function Page({ params, searchParams }: Props) {
  const client = await getPlanClient();
  const name = (await params).meal;
  const data = await getMealDay(client, String((await searchParams).day));
  const meal = data.meals.find(item => slug(item.meal) === name);
  return meal ? <MealPage data={data} meal={meal} /> : redirect("/client/meals");
}
