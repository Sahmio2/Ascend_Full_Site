import { OlderPlan, TodayPage } from "@/features/ascend/portal/PortalPages";
import { mealForNow } from "@/features/ascend/portal/view";
import { getPortalClient } from "@/server/client-plan";
import { getMealDay } from "@/server/meals";
import { getTrainingWeek } from "@/server/workouts";

export const metadata = { title: "ASCEND · Today" };

export default async function Page() {
  const client = await getPortalClient();
  const { plan, firstName, userId } = client;
  if (!plan) return <OlderPlan />;
  const now = new Date();
  const [week, { meals }] = await Promise.all([getTrainingWeek(userId, now), getMealDay({ ...client, plan }, undefined, now)]);
  // Recorded meals are passed over, so this is always one still to record.
  const meal = mealForNow(meals.map(item => item.status ? { ...item, foods: [] } : item), now);
  return <TodayPage plan={plan} firstName={firstName} now={now} week={week} meal={meal} />;
}
