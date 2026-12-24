import 'dotenv/config';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { db } from '../src/server/db';

/**
 * Sets up a new database, or brings an existing one (such as local XAMPP) up to date.
 * Shows the planned changes by default. Pass --apply to make them.
 * Stops without changing anything if a change could remove or alter existing data.
 */
const apply = process.argv.includes('--apply');
const MIGRATIONS = 'prisma/migrations';
const BASELINE = '202612240001_baseline';

// Only statements that add structure, or swap a foreign key rule, are applied to an existing database.
const SAFE = [
  /^CREATE TABLE /i,
  /^CREATE (UNIQUE )?INDEX /i,
  /^ALTER TABLE `\w+` DROP FOREIGN KEY `\w+`$/i,
  /^ALTER TABLE `\w+` ADD CONSTRAINT `\w+` FOREIGN KEY /i,
  /^ALTER TABLE `\w+` ADD COLUMN (?!.*\b(DROP|MODIFY|CHANGE|RENAME)\b)/is,
];

function prisma(...args: string[]) {
  execFileSync('npx', ['prisma', ...args], { stdio: 'inherit' });
}

function pendingChanges() {
  const result = spawnSync('npx', [
    'prisma', 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--script', '--exit-code',
  ], { encoding: 'utf8' });
  if (result.status !== 0 && result.status !== 2) throw new Error(result.stderr || 'Could not compare the database.');
  if (result.status === 0) return [];
  return result.stdout
    .split(/;\s*(?:\n|$)/)
    .map(statement => statement.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

async function inspect() {
  const client = db();
  const tables = await client.$queryRaw<{ name: string }[]>`
    SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()`;
  const names = tables.map(table => table.name);
  const applied = names.includes('_prisma_migrations')
    ? await client.$queryRaw<{ name: string }[]>`
        SELECT migration_name AS name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
    : [];
  return {
    empty: names.every(name => name === '_prisma_migrations'),
    managed: applied.some(migration => migration.name === BASELINE),
  };
}

async function main() {
  const { empty, managed } = await inspect();

  if (empty || managed) {
    if (!apply) {
      console.log(empty
        ? 'The database is empty. Run "npm run db:setup -- --apply" to create every table.'
        : 'This database is already set up. Run "npm run db:setup -- --apply" to add any newer changes.');
      return;
    }
    prisma('migrate', 'deploy');
    return;
  }

  const changes = pendingChanges();
  const unsafe = changes.filter(statement => !SAFE.some(pattern => pattern.test(statement)));
  console.log(changes.length ? `Planned changes:\n\n${changes.join(';\n\n')};\n` : 'The tables already match.');

  if (unsafe.length) {
    console.error(`Stopped. Nothing was changed, because these could affect existing data:\n\n${unsafe.join(';\n\n')};`);
    process.exitCode = 1;
    return;
  }
  if (!apply) {
    console.log('Nothing was changed. Back up the database, then run "npm run db:setup -- --apply".');
    return;
  }

  if (changes.length) {
    const folder = mkdtempSync(join(tmpdir(), 'ascend-db-'));
    try {
      const file = join(folder, 'changes.sql');
      writeFileSync(file, `${changes.join(';\n')};\n`);
      prisma('db', 'execute', '--file', file);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }
  // The tables now match, so record the migrations as done instead of running them again.
  const migrations = readdirSync(MIGRATIONS, { withFileTypes: true }).filter(entry => entry.isDirectory());
  for (const { name } of migrations) prisma('migrate', 'resolve', '--applied', name);
  console.log('The existing database is up to date and its data was kept.');
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db().$disconnect();
}
