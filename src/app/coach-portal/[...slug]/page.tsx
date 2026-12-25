import CoachPortalPage from "@/features/ascend/coach/CoachPortalPage";
import { requireCoachPage } from "@/server/coach-portal";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireCoachPage();
  return <CoachPortalPage />;
}
