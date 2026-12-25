import { db } from '@/server/db';
import { handler, json, body, assertOrigin } from '@/server/http';
import { createAuthChallenge } from '@/server/challenges';
import { requireUser } from '@/server/auth';
import { checkLoginRateLimit } from '@/server/rateLimit';
import { evaluateEligibility, savePendingRegistration, screeningSchema } from '@/server/registration';

export const runtime = 'nodejs';

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const { email, ...answers } = screeningSchema.parse(await body(request));
  const normalizedEmail = email.toLowerCase().trim();

  const eligibility = evaluateEligibility(answers);
  if (eligibility === 'UNDER_16') {
    return json(
      {
        ok: false,
        eligibility,
        error: 'ASCEND accepts athletes aged 16 and above. No account has been created.',
      },
      403
    );
  }

  checkLoginRateLimit(normalizedEmail);
  const coach = await db().user.findUnique({ where: { email: normalizedEmail }, select: { role: true } });

  // Nothing is saved to an account until the code sent to this address is verified.
  const challenge = coach?.role === 'COACH'
    ? null
    : await createAuthChallenge({ identifier: normalizedEmail, type: 'CLIENT_EMAIL_OTP' });
  const registrationToken = await savePendingRegistration(normalizedEmail, answers);

  return json({
    ok: true,
    eligibility,
    email: normalizedEmail,
    registrationToken,
    ...(challenge?.devCode ? { devCode: challenge.devCode } : {}),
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
