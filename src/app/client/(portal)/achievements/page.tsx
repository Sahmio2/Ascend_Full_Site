import { AchievementsPage } from "@/features/ascend/portal/ProgressPages";
import { getPlanClient } from "@/server/client-plan";
import { getAchievements } from "@/server/progress";

export const metadata = { title: "ASCEND · Achievements" };

type Search = Promise<{ group?: string | string[]; show?: string | string[] }>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const data = await getAchievements((await getPlanClient()).userId);
  const { group, show } = await searchParams;
  return <AchievementsPage data={data} group={data.groups.find(item => item.id === group)} earnedOnly={show === "earned"} />;
}
