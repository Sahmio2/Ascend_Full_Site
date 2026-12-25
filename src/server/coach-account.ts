import { db } from './db';
import { hashPassword } from './passwords';

export const MIN_COACH_PASSWORD_LENGTH = 12;

/** Creates the coach account or resets its password, and signs out every existing session for it. */
export async function provisionCoach({ email, password, promote = false }: {
  email: string; password: string; promote?: boolean;
}) {
  const normalized = email.toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('Enter a valid email address.');
  if (password.length < MIN_COACH_PASSWORD_LENGTH) {
    throw new Error(`Use a password of at least ${MIN_COACH_PASSWORD_LENGTH} characters.`);
  }

  const passwordHash = await hashPassword(password);
  return db().$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email: normalized } });
    if (existing?.role === 'CLIENT' && !promote) {
      throw new Error('This email belongs to a client. Add --promote to turn it into a coach account.');
    }
    const user = await tx.user.upsert({
      where: { email: normalized },
      update: { passwordHash, role: 'COACH' },
      create: { email: normalized, passwordHash, role: 'COACH' },
    });
    await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    return { id: user.id, email: user.email, created: !existing };
  });
}
