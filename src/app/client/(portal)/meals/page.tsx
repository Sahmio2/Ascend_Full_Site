import { MealsPage, OlderPlan } from "@/features/ascend/portal/PortalPages";
import { getPortalClient } from "@/server/client-plan";

export const metadata = { title: "ASCEND · Your meals" };

export default async function Page() {
  const { plan } = await getPortalClient();
  return plan ? <MealsPage plan={plan} /> : <OlderPlan />;
}
