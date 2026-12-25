import { z } from 'zod';
import { requirePlanClient } from '@/server/client-plan';
import { body, handler, json } from '@/server/http';
import { addFoods, foodsInput, removeFood } from '@/server/meals';

export const runtime = 'nodejs';

export const POST = handler(async request => {
  const client = await requirePlanClient(request);
  await addFoods(client, foodsInput.parse(await body(request)));
  return json({ ok: true });
});

export const DELETE = handler(async request => {
  const client = await requirePlanClient(request);
  await removeFood(client, z.object({ id: z.string().min(1).max(64) }).parse(await body(request)).id);
  return json({ ok: true });
});
