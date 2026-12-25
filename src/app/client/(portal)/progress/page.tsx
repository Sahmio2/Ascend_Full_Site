import { ProgressPage } from "@/features/ascend/portal/ProgressPages";
import { getPlanClient } from "@/server/client-plan";
import { getProgress } from "@/server/progress";

export const metadata = { title: "ASCEND · Progress" };

export default async function Page() {
  return <ProgressPage progress={await getProgress((await getPlanClient()).userId)} />;
}
