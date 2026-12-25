import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { db } from '../src/server/db';
import { hashPassword } from '../src/server/passwords';

// Creates the coach account, or changes its password. The password is asked for so it stays out of the shell history.
const email = process.argv[2]?.toLowerCase().trim();
if (!email?.includes('@')) {
  console.error('Usage: npm run coach:set -- coach@example.com');
  process.exit(1);
}

try {
  const existing = await db().user.findUnique({ where: { email }, select: { role: true } });
  if (existing?.role === 'CLIENT') throw new Error(`${email} is a client account. Use a different email address for the coach.`);

  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const password = await prompt.question('Coach password (at least 12 characters, shown as you type): ');
  prompt.close();
  if (password.length < 12) throw new Error('The password needs at least 12 characters.');

  const passwordHash = await hashPassword(password);
  // The old password may be known to someone else, so changing it also signs out every session.
  await db().user.upsert({
    where: { email },
    create: { email, role: 'COACH', passwordHash },
    update: { passwordHash, sessions: { updateMany: { where: { revokedAt: null }, data: { revokedAt: new Date() } } } },
  });
  console.log(existing ? `Password changed for ${email}.` : `Coach account created for ${email}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'The coach account was not saved.');
  process.exitCode = 1;
} finally {
  await db().$disconnect();
}
