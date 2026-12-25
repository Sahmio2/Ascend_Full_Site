import { requireCoach } from '@/server/auth';
import { assertOrigin, body, dynamicHandler, json } from '@/server/http';
import { savePlan, savePlanSchema } from '@/server/plans';

export const runtime = 'nodejs';

export const PUT = dynamicHandler(async (request, context) => {
  assertOrigin(request);
  await requireCoach(request);
  const { id } = await context.params;
  const input = savePlanSchema.parse(await body(request, 256 * 1024));
  return json({ ok: true, plans: await savePlan(id, input) });
});
