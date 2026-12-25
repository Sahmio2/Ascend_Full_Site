import { requirePlanClient } from '@/server/client-plan';
import { body, handler, json } from '@/server/http';
import { changeWorkout, getWorkoutData, workoutAction } from '@/server/workouts';

export const runtime = 'nodejs';

export const GET = handler(async request => json(await getWorkoutData((await requirePlanClient(request)).userId)));

export const POST = handler(async request => {
  const client = await requirePlanClient(request);
  return json(await changeWorkout(client, workoutAction.parse(await body(request))));
});
