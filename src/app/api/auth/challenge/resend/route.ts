import { z } from 'zod';
import { handler, json, body, assertOrigin } from '@/server/http';
import { db } from '@/server/db';
import { CHALLENGE_TTL_MS, createAuthChallenge } from '@/server/challenges';
import { checkLoginRateLimit } from '@/server/rateLimit';
import { findCoachTicket } from '@/server/coach-login';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
  type: z.enum(['CLIENT_EMAIL_OTP', 'COACH_MFA']).default('CLIENT_EMAIL_OTP'),
});

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const data = await body(request);
  const { email, type } = schema.parse(data);
  const normalizedEmail = email.toLowerCase().trim();

  checkLoginRateLimit(normalizedEmail);

  const prisma = db();
  // Only the browser that passed the coach password step may ask for another coach code.
  if (type === 'COACH_MFA' && !(await findCoachTicket(request, normalizedEmail))) {
    return json({ error: 'SIGN_IN_AGAIN', message: 'Go back and sign in with your password to get a new code.' }, 400);
  }

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { role: true } });
  const result = type === 'CLIENT_EMAIL_OTP' && user?.role === 'COACH'
    ? { expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS), devCode: undefined }
    : await createAuthChallenge({ identifier: normalizedEmail, type });

  return json({
    ok: true,
    message: 'A new code has been sent.',
    expiresAt: result.expiresAt.toISOString(),
    ...(result.devCode ? { devCode: result.devCode } : {}),
  });
});
