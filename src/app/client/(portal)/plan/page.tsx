import { PlanPage } from "@/features/ascend/portal/PortalPages";
import { getPlanClient } from "@/server/client-plan";
import { getTrainingWeek } from "@/server/workouts";

export const metadata = { title: "ASCEND · Your workouts" };

export default async function Page() {
  const { plan, userId } = await getPlanClient();
  const now = new Date();
  return <PlanPage plan={plan} now={now} week={await getTrainingWeek(userId, now)} />;
}
