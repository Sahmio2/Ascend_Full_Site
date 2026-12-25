import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPortalClient } from "@/server/client-portal";
import { CheckInsPage, GroceriesPage, NutritionPage, PlanPage, ProgressPage, TodayPage } from "@/features/ascend/portal/screens/PortalPages";

const routes = {
  dashboard: { title: "Today", Screen: TodayPage },
  plan: { title: "Plan", Screen: PlanPage },
  nutrition: { title: "Today’s meals", Screen: NutritionPage },
  groceries: { title: "Grocery list", Screen: GroceriesPage },
  progress: { title: "Progress", Screen: ProgressPage },
  "check-ins": { title: "Check-ins", Screen: CheckInsPage },
} as const;

function routeFor(section: string) {
  return Object.hasOwn(routes, section) ? routes[section as keyof typeof routes] : null;
}

type Props = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const route = routeFor((await params).section);
  return { title: `ASCEND · ${route?.title ?? "Client portal"}` };
}

export default async function PortalPage({ params }: Props) {
  const { section } = await params;
  if (section === "workouts") redirect("/client/plan");
  const route = routeFor(section);
  if (!route) notFound();
  const client = await getPortalClient();
  return <route.Screen client={client} />;
}
