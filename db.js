import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.ICMC_DATA_DIR || path.join(process.env.LOCALAPPDATA || process.env.HOME || __dirname, 'ICMC-LMS');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'lms.db');
export const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = DELETE;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  phone TEXT,
  company TEXT,
  position TEXT,
  city TEXT,
  bio TEXT,
  avatar_hue INTEGER NOT NULL DEFAULT 265,
  credits INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  last_activity TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  block_reason TEXT,
  email_verified INTEGER NOT NULL DEFAULT 1,
  hide_leaderboard INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  email TEXT,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  price INTEGER NOT NULL DEFAULT 0,
  hours REAL,
  color TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  category TEXT,
  level TEXT,
  price INTEGER NOT NULL DEFAULT 0,
  cashback_pct INTEGER NOT NULL DEFAULT 20,
  hours REAL,
  color TEXT,
  icon TEXT,
  tags TEXT,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'published',
  sequential INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS program_courses (
  program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  sort INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (program_id, course_id)
);

CREATE TABLE IF NOT EXISTS modules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text',
  summary TEXT,
  duration INTEGER NOT NULL DEFAULT 10,
  content TEXT NOT NULL DEFAULT '[]',
  video_url TEXT,
  transcript TEXT,
  test TEXT,
  assignment TEXT,
  deadline TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  is_free INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cohorts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  start_date TEXT,
  end_date TEXT,
  curator_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cohort_students (
  cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_at TEXT NOT NULL,
  PRIMARY KEY (cohort_id, user_id)
);

CREATE TABLE IF NOT EXISTS enrollments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  program_id INTEGER REFERENCES programs(id) ON DELETE CASCADE,
  cohort_id INTEGER REFERENCES cohorts(id) ON DELETE SET NULL,
  price_paid INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  grade INTEGER,
  progress INTEGER NOT NULL DEFAULT 0,
  purchased_at TEXT NOT NULL,
  completed_at TEXT,
  cashback_paid INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollment_course ON enrollments(user_id, course_id) WHERE course_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollment_program ON enrollments(user_id, program_id) WHERE program_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS lesson_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  score INTEGER,
  completed_at TEXT NOT NULL,
  UNIQUE(user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  file_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  grade INTEGER,
  feedback TEXT,
  attempt INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by INTEGER
);

