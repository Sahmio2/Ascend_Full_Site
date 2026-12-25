import { MealsPage } from "@/features/ascend/portal/MealPages";
import { getPlanClient } from "@/server/client-plan";
import { getMealDay } from "@/server/meals";

export const metadata = { title: "ASCEND · Your meals" };

type Search = Promise<{ day?: string | string[]; view?: string | string[] }>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const client = await getPlanClient();
  const { day, view } = await searchParams;
  const now = new Date();
  return <MealsPage data={await getMealDay(client, String(day), now)} week={view === "week"} now={now} />;
}
