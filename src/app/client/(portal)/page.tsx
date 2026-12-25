import { OlderPlan, TodayPage } from "@/features/ascend/portal/PortalPages";
import { getPortalClient } from "@/server/client-plan";

export const metadata = { title: "ASCEND · Today" };

export default async function Page() {
  const { plan, firstName } = await getPortalClient();
  return plan ? <TodayPage plan={plan} firstName={firstName} now={new Date()} /> : <OlderPlan />;
}
