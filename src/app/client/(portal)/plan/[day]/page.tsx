import { redirect } from "next/navigation";
import WorkoutPortal from "@/features/ascend/portal/WorkoutPortal";
import { findDay, prescription } from "@/features/ascend/portal/view";
import { workoutFrom } from "@/features/ascend/portal/workout";
import { getPlanClient } from "@/server/client-plan";
import { getWorkoutData } from "@/server/workouts";

export const metadata = { title: "ASCEND · Workout" };

export default async function Page({ params }: { params: Promise<{ day: string }> }) {
  const { plan, programmeId, userId } = await getPlanClient();
  const day = findDay(plan.training, (await params).day);
  if (!day) redirect("/client/plan");
  return <WorkoutPortal key={`${programmeId}:${day.day}`} workout={workoutFrom(day)} programmeId={programmeId} day={day.day}
    details={day.exercises.map(prescription)} initial={await getWorkoutData(userId)} />;
}
