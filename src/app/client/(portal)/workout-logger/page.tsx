import { getPortalClient } from "@/server/client-portal";
import WorkoutPortal from "@/features/ascend/portal/pages/WorkoutPortal";
import "./workout.css";

export const metadata = { title: "ASCEND · Workout" };

export default async function WorkoutLoggerPage({ searchParams }: { searchParams: Promise<{ workout?: string | string[] }> }) {
  await getPortalClient();
  const { workout } = await searchParams;
  return <WorkoutPortal initialWorkout={typeof workout === "string" ? workout : ""} />;
}
