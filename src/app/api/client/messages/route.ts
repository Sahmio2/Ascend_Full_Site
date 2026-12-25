import { requirePlanClient } from '@/server/client-plan';
import { body, handler, json } from '@/server/http';
import { messageInput, sendMessage } from '@/server/activity';

export const runtime = 'nodejs';

export const POST = handler(async request => {
  const { userId } = await requirePlanClient(request);
  await sendMessage(userId, messageInput.parse(await body(request, 16 * 1024)));
  return json({ ok: true });
});
