import { requireUser, getAccountSnapshot } from '@/server/auth';
import { handler, json } from '@/server/http';

export const runtime = 'nodejs';

export const GET = handler(async (request: Request) => {
  const snapshot = await getAccountSnapshot(await requireUser(request));
  return json({ ok: true, snapshot });
});
