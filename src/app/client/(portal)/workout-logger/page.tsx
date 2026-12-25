import { getPortalClient } from "@/server/client-portal";
import WorkoutPortal from "@/features/ascend/portal/pages/WorkoutPortal";
import "./workout.css";

export const metadata = { title: "ASCEND · Workout" };

export default async function WorkoutLoggerPage() {
  await getPortalClient();
  return <WorkoutPortal />;
}
