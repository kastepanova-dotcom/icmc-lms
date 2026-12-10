import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sqliteFile = process.env.SQLITE_FILE || path.join(root, 'data', 'lms.db');
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL не задан. Пример: postgres://icmc:password@localhost:5432/icmc_lms');
  process.exit(1);
}
if (!fs.existsSync(sqliteFile)) {
  console.error(`SQLite-файл не найден: ${sqliteFile}`);
  process.exit(1);
}

let pg;
try {
  pg = await import('pg');
} catch {
  console.error('Не установлен пакет pg. Выполните: npm install pg');
  process.exit(1);
}
const { Client } = pg.default || pg;

const sqlite = new DatabaseSync(sqliteFile, { readOnly: true });
const schemaSql = fs
  .readFileSync(path.join(root, 'deploy', 'postgres', 'schema.sql'), 'utf8')
  .replace(/^\s*BEGIN;\s*$/gim, '')
  .replace(/^\s*COMMIT;\s*$/gim, '');

const tables = [
  'achievements',
  'users',
  'login_log',
  'programs',
  'courses',
  'program_courses',
  'course_experts',
  'modules',
  'lessons',
  'cohorts',
  'cohort_students',
  'enrollments',
  'lesson_progress',
  'submissions',
  'test_attempts',
  'transactions',
  'certificates',
  'documents',
  'files',
  'payments',
  'chats',
  'networking_swipes',
  'networking_matches',
  'chat_members',
  'messages',
  'notifications',
  'events',
  'audit_log',
  'user_achievements'
];

const serialTables = [
  'users', 'login_log', 'programs', 'courses', 'modules', 'lessons', 'cohorts',
  'enrollments', 'lesson_progress', 'submissions', 'test_attempts', 'transactions',
  'certificates', 'documents', 'files', 'payments', 'chats', 'networking_swipes', 'networking_matches', 'messages',
  'notifications', 'events', 'audit_log'
];

const client = new Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query(schemaSql);
  await client.query(`TRUNCATE ${tables.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`);

  for (const table of tables) {
    const exists = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
    if (!exists) {
      console.log(`skip ${table}: нет в SQLite`);
      continue;
    }
    const rows = sqlite.prepare(`SELECT * FROM "${table}"`).all();
    if (!rows.length) {
      console.log(`skip ${table}: 0 строк`);
      continue;
    }
    const columns = Object.keys(rows[0]);
    const quotedCols = columns.map((c) => `"${c}"`).join(', ');
    for (const row of rows) {
      const values = columns.map((c) => row[c]);
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
      await client.query(`INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders})`, values);
    }
    console.log(`${table}: ${rows.length}`);
  }

  for (const table of serialTables) {
    const exists = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
    if (!exists) continue;
    const max = sqlite.prepare(`SELECT COALESCE(MAX(id),0) AS max FROM "${table}"`).get().max;
    if (max > 0) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence($1, 'id'), $2)`,
        [table, max]
      );
    }
  }
  await client.query('COMMIT');
  console.log('\nМиграция завершена. Файлы из data/uploads нужно перенести в S3 или на диск приложения отдельно.');
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Ошибка миграции:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
  sqlite.close();
}
