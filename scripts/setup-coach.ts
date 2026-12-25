import 'dotenv/config';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { db } from '../src/server/db';
import { provisionCoach } from '../src/server/coach-account';

// The password is typed at a hidden prompt, so it never lands in shell history or process lists.
// One prompt stays open for every question: closing it in between would let the terminal echo typing.
function askHidden(questions: string[]): Promise<string[]> {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  const answers: string[] = [];
  return new Promise((resolve, reject) => {
    prompt.on('SIGINT', () => { prompt.close(); process.stdout.write('\n'); reject(new Error('Cancelled.')); });
    prompt.on('line', (answer) => {
      answers.push(answer);
      process.stdout.write('\n');
      if (answers.length < questions.length) process.stdout.write(questions[answers.length]);
      else { prompt.close(); resolve(answers); }
    });
    process.stdout.write(questions[0]);
  });
}

const args = process.argv.slice(2);
const email = args.find((arg) => !arg.startsWith('--'));

try {
  if (!email) throw new Error('Usage: npm run coach:setup -- <email> [--promote]');
  if (!process.stdin.isTTY) throw new Error('Run this in an interactive terminal.');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  console.log(`Database host: ${new URL(process.env.DATABASE_URL).hostname}`);

  const [password, repeated] = await askHidden(['New coach password: ', 'Repeat the password: ']);
  if (password !== repeated) throw new Error('The passwords do not match.');
  const coach = await provisionCoach({ email, password, promote: args.includes('--promote') });
  console.log(`${coach.created ? 'Created' : 'Updated'} coach account ${coach.email}. Earlier sessions were signed out.`);
  await db().$disconnect();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