CREATE TABLE IF NOT EXISTS test_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  answers TEXT NOT NULL,
  score INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  balance_after INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS achievements (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_achievements (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES achievements(code) ON DELETE CASCADE,
  unlocked_at TEXT NOT NULL,
  PRIMARY KEY (user_id, code)
);

CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  program_id INTEGER REFERENCES programs(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'certificate',
  number TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  grade INTEGER,
  issued_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  number TEXT UNIQUE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  sign_code TEXT,
  signed_at TEXT,
  sign_ip TEXT,
  sign_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admission_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  uploaded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admission_documents_user ON admission_documents(user_id);

CREATE TABLE IF NOT EXISTS crm_clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  manager_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'lead',
  source TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_crm_clients_manager ON crm_clients(manager_id);

CREATE TABLE IF NOT EXISTS crm_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  manager_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES crm_clients(id) ON DELETE CASCADE,
  parent_id INTEGER REFERENCES crm_documents(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  number TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'uploaded',
  file_id INTEGER REFERENCES files(id) ON DELETE SET NULL,
  signed_at TEXT,
  signed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  signature_file_id INTEGER,
  stamp_file_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_crm_documents_manager ON crm_documents(manager_id);

CREATE TABLE IF NOT EXISTS manager_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  signature_file_id INTEGER,
  stamp_file_id INTEGER,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  cohort_id INTEGER REFERENCES cohorts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_members (
  chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT,
  PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  attachment_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'info',
  link TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'webinar',
  course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  cohort_id INTEGER REFERENCES cohorts(id) ON DELETE CASCADE,
  start_at TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 60,
  join_url TEXT,
  recording_url TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  meta TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lessons_course ON lessons(course_id);
CREATE INDEX IF NOT EXISTS idx_modules_course ON modules(course_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_progress_user ON lesson_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_submissions_user ON submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_at);
CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates(user_id);
`);

// Мягкие миграции для уже существующей демо-базы
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn('users', 'totp_secret', 'TEXT');
ensureColumn('users', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'recovery_codes', 'TEXT');
ensureColumn('documents', 'edo_status', 'TEXT');
ensureColumn('documents', 'edo_id', 'TEXT');
ensureColumn('documents', 'signed_file_id', 'INTEGER');
ensureColumn('documents', 'admin_checked_at', 'TEXT');
ensureColumn('documents', 'admin_checked_by', 'INTEGER');
ensureColumn('documents', 'admin_signed_at', 'TEXT');
ensureColumn('documents', 'admin_signed_by', 'INTEGER');
ensureColumn('certificates', 'file_id', 'INTEGER');
ensureColumn('certificates', 'status', "TEXT NOT NULL DEFAULT 'issued'");
ensureColumn('certificates', 'verified_at', 'TEXT');
ensureColumn('certificates', 'verified_by', 'INTEGER');
ensureColumn('certificates', 'signed_at', 'TEXT');
ensureColumn('certificates', 'signed_by', 'INTEGER');
ensureColumn('certificates', 'comment', 'TEXT');
ensureColumn('admission_documents', 'admin_checked_at', 'TEXT');
ensureColumn('admission_documents', 'admin_checked_by', 'INTEGER');
ensureColumn('admission_documents', 'admin_signed_at', 'TEXT');
ensureColumn('admission_documents', 'admin_signed_by', 'INTEGER');
ensureColumn('crm_clients', 'program_id', 'INTEGER');

db.exec(`
CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'lesson',
  course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id INTEGER REFERENCES lessons(id) ON DELETE CASCADE,
  submission_id INTEGER REFERENCES submissions(id) ON DELETE SET NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT UNIQUE NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'robokassa',
  inv_id TEXT UNIQUE,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  description TEXT,
  raw TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_files_lesson ON files(lesson_id);
CREATE INDEX IF NOT EXISTS idx_files_submission ON files(submission_id);
CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_inv ON payments(inv_id);

CREATE TABLE IF NOT EXISTS networking_swipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL DEFAULT 'like',
  created_at TEXT NOT NULL,
  UNIQUE (from_user_id, to_user_id)
);
CREATE TABLE IF NOT EXISTS networking_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chat_id INTEGER REFERENCES chats(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_a_id, user_b_id)
);
CREATE INDEX IF NOT EXISTS idx_networking_swipes_from ON networking_swipes(from_user_id);
CREATE INDEX IF NOT EXISTS idx_networking_swipes_to ON networking_swipes(to_user_id);
CREATE INDEX IF NOT EXISTS idx_networking_matches_a ON networking_matches(user_a_id);
CREATE INDEX IF NOT EXISTS idx_networking_matches_b ON networking_matches(user_b_id);

CREATE TABLE IF NOT EXISTS course_experts (
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TEXT NOT NULL,
  PRIMARY KEY (course_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_course_experts_user ON course_experts(user_id);

CREATE TABLE IF NOT EXISTS onboarding_surveys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  program_id INTEGER REFERENCES programs(id) ON DELETE SET NULL,
  course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
  answers TEXT NOT NULL,
  segment TEXT NOT NULL,
  segment_label TEXT NOT NULL,
  recommended_courses TEXT NOT NULL DEFAULT '[]',
  personal_assignments TEXT NOT NULL DEFAULT '[]',
  general_assignment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_onboarding_segment ON onboarding_surveys(segment);
`);

export const now = () => new Date().toISOString();

export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const LEVELS = [
  { min: 0, name: 'Курсант', code: 'cadet', color: '#8FA3BF' },
  { min: 600, name: 'Исследователь', code: 'explorer', color: '#22D3EE' },
  { min: 1600, name: 'Капитан', code: 'captain', color: '#8B5CF6' },
  { min: 3200, name: 'Командор', code: 'commander', color: '#F5C451' },
  { min: 6000, name: 'Легенда', code: 'legend', color: '#FF7AC6' }
];

export function levelInfo(xp) {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i].min) idx = i;
  const current = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const span = next ? next.min - current.min : 1;
  const progress = next ? Math.min(100, Math.round(((xp - current.min) / span) * 100)) : 100;
  return {
    index: idx,
    name: current.name,
    code: current.code,
    color: current.color,
    xp,
    next: next ? next.name : null,
    nextAt: next ? next.min : null,
    progress
  };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored).split(':');
    const calc = crypto.scryptSync(String(password), salt, 64);
    const known = Buffer.from(hash, 'hex');
    return known.length === calc.length && crypto.timingSafeEqual(known, calc);
  } catch {
    return false;
  }
}

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: Number(user.id),
    email: user.email,
    name: user.name,
    role: user.role,
    phone: user.phone,
    company: user.company,
    position: user.position,
    city: user.city,
    bio: user.bio,
    avatarHue: user.avatar_hue,
    credits: user.credits,
    xp: user.xp,
    streak: user.streak,
    status: user.status,
    emailVerified: !!user.email_verified,
    hideLeaderboard: !!user.hide_leaderboard,
    createdAt: user.created_at,
    level: levelInfo(user.xp)
  };
}

export function addCredits(userId, amount, type, description) {
  const user = db.prepare('SELECT credits FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('Пользователь не найден');
  const balance = user.credits + amount;
  if (balance < 0) {
    const err = new Error('Недостаточно бонусов на бонусном счёте');
    err.status = 402;
    err.code = 'INSUFFICIENT_CREDITS';
    throw err;
  }
  db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(balance, userId);
  db.prepare(
    'INSERT INTO transactions (user_id, type, amount, description, created_at, balance_after) VALUES (?,?,?,?,?,?)'
  ).run(userId, type, amount, description || '', now(), balance);
  return balance;
}

export function addXp(userId, amount) {
  const user = db.prepare('SELECT xp FROM users WHERE id = ?').get(userId);
  if (!user) return;
  const before = levelInfo(user.xp);
  const xp = user.xp + amount;
  db.prepare('UPDATE users SET xp = ? WHERE id = ?').run(xp, userId);
  const after = levelInfo(xp);
  if (after.index > before.index) {
    notify(userId, `Новое звание: ${after.name}. Так держать!`, 'level', '#/achievements');
  }
  return xp;
}

export function touchStreak(userId) {
  const user = db.prepare('SELECT streak, last_activity FROM users WHERE id = ?').get(userId);
  if (!user) return;
  const today = dateKey();
  if (user.last_activity === today) return user.streak;
  const yesterday = dateKey(new Date(Date.now() - 86400000));
  const streak = user.last_activity === yesterday ? user.streak + 1 : 1;
  db.prepare('UPDATE users SET streak = ?, last_activity = ? WHERE id = ?').run(streak, today, userId);
  return streak;
}

export function notify(userId, text, kind = 'info', link = null) {
  db.prepare(
    'INSERT INTO notifications (user_id, text, kind, link, created_at) VALUES (?,?,?,?,?)'
  ).run(userId, text, kind, link, now());
}

export function audit(userId, action, entity = null, entityId = null, meta = null, ip = null) {
  db.prepare(
    'INSERT INTO audit_log (user_id, action, entity, entity_id, meta, ip, created_at) VALUES (?,?,?,?,?,?,?)'
  ).run(userId, action, entity, entityId == null ? null : String(entityId), meta ? JSON.stringify(meta) : null, ip, now());
}

const ACHIEVEMENTS = {
  first_lesson: { title: 'Первый урок', description: 'Первый завершённый урок', icon: 'play', xp: 50 },
  colonizer: { title: 'Колонизатор', description: 'Пройдено 5 уроков', icon: 'planet', xp: 150 },
  builder: { title: 'Строитель', description: 'Завершён первый курс', icon: 'hammer', xp: 200 },
  explorer: { title: 'Исследователь', description: 'Три купленных курса', icon: 'compass', xp: 150 },
  investor: { title: 'Инвестор', description: 'Пополнения на 50 000 ₡ и более', icon: 'wallet', xp: 200 },
  perfect: { title: 'Отличник', description: 'Тест сдан на 100%', icon: 'target', xp: 150 },
  streak_7: { title: 'В потоке', description: 'Серия из 7 дней обучения', icon: 'flame', xp: 250 },
  graduate: { title: 'Выпускник MBA', description: 'Завершена программа MBA', icon: 'cap', xp: 1000 },
  collector: { title: 'Коллекционер', description: 'Получено 3 документа об обучении', icon: 'medal', xp: 300 },
  community: { title: 'Комьюнити', description: '10 сообщений в чатах школы', icon: 'chat', xp: 100 }
};

export function seedAchievements() {
  const stmt = db.prepare(
    `INSERT INTO achievements (code, title, description, icon, xp) VALUES (?,?,?,?,?)
     ON CONFLICT(code) DO UPDATE SET title=excluded.title, description=excluded.description, icon=excluded.icon, xp=excluded.xp`
  );
  for (const [code, a] of Object.entries(ACHIEVEMENTS)) stmt.run(code, a.title, a.description, a.icon, a.xp);
}

export function grantAchievement(userId, code) {
  const a = ACHIEVEMENTS[code];
  if (!a) return null;
  const existing = db
    .prepare('SELECT 1 FROM user_achievements WHERE user_id = ? AND code = ?')
    .get(userId, code);
  if (existing) return null;
  db.prepare('INSERT INTO user_achievements (user_id, code, unlocked_at) VALUES (?,?,?)').run(
    userId,
    code,
    now()
  );
  if (a.xp) addXp(userId, a.xp);
  notify(userId, `Достижение «${a.title}». +${a.xp} XP`, 'achievement', '#/achievements');
  return { code, ...a };
}

export const ACHIEVEMENT_LIST = ACHIEVEMENTS;

export function makeVerifyNumber(prefix = 'ICMC') {
  const year = new Date().getFullYear();
  const last = db.prepare('SELECT COUNT(*) AS c FROM certificates').get().c + 1;
  return `${prefix}-${year}-${String(last).padStart(4, '0')}`;
}
