import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPortalClient } from "@/server/client-portal";
import { AddFoodPage, NutritionPage, ShoppingPage } from "@/features/ascend/portal/screens/MealPages";
import { CheckInsPage, PlanPage, TodayPage } from "@/features/ascend/portal/screens/PortalPages";
import { AchievementsPage, ProgressPage } from "@/features/ascend/portal/screens/ProgressPages";

const routes = {
  dashboard: { title: "Today", Screen: TodayPage },
  plan: { title: "Plan", Screen: PlanPage },
  nutrition: { title: "Today’s meals", Screen: NutritionPage },
  "add-food": { title: "Add food", Screen: AddFoodPage },
  groceries: { title: "Shopping list", Screen: ShoppingPage },
  progress: { title: "Progress", Screen: ProgressPage },
  achievements: { title: "Achievements", Screen: AchievementsPage },
  "check-ins": { title: "Check-ins", Screen: CheckInsPage },
} as const;

function routeFor(section: string) {
  return Object.hasOwn(routes, section) ? routes[section as keyof typeof routes] : null;
}

type Props = { params: Promise<{ section: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const route = routeFor((await params).section);
  return { title: `ASCEND · ${route?.title ?? "Client portal"}` };
}

export default async function PortalPage({ params, searchParams }: Props) {
  const { section } = await params;
  if (section === "workouts") redirect("/client/plan");
  const route = routeFor(section);
  if (!route) notFound();
  const client = await getPortalClient();
  return <route.Screen client={client} search={await searchParams} />;
}
