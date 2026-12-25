import { z } from 'zod';
import { db } from '@/server/db';
import { ApiError, handler, json, body, assertOrigin } from '@/server/http';
import { verifyAuthChallenge } from '@/server/challenges';
import { issueUserSession, getAccountSnapshot } from '@/server/auth';
import { resetLoginRateLimit } from '@/server/rateLimit';
import { applyPendingRegistration } from '@/server/registration';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
  code: z.string().min(6).max(6),
  registrationToken: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const data = await body(request);
  const { email, code, registrationToken } = schema.parse(data);
  const normalizedEmail = email.toLowerCase().trim();

  // Verify challenge
  await verifyAuthChallenge({
    identifier: normalizedEmail,
    code,
    type: 'CLIENT_EMAIL_OTP',
  });

  const prisma = db();

  const user = await prisma.$transaction(async (tx) => {
    const account = await tx.user.upsert({
      where: { email: normalizedEmail },
      create: { email: normalizedEmail, role: 'CLIENT' },
      update: {},
    });
    // Coaches must use the coach sign-in, which also needs a password.
    if (account.role === 'COACH') throw new ApiError(403, 'COACH_SIGN_IN_REQUIRED');
    if (registrationToken) {
      await applyPendingRegistration(tx, { token: registrationToken, email: normalizedEmail, userId: account.id });
    }
    return account;
  });

  // Issue server session and get authoritative state
  const session = await issueUserSession(user.id);
  const snapshot = await getAccountSnapshot(user.id);
  resetLoginRateLimit(normalizedEmail);

  const response = json({
    ok: true,
    userId: user.id,
    email: user.email,
    nextPath: snapshot.statusActionPath,
    snapshot,
  });

  response.headers.set('Set-Cookie', session.cookieHeader);
  return response;
});
