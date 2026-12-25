import { after } from 'next/server';
import { z } from 'zod';
import { db } from '@/server/db';
import { handler, json, body, assertOrigin } from '@/server/http';
import { createAuthChallenge } from '@/server/challenges';
import { checkLoginRateLimit } from '@/server/rateLimit';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
});

async function afterResponse(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    await task(); // Outside a Next.js request, such as in tests.
  }
}

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const data = await body(request);
  const { email } = schema.parse(data);
  const normalizedEmail = email.toLowerCase().trim();

  checkLoginRateLimit(normalizedEmail);

  const prisma = db();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  // Send after responding, so neither timing nor a delivery error reveals whether the account exists.
  if (user?.role === 'CLIENT') {
    await afterResponse(async () => {
      try {
        await createAuthChallenge({ identifier: normalizedEmail, type: 'CLIENT_EMAIL_OTP' });
      } catch (error) {
        console.error('[RECOVER] Code not sent:', error instanceof Error ? error.message : 'unknown error');
      }
    });
  }

  return json({
    ok: true,
    nextPath: '/verify-email',
    message: 'If an account is associated with this email, a sign-in code has been sent.',
  });
});
