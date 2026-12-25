import { ApiError } from './http';
import type { ChallengeType } from '../generated/prisma/client';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 10_000;

interface LoginCodeEmail {
  to: string;
  code: string;
  type: ChallengeType;
  /** Stable per challenge, so a repeated request cannot send the same code twice. */
  challengeId: string;
}

function loginCodeContent(code: string, type: ChallengeType) {
  const purpose = type === 'COACH_MFA' ? 'finish signing in to Coach Studio' : 'continue to your ASCEND account';
  const ignore = type === 'COACH_MFA'
    ? 'If you did not just enter your password, change it now: someone else may know it.'
    : 'If you did not request this code, you can ignore this email.';
  return {
    subject: 'Your ASCEND sign-in code',
    text: `Your ASCEND sign-in code is ${code}\n\nEnter it to ${purpose}. It expires in 10 minutes and works once.\n\n${ignore}\nNever share this code with anyone.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1c2124">
<p style="font-size:18px;letter-spacing:4px;margin:0 0 24px">ASCEND</p>
<p>Enter this code to ${purpose}:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0">${code}</p>
<p>It expires in 10 minutes and works once.</p>
<p style="color:#5c6266;font-size:14px">${ignore} Never share this code with anyone.</p>
</div>`,
  };
}

/** Sends a sign-in code through Resend. Throws when the email was not accepted for delivery. */
export async function sendLoginCode({ to, code, type, challengeId }: LoginCodeEmail): Promise<void> {
  if (process.env.NODE_ENV === 'test') return;

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) console.log(`[AUTH CHALLENGE] ${type} code for ${to}: ${code}`);

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    if (!isProduction) return; // Local development reads the code from the terminal.
    console.error('[EMAIL] RESEND_API_KEY and EMAIL_FROM must both be set to send sign-in codes.');
    throw new ApiError(503, 'EMAIL_DELIVERY_FAILED');
  }

  let failure: string;
  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `login-code/${challengeId}`,
      },
      body: JSON.stringify({ from, to: [to], ...loginCodeContent(code, type) }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (response.ok) return;
    const details = (await response.json().catch(() => null)) as { name?: unknown } | null;
    failure = `HTTP ${response.status} ${typeof details?.name === 'string' ? details.name : ''}`.trim();
  } catch (error) {
    failure = error instanceof Error ? error.name : 'request failed';
  }
  // Never log the recipient or the code here.
  console.error(`[EMAIL] Resend did not accept a sign-in code: ${failure}`);
  throw new ApiError(503, 'EMAIL_DELIVERY_FAILED');
}
