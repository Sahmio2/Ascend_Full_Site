import { z } from 'zod';
import { db } from '@/server/db';
import { handler, json, body, assertOrigin } from '@/server/http';
import { createAuthChallenge } from '@/server/challenges';
import { requireUser } from '@/server/auth';
import { assertClientLogin } from '@/server/coach-login';
import { assertOldEnough, registrationAnswers } from '@/server/registration';

export const runtime = 'nodejs';

const screeningSchema = registrationAnswers.extend({
  email: z.string().email('Valid email address is required'),
});

/**
 * Checks registration answers and emails a code. Nothing is saved here, because the sender has not
 * proved they own the address: /api/auth/client/verify saves the answers together with the code.
 */
export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const { email, ...answers } = screeningSchema.parse(await body(request));
  const normalizedEmail = email.toLowerCase().trim();
  assertOldEnough(answers);
  assertClientLogin(await db().user.findUnique({ where: { email: normalizedEmail }, select: { role: true } }));

  const challenge = await createAuthChallenge({
    identifier: normalizedEmail,
    type: 'CLIENT_EMAIL_OTP',
  });

  return json({
    ok: true,
    ...(challenge.devCode ? { devCode: challenge.devCode } : {}),
  });
});

export const GET = handler(async (request: Request) => {
  const userId = await requireUser(request);
  const prisma = db();
  const screening = await prisma.registrantScreening.findUnique({
    where: { userId },
  });

  return json({
    ok: true,
    screening,
  });
});
