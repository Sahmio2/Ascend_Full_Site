import { z } from 'zod';
import { handler, json, body, assertOrigin } from '@/server/http';
import { db } from '@/server/db';
import { CHALLENGE_TTL_MS, createAuthChallenge } from '@/server/challenges';
import { checkLoginRateLimit } from '@/server/rateLimit';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
});

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const data = await body(request);
  const { email } = schema.parse(data);
  const normalizedEmail = email.toLowerCase().trim();

  checkLoginRateLimit(normalizedEmail);

  const user = await db().user.findUnique({ where: { email: normalizedEmail }, select: { role: true } });
  const result = user?.role === 'COACH'
    ? { expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS), devCode: undefined }
    : await createAuthChallenge({ identifier: normalizedEmail, type: 'CLIENT_EMAIL_OTP' });

  return json({
    ok: true,
    message: 'A new code has been sent.',
    expiresAt: result.expiresAt.toISOString(),
    ...(result.devCode ? { devCode: result.devCode } : {}),
  });
});
