import { z } from 'zod';
import { requirePlanClient } from '@/server/client-plan';
import { body, handler, json } from '@/server/http';
import { addWeighIn, removeWeighIn, weighInInput } from '@/server/progress';

export const runtime = 'nodejs';

export const POST = handler(async request => {
  const { userId } = await requirePlanClient(request);
  await addWeighIn(userId, weighInInput.parse(await body(request)));
  return json({ ok: true });
});

export const DELETE = handler(async request => {
  const { userId } = await requirePlanClient(request);
  await removeWeighIn(userId, z.object({ id: z.string().min(1).max(64) }).parse(await body(request)).id);
  return json({ ok: true });
});
