import { getPortalClient } from "@/server/client-portal";
import WorkoutPortal from "@/features/ascend/portal/pages/WorkoutPortal";
import "./workout.css";

export const metadata = { title: "ASCEND · Workout logger" };

export default async function WorkoutLoggerPage() {
  const client = await getPortalClient();
  return <WorkoutPortal firstName={client.firstName} />;
}
