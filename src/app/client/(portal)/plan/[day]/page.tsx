import { redirect } from "next/navigation";
import { WorkoutPage } from "@/features/ascend/portal/PortalPages";
import { findDay } from "@/features/ascend/portal/view";
import { getPortalClient } from "@/server/client-plan";

export const metadata = { title: "ASCEND · Workout" };

export default async function Page({ params }: { params: Promise<{ day: string }> }) {
  const { plan } = await getPortalClient();
  // Sahmi may have changed the plan since this link was opened.
  const day = plan && findDay(plan.training, (await params).day);
  return day ? <WorkoutPage day={day} /> : redirect("/client/plan");
}
