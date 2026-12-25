import { OlderPlan, PlanPage } from "@/features/ascend/portal/PortalPages";
import { getPortalClient } from "@/server/client-plan";

export const metadata = { title: "ASCEND · Your workouts" };

export default async function Page() {
  const { plan } = await getPortalClient();
  return plan ? <PlanPage plan={plan} now={new Date()} /> : <OlderPlan />;
}
