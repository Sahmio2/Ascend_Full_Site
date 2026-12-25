import { requireCoach } from '@/server/auth';
import { assertOrigin, body, dynamicHandler, json } from '@/server/http';
import { reportReviewSchema, reviewReport } from '@/server/workouts';

export const runtime = 'nodejs';

export const POST = dynamicHandler(async (request, context) => {
  assertOrigin(request);
  const { user } = await requireCoach(request);
  const { id } = await context.params;
  const input = reportReviewSchema.parse(await body(request, 32 * 1024));
  return json({ ok: true, reports: await reviewReport(id, user, input) });
});
