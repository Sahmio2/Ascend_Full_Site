import { z } from 'zod';
import { db } from '@/server/db';
import { handler, json, body, assertOrigin } from '@/server/http';
import { verifyAuthChallenge } from '@/server/challenges';
import { issueUserSession, getAccountSnapshot } from '@/server/auth';
import { resetLoginRateLimit } from '@/server/rateLimit';
import { assertClientLogin } from '@/server/coach-login';
import { assertOldEnough, registrationAnswers, saveRegistration } from '@/server/registration';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
  code: z.string().min(6).max(6),
  registration: registrationAnswers.optional(),
});

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const data = await body(request);
  const { email, code, registration } = schema.parse(data);
  if (registration) assertOldEnough(registration);
  const normalizedEmail = email.toLowerCase().trim();

  // Verify challenge
  await verifyAuthChallenge({
    identifier: normalizedEmail,
    code,
    type: 'CLIENT_EMAIL_OTP',
  });

  const prisma = db();

  // Find or create single user record
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  assertClientLogin(existing);

  // The code proved ownership of this address, so its registration answers can now be saved
  const user = await prisma.$transaction(async (tx) => {
    const account = existing ?? await tx.user.create({
      data: {
        email: normalizedEmail,
        role: 'CLIENT',
      },
    });
    if (registration) await saveRegistration(tx, account.id, registration);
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
