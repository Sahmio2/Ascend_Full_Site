import { ApiError } from './http';
import { isProductionRuntime } from './runtime';
import type { ChallengeType } from '../generated/prisma/client';

const ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

function emailSettings() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  return apiKey && from ? { apiKey, from } : null;
}

export function assertEmailConfigured() {
  if (isProductionRuntime() && !emailSettings()) {
    console.error('[EMAIL] Set RESEND_API_KEY and EMAIL_FROM to send sign-in codes.');
    throw new ApiError(503, 'EMAIL_NOT_CONFIGURED');
  }
}

/** Without email settings, local development relies on the code printed in the terminal. */
export async function sendSignInCode({ to, code, type, idempotencyKey }: {
  to: string;
  code: string;
  type: ChallengeType;
  idempotencyKey: string;
}) {
  const settings = emailSettings();
  if (!settings || process.env.NODE_ENV === 'test') return;

  const warning = type === 'COACH_MFA'
    ? 'If you did not just enter your password, change it now: someone else may know it.'
    : 'If you did not ask for this code, you can ignore this email.';
  const purpose = type === 'COACH_MFA' ? 'coach sign-in' : 'sign-in';
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.apiKey}`,
      'Content-Type': 'application/json',
      'User-Agent': 'ascend-web/1.0',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      from: settings.from,
      to: [to],
      subject: `Your ASCEND ${purpose} code`,
      text: `Your ASCEND ${purpose} code is ${code}.\n\nIt works once and expires in 10 minutes. Do not share it.\n\n${warning}`,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
}
