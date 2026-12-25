import { requirePlanClient } from '@/server/client-plan';
import { body, handler, json } from '@/server/http';
import { mealAction, recordMeal } from '@/server/meals';

export const runtime = 'nodejs';

export const POST = handler(async request => {
  const client = await requirePlanClient(request);
  await recordMeal(client, mealAction.parse(await body(request)));
  return json({ ok: true });
});
