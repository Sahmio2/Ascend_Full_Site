import { requireCoach } from '@/server/auth';
import { holdReviewSchema, reviewHold } from '@/server/holds';
import { assertOrigin, body, dynamicHandler, json } from '@/server/http';

export const runtime = 'nodejs';

export const POST = dynamicHandler(async (request, context) => {
  assertOrigin(request);
  const { user } = await requireCoach(request);
  const { id } = await context.params;
  const input = holdReviewSchema.parse(await body(request, 32 * 1024));
  return json({ ok: true, ...(await reviewHold(id, user, input)) });
});
