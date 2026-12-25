import { z } from 'zod';
import { handler, json, body, assertOrigin } from '@/server/http';
import { db } from '@/server/db';
import { CHALLENGE_TTL_MS, createAuthChallenge } from '@/server/challenges';
import { checkLoginRateLimit } from '@/server/rateLimit';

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
  if (type === 'COACH_MFA') {
    // A coach code may only replace one that the password step just issued. Otherwise anyone
    // could skip the coach password by asking for a code here.
    const issued = await prisma.authChallenge.findFirst({
      where: { identifier: normalizedEmail, challengeType: type, consumedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!issued) {
      return json({ error: 'SIGN_IN_AGAIN', message: 'Go back and sign in with your password to get a new code.' }, 400);
    }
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
