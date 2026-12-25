import { createHash, randomBytes } from 'node:crypto';
import { db } from './db';
import { ApiError } from './http';

/**
 * Proof that this browser passed the coach password step. Without it, a coach code can be neither
 * requested nor redeemed. Stored beside the code challenges, under an identifier no email can match.
 */
const COOKIE = 'ascend_coach_login';
const TICKET_MINUTES = 30;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const normalize = (email: string) => email.toLowerCase().trim();
const ticketIdentifier = (token: string) => `coach-password-step:${sha256(token)}`;

function cookie(value: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/api/auth; HttpOnly; SameSite=Strict${secure}; Max-Age=${maxAge}`;
}

/** Call only after the coach's password has been verified. Returns the Set-Cookie value. */
export async function issueCoachTicket(email: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await db().authChallenge.create({
    data: {
      identifier: ticketIdentifier(token),
      codeHash: sha256(normalize(email)),
      challengeType: 'COACH_MFA',
      expiresAt: new Date(Date.now() + TICKET_MINUTES * 60_000),
    },
  });
  return cookie(token, TICKET_MINUTES * 60);
}

export async function requireCoachTicket(request: Request, email: string): Promise<string> {
  const token = (request.headers.get('cookie') || '').match(/(?:^|;\s*)ascend_coach_login=([a-f0-9]{64})(?:;|$)/)?.[1];
  const ticket = token && await db().authChallenge.findFirst({
    where: {
      identifier: ticketIdentifier(token),
      codeHash: sha256(normalize(email)),
      challengeType: 'COACH_MFA',
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
  if (!ticket) throw new ApiError(401, 'COACH_PASSWORD_REQUIRED');
  return ticket.id;
}

/** Ends the password step. Returns the Set-Cookie value that clears the browser's ticket. */
export async function consumeCoachTicket(ticketId: string): Promise<string> {
  const used = await db().authChallenge.updateMany({
    where: { id: ticketId, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  if (!used.count) throw new ApiError(401, 'COACH_PASSWORD_REQUIRED');
  return cookie('', 0);
}

/** Coaches must use the password and code login, never a client login. */
export function assertClientLogin(user: { role: string } | null) {
  if (user?.role === 'COACH') throw new ApiError(403, 'COACH_LOGIN_REQUIRED');
}
