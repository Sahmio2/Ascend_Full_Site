import { changeActivity, coachAction } from '@/server/activity';
import { requireCoach } from '@/server/auth';
import { assertOrigin, body, dynamicHandler, json } from '@/server/http';

export const runtime = 'nodejs';

export const POST = dynamicHandler(async (request, context) => {
  assertOrigin(request);
  const coach = await requireCoach(request);
  const { id } = await context.params;
  await changeActivity(id, coach, coachAction.parse(await body(request, 32 * 1024)));
  return json({ ok: true });
});
