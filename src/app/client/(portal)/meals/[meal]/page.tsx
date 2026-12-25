import { redirect } from "next/navigation";
import { MealPage } from "@/features/ascend/portal/PortalPages";
import { findMeal } from "@/features/ascend/portal/view";
import { getPortalClient } from "@/server/client-plan";

export const metadata = { title: "ASCEND · Meal" };

export default async function Page({ params }: { params: Promise<{ meal: string }> }) {
  const { plan } = await getPortalClient();
  const meal = plan && findMeal(plan.nutrition, (await params).meal);
  return meal ? <MealPage meal={meal} /> : redirect("/client/meals");
}
