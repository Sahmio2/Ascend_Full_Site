import { requireCoach } from '@/server/auth';
import { assertOrigin, body, dynamicHandler, json } from '@/server/http';
import { publishPlan, publishPlanSchema } from '@/server/plans';

export const runtime = 'nodejs';

export const POST = dynamicHandler(async (request, context) => {
  assertOrigin(request);
  await requireCoach(request);
  const { id } = await context.params;
  const input = publishPlanSchema.parse(await body(request));
  return json({ ok: true, plans: await publishPlan(id, input) });
});
