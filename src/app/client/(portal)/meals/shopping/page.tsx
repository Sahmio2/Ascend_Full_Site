import { ShoppingPage } from "@/features/ascend/portal/MealPages";
import { dayKey, weekOf } from "@/features/ascend/portal/view";
import { getPlanClient } from "@/server/client-plan";
import { weekOfFood } from "@/server/meals";

export const metadata = { title: "ASCEND · Shopping list" };

export default async function Page() {
  const { plan, programmeId } = await getPlanClient();
  return <ShoppingPage items={weekOfFood(plan.nutrition)} storageKey={`ascend-shopping-${programmeId}-${dayKey(weekOf(new Date()).dates[0])}`} />;
}
