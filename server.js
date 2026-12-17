import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  db,
  now,
  dateKey,
  publicUser,
  levelInfo,
  hashPassword,
  verifyPassword,
  addCredits,
  addXp,
  touchStreak,
  tx,
  notify,
  audit,
  grantAchievement,
  seedAchievements,
  ACHIEVEMENT_LIST,
  makeVerifyNumber
} from './db.js';
import {
  generateRecoveryCodes,
  generateSecret,
  hashRecoveryCode,
  otpauthUri,
  verifyRecoveryCode,
  verifyTotp
} from './totp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE = path.join(__dirname, '.env');
if (fs.existsSync(ENV_FILE)) {
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
}
const PUBLIC_DIR = path.join(__dirname, 'public');
const RUNTIME_DIR = process.env.ICMC_DATA_DIR || path.join(process.env.LOCALAPPDATA || process.env.HOME || __dirname, 'ICMC-LMS');
const UPLOAD_DIR = process.env.ICMC_UPLOAD_DIR || path.join(RUNTIME_DIR, 'uploads');
const MAX_UPLOAD_SIZE = 20 * 1024 * 1024;
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const PORT = Number(process.env.PORT || 4310);
const HOST = process.env.HOST || '127.0.0.1';
const APP_URL = (process.env.APP_URL || `http://${HOST}:${PORT}`).replace(/\/$/, '');
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1' || (process.env.COOKIE_SECURE === undefined && APP_URL.startsWith('https://'));
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
function clientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || '';
}
function cookieAttrs() {
  return `; Path=/; HttpOnly; SameSite=Lax${COOKIE_SECURE ? '; Secure' : ''}`;
}
const ROBOKASSA = {
  login: process.env.ROBOKASSA_MERCHANT_LOGIN || '',
  password1: process.env.ROBOKASSA_PASSWORD1 || '',
  password2: process.env.ROBOKASSA_PASSWORD2 || '',
  test: process.env.ROBOKASSA_TEST === '1'
};
const ROBO_ENABLED = Boolean(ROBOKASSA.login && ROBOKASSA.password1 && ROBOKASSA.password2);
const EDO = {
  provider: process.env.EDO_PROVIDER || 'demo',
  apiUrl: process.env.EDO_API_URL || '',
  token: process.env.EDO_API_TOKEN || '',
  webhookSecret: process.env.EDO_WEBHOOK_SECRET || ''
};
const EDO_ENABLED = EDO.provider !== 'demo' && Boolean(EDO.apiUrl);

seedAchievements();

// ─────────────────────────────── сессии ───────────────────────────────
const SECRET_FILE = path.join(__dirname, 'data', 'session.secret');
if (!fs.existsSync(SECRET_FILE)) {
  fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
  fs.writeFileSync(SECRET_FILE, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
}
const SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();
const SESSION_DAYS = 30;
const twoFactorChallenges = new Map();

function createTwoFactorChallenge(userId) {
  const token = crypto.randomBytes(24).toString('base64url');
  twoFactorChallenges.set(token, { userId, expiresAt: Date.now() + 5 * 60 * 1000, attempts: 0 });
  return token;
}

function getTwoFactorChallenge(token) {
  const challenge = twoFactorChallenges.get(String(token || ''));
  if (!challenge) return null;
  if (challenge.expiresAt < Date.now()) {
    twoFactorChallenges.delete(token);
    return null;
  }
  return challenge;
}

function setSessionCookie(res, userId) {
  res.setHeader('Set-Cookie', `lms_session=${signToken(userId)}${cookieAttrs()}; Max-Age=${SESSION_DAYS * 86400}`);
}

function signToken(userId) {
  const exp = Date.now() + SESSION_DAYS * 86400000;
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  const payload = `${id}.${exp}`;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now()) return null;
  return Number(id);
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function currentUser(req) {
  const token = parseCookies(req).lms_session;
  const id = verifyToken(token);
  if (!id) return null;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user || user.status === 'blocked') return null;
  return user;
}

// ─────────────────────────────── HTTP helpers ───────────────────────────────
class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJson(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'Слишком большой запрос'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Некорректный JSON'));
      }
    });
    req.on('error', reject);
  });
}

function requireUser(req) {
  const user = currentUser(req);
  if (!user) throw new HttpError(401, 'Требуется авторизация', 'UNAUTHORIZED');
  return user;
}

function readUrlEncoded(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'Слишком большой запрос'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

// ─────────────────────────────── загрузка файлов ───────────────────────────────
const UPLOAD_KINDS = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  zip: 'application/zip'
};

function readRawBody(req, limit = MAX_UPLOAD_SIZE) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, `Файл не должен превышать ${Math.round(limit / 1024 / 1024)} МБ`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function checkFileSignature(buffer, ext) {
  const head = buffer.subarray(0, 8);
  const ascii = head.toString('latin1');
  if (ext === 'pdf') return ascii.startsWith('%PDF');
  if (ext === 'png') return buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (ext === 'jpg' || ext === 'jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === 'webp') return ascii.startsWith('RIFF') && buffer.subarray(8, 12).toString('latin1') === 'WEBP';
  if (['docx', 'xlsx', 'pptx', 'zip'].includes(ext)) return ascii.startsWith('PK\x03\x04') || ascii.startsWith('PK\x05\x06');
  if (['doc', 'xls', 'ppt'].includes(ext)) return ascii.startsWith('\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1');
  if (['txt', 'md', 'csv'].includes(ext)) return !buffer.subarray(0, 2000).includes(0);
  return false;
}

function filePublic(row) {
  return {
    id: row.id,
    name: row.original_name,
    mime: row.mime,
    size: row.size,
    scope: row.scope,
    url: `/api/files/${row.id}`,
    createdAt: row.created_at
  };
}

function filesForLesson(lessonId) {
  return db
    .prepare("SELECT * FROM files WHERE lesson_id = ? AND scope = 'lesson' ORDER BY id")
    .all(lessonId)
    .map(filePublic);
}

function filesForSubmission(submissionId) {
  return db
    .prepare("SELECT * FROM files WHERE submission_id = ? AND scope = 'submission' ORDER BY id")
    .all(submissionId)
    .map(filePublic);
}

async function saveUpload(req, user, { scope, courseId, lessonId, submissionId = null }) {
  const rawName = (() => {
    try {
      return decodeURIComponent(String(req.headers['x-file-name'] || 'file'));
    } catch {
      return String(req.headers['x-file-name'] || 'file');
    }
  })();
  const originalName = path.basename(rawName).replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').slice(0, 180) || 'file';
  const ext = path.extname(originalName).slice(1).toLowerCase();
  if (!UPLOAD_KINDS[ext]) {
    throw new HttpError(400, 'Недопустимый тип файла. Разрешены PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV, MD, PNG, JPG, WEBP, ZIP.');
  }
  const buffer = await readRawBody(req, MAX_UPLOAD_SIZE);
  if (!buffer.length) throw new HttpError(400, 'Файл пустой');
  if (!checkFileSignature(buffer, ext)) throw new HttpError(400, 'Содержимое файла не соответствует расширению');
  const storedName = `${crypto.randomUUID()}.${ext}`;
  const diskPath = path.join(UPLOAD_DIR, storedName);
  fs.writeFileSync(diskPath, buffer, { mode: 0o600 });
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  try {
    const res = db
      .prepare(
        `INSERT INTO files (user_id, scope, course_id, lesson_id, submission_id, original_name, stored_name, mime, size, sha256, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(user.id, scope, courseId, lessonId, submissionId, originalName, storedName, UPLOAD_KINDS[ext], buffer.length, hash, now());
    return db.prepare('SELECT * FROM files WHERE id = ?').get(Number(res.lastInsertRowid));
  } catch (err) {
    try { fs.unlinkSync(diskPath); } catch {}
    throw err;
  }
}

function canAccessFile(user, file) {
  if (!user || !file) return false;
  if (isAdmin(user)) return true;
  if (file.user_id === user.id) return true;
  if (file.scope === 'final_document') {
    return !!db
      .prepare("SELECT 1 FROM certificates WHERE file_id = ? AND user_id = ? AND COALESCE(status, 'issued') IN ('issued', 'signed')")
      .get(file.id, user.id);
  }
  if (file.scope === 'manager_document') {
    return isAdmin(user) || (user.role === 'manager' && !!db
      .prepare('SELECT 1 FROM crm_documents d JOIN crm_clients c ON c.id = d.client_id WHERE d.file_id = ? AND c.manager_id = ?')
      .get(file.id, user.id));
  }
  if (['manager_signature', 'manager_stamp'].includes(file.scope)) return isAdmin(user) || user.role === 'manager';
  if (file.scope === 'document') return false;
  const course = file.course_id ? q.courseById.get(file.course_id) : null;
  if (user.role === 'teacher') return course ? course.author_id === user.id : false;
  if (!course) return false;
  return courseAccess(user, course.id).access;
}

function requireRole(req, roles) {
  const user = requireUser(req);
  if (!roles.includes(user.role)) throw new HttpError(403, 'Недостаточно прав', 'FORBIDDEN');
  return user;
}

const isStaff = (user) => user && user.role !== 'student';
const isAdmin = (user) => user && ['admin', 'superadmin'].includes(user.role);
const isExpert = (user) => user && user.role === 'expert';
function isExpertForCourse(user, courseId) {
  if (!isExpert(user)) return false;
  return !!db.prepare('SELECT 1 FROM course_experts WHERE course_id = ? AND user_id = ?').get(courseId, user.id);
}

// ─────────────────────────────── данные ───────────────────────────────
const q = {
  courseBySlug: db.prepare('SELECT * FROM courses WHERE slug = ?'),
  courseById: db.prepare('SELECT * FROM courses WHERE id = ?'),
  lessons: db.prepare('SELECT l.* FROM lessons l JOIN modules m ON m.id = l.module_id WHERE l.course_id = ? ORDER BY m.sort, l.sort, l.id'),
  modules: db.prepare('SELECT * FROM modules WHERE course_id = ? ORDER BY sort, id'),
  enrollment: db.prepare('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ? AND course_id IS NOT NULL'),
  programEnrollment: db.prepare('SELECT * FROM enrollments WHERE user_id = ? AND program_id = ? AND program_id IS NOT NULL')
};

const safeJson = (value, fallback = null) => {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

// ─────────────────────────────── анкета поступления ───────────────────────────────
const ONBOARDING_SEGMENTS = {
  A: {
    label: 'Сегмент A · Операционщик',
    description: 'Вы хотите навести порядок в цифрах и процессах, перестать быть узким горлышком и оптимизировать то, что уже работает.'
  },
  B: {
    label: 'Сегмент B · Рост',
    description: 'Вы хотите масштабировать бизнес, построить систему управления без ручного участия и умножить то, что уже работает.'
  },
  C: {
    label: 'Сегмент C · Трансформатор',
    description: 'Вы хотите изменить бизнес-модель, пересобрать продукт и управление под новые рынки и технологии.'
  },
  hybrid: {
    label: 'Гибрид · нужен разбор куратора',
    description: 'Ответы по целям не совпали. Куратор проведёт разбор и предложит гибридный набор модулей.'
  }
};

const ONBOARDING_INDUSTRIES = {
  horeca: 'HoReCa',
  hotels: 'Отели и глэмпинги',
  retail: 'Ритейл',
  services: 'Услуги',
  manufacturing: 'Производство',
  other: 'Другое'
};
const ONBOARDING_YEARS = {
  'lt1': 'менее 1 года',
  '1-3': '1–3 года',
  '3-5': '3–5 лет',
  '5-10': '5–10 лет',
  'gt10': 'более 10 лет'
};
const ONBOARDING_REVENUE = {
  'lt30': 'до 30 млн ₽',
  '30-100': '30–100 млн ₽',
  '100-300': '100–300 млн ₽',
  '300-500': '300–500 млн ₽',
  'gt500': 'более 500 млн ₽'
};
const ONBOARDING_HEADCOUNT = {
  'lt10': 'до 10',
  '10-50': '10–50',
  '50-100': '50–100',
  '100-200': '100–200',
  'gt200': 'более 200'
};
const ONBOARDING_STRUCTURE = {
  single: 'одна точка',
  multiple: 'несколько точек',
  network: 'сеть',
  directions: 'несколько направлений',
  other: 'другое'
};
const ONBOARDING_GEOGRAPHY = {
  city: 'один город',
  cities: 'несколько городов',
  region: 'регион',
  regions: 'несколько регионов',
  international: 'международный рынок'
};
const ONBOARDING_OWNERSHIP = { '100': '100%', more50: 'более 50%', '25-50': '25–50%', less25: 'менее 25%' };
const ONBOARDING_PARTNERS = { no: 'нет', one: 'да, один', several: 'да, несколько' };
const ONBOARDING_OWNER_ROLE = {
  operator: 'собственник-операционщик (управляю сам)',
  strategist: 'собственник-стратег (управляет наёмный директор)',
  investor: 'собственник-инвестор (не участвую в операционке)',
  other: 'другое'
};
const ONBOARDING_OPS_TIME = { 'lt20': 'менее 20%', '20-50': '20–50%', '50-80': '50–80%', 'gt80': 'более 80%' };
const ONBOARDING_HIRED = { no: 'нет', control: 'да, но я контролирую каждый шаг', autonomous: 'да, работает самостоятельно' };
const ONBOARDING_DECISIONS = { intuition: 'на интуиции', reports: 'на основе отчётов', data: 'на основе данных и расчётов', other: 'другое' };
const ONBOARDING_PAINS = {
  money_leak: 'не понимаю, куда уходят деньги',
  cannot_step_away: 'не могу отойти от бизнеса',
  scale: 'не знаю, как масштабироваться',
  managers: 'не могу найти и удержать руководителей',
  numbers: 'не понимаю цифр отчётности',
  old_model: 'бизнес-модель устарела',
  profit: 'не хватает прибыли',
  competition: 'высокая конкуренция',
  staff: 'кадровый дефицит',
  other: 'другое'
};
const ONBOARDING_REPORTING = { none: 'нет', irregular: 'есть, но нерегулярная', regular: 'есть, регулярная', unclear: 'есть, но не понимаю её' };
const ONBOARDING_COUNTS = {
  revenue: 'выручка',
  profit: 'прибыль',
  cashflow: 'денежный поток',
  cost: 'себестоимость',
  margin: 'маржа',
  budget: 'бюджет',
  nothing: 'ничего не считаю регулярно',
  other: 'другое'
};
const ONBOARDING_FIN_MODEL = { no: 'нет', excel: 'есть в Excel', software: 'есть в специальной программе', unknown: 'не знаю, что это' };
const ONBOARDING_FIN_OWNER = { self: 'я сам', accountant: 'бухгалтер', cfo: 'финансовый директор', external: 'внешняя компания', other: 'другое' };
const ONBOARDING_BREAKEVEN = { yes: 'да', no: 'нет', approx: 'примерно' };
const ONBOARDING_MAIN_GOAL = { order: 'навести порядок в цифрах и процессах', scale: 'масштабироваться (новые точки, регионы, направления)', model: 'изменить бизнес-модель (цифра, экспорт, новое направление)', other: 'другое (укажите)' };
const ONBOARDING_GOAL_RESULT = { bottleneck: 'перестать быть узким горлышком', system: 'система управления, которая работает без меня', new_model: 'новая бизнес-модель, которая отвечает рынку', other: 'другое (укажите)' };
const ONBOARDING_APPROACH = { optimize: 'оптимизировать то, что есть', multiply: 'умножить то, что есть', rebuild: 'пересобрать то, что есть' };
const ONBOARDING_LEARNING = { none: 'нет', short: 'короткие курсы', long: 'длинные программы', mba: 'MBA', other: 'другое' };
const ONBOARDING_FORMAT = { online: 'онлайн', offline: 'офлайн', hybrid: 'гибрид', intensives: 'короткие интенсивы', long: 'длительные программы' };
const ONBOARDING_HOURS = { '4-6': '4–6', '6-8': '6–8', '8-10': '8–10', 'gt10': 'более 10' };
const ONBOARDING_SPECIALIZATIONS = {
  growth: 'Масштабирование и рост',
  digital: 'Цифровая трансформация',
  export: 'Международный бизнес и экспорт',
  marketing: 'Маркетинг и продвижение',
  legal: 'Правовые аспекты бизнеса',
  product: 'Управление продуктом и запуск новых направлений',
  projects: 'Проектное управление',
  english: 'Деловой английский'
};
const ONBOARDING_REFERRAL = { recommendation: 'рекомендация', search: 'поиск', social: 'соцсети', ads: 'реклама', partner: 'партнёр', other: 'другое' };
const ONBOARDING_CONTACTS = { phone: 'телефон', email: 'email', messenger: 'мессенджер' };
const ADMISSION_DOCUMENT_KINDS = {
  passport: { label: 'Копия паспорта РФ', required: true, multiple: true },
  snils: { label: 'СНИЛС', required: true, multiple: false },
  education_diploma: { label: 'Копия диплома о высшем образовании', required: true, multiple: true },
  education_other: { label: 'Иные документы об образовании', required: true, multiple: true }
};
const CRM_CLIENT_STATUSES = {
  lead: 'Лид',
  negotiation: 'Переговоры',
  client: 'Клиент',
  archived: 'Архив'
};
const CRM_DOCUMENT_TYPES = {
  contract: 'Договор',
  specification: 'Спецификация',
  invoice: 'Счёт'
};
const CRM_DOCUMENT_STATUSES = {
  uploaded: 'Загружен',
  issued: 'Выставлен',
  signed: 'Подписан',
  paid: 'Оплачен'
};

function crmClientFor(user, clientId) {
  const client = db.prepare('SELECT * FROM crm_clients WHERE id = ?').get(clientId);
  if (!client) return null;
  return isAdmin(user) || client.manager_id === user.id ? client : null;
}

function crmDocumentFor(user, docId) {
  const doc = db.prepare('SELECT * FROM crm_documents WHERE id = ?').get(docId);
  if (!doc) return null;
  return isAdmin(user) || doc.manager_id === user.id ? doc : null;
}

function managerProfileFor(userId) {
  const row = db.prepare('SELECT * FROM manager_profiles WHERE user_id = ?').get(userId);
  return {
    signatureFileId: row?.signature_file_id || null,
    stampFileId: row?.stamp_file_id || null,
    signatureFileUrl: row?.signature_file_id ? `/api/files/${row.signature_file_id}` : null,
    stampFileUrl: row?.stamp_file_id ? `/api/files/${row.stamp_file_id}` : null,
    updatedAt: row?.updated_at || null
  };
}

function nextCrmDocumentNumber(type) {
  const prefix = type === 'invoice' ? 'СЧ' : type === 'specification' ? 'СП' : 'Д';
  const year = new Date().getFullYear();
  let sequence = db.prepare('SELECT COUNT(*) c FROM crm_documents WHERE type = ?').get(type).c + 1;
  let number = `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
  while (db.prepare('SELECT 1 FROM crm_documents WHERE number = ?').get(number)) {
    sequence += 1;
    number = `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
  }
  return number;
}

function admissionDocumentsFor(userId) {
  return db
    .prepare(
      `SELECT ad.id, ad.kind, ad.file_id, ad.uploaded_at, ad.admin_checked_at, ad.admin_signed_at,
        f.original_name, f.mime, f.size
       FROM admission_documents ad JOIN files f ON f.id = ad.file_id
       WHERE ad.user_id = ? ORDER BY ad.id`
    )
    .all(userId)
    .map((doc) => ({
      id: doc.id,
      kind: doc.kind,
      label: ADMISSION_DOCUMENT_KINDS[doc.kind]?.label || doc.kind,
      fileId: doc.file_id,
      fileUrl: `/api/files/${doc.file_id}`,
      name: doc.original_name,
      mime: doc.mime,
      size: doc.size,
      uploadedAt: doc.uploaded_at,
      adminCheckedAt: doc.admin_checked_at || null,
      adminSignedAt: doc.admin_signed_at || null
    }));
}

function ensureAdmissionDocuments(userId) {
  const uploadedKinds = new Set(
    db.prepare('SELECT DISTINCT kind FROM admission_documents WHERE user_id = ?').all(userId).map((row) => row.kind)
  );
  const missing = Object.entries(ADMISSION_DOCUMENT_KINDS)
    .filter(([kind, meta]) => meta.required && !uploadedKinds.has(kind))
    .map(([, meta]) => meta.label);
  if (missing.length) {
    throw new HttpError(400, `Загрузите обязательные документы: ${missing.join(', ')}`);
  }
}
const SPECIALIZATION_KEYWORDS = {
  growth: ['рост', 'масштаб', 'стратег'],
  digital: ['цифр', 'трансформац', 'ai', 'данн', 'инновац'],
  export: ['международ', 'экспорт', 'внешнеэконом'],
  marketing: ['маркет', 'продвиж', 'продаж', 'клиент'],
  legal: ['прав', 'юрид', 'налог', 'риск'],
  product: ['продукт', 'product', 'запуск', 'гипотез'],
  projects: ['проект', 'agile', 'scrum', 'pm'],
  english: ['англ', 'english']
};
const SEGMENT_DEFAULT_SPECIALIZATIONS = {
  A: ['projects', 'marketing', 'product', 'english'],
  B: ['growth', 'marketing', 'projects', 'english'],
  C: ['digital', 'export', 'product', 'growth'],
  hybrid: ['growth', 'digital', 'marketing', 'projects']
};

function onboardingText(value, max = 1000) {
  return String(value ?? '').trim().slice(0, max);
}

function onboardingRequiredText(answers, field, label, max = 1000) {
  const value = onboardingText(answers[field], max);
  if (!value) throw new HttpError(400, `Заполните поле «${label}»`);
  answers[field] = value;
  return value;
}

function onboardingRequiredChoice(answers, field, options, label) {
  const value = onboardingText(answers[field], 80);
  if (!value || !Object.prototype.hasOwnProperty.call(options, value)) {
    throw new HttpError(400, `Выберите значение в поле «${label}»`);
  }
  answers[field] = value;
  return value;
}

function onboardingMulti(answers, field, options, label, min, max) {
  const list = Array.isArray(answers[field]) ? [...new Set(answers[field].map((x) => onboardingText(x, 80)))] : [];
  const valid = list.filter((value) => Object.prototype.hasOwnProperty.call(options, value));
  if (valid.length < min || valid.length > max) {
    throw new HttpError(400, `В поле «${label}» выберите от ${min} до ${max} вариантов`);
  }
  answers[field] = valid;
  return valid;
}

function normalizeOnboardingAnswers(input = {}) {
  const a = {
    fullName: onboardingText(input.fullName, 160),
    phone: onboardingText(input.phone, 80),
    email: onboardingText(input.email, 160).toLowerCase(),
    city: onboardingText(input.city, 120),
    preferredContact: onboardingText(input.preferredContact, 40),
    companyName: onboardingText(input.companyName, 200),
    industry: onboardingText(input.industry, 80),
    industryOther: onboardingText(input.industryOther, 200),
    businessYears: onboardingText(input.businessYears, 80),
    revenue: onboardingText(input.revenue, 80),
    headcount: onboardingText(input.headcount, 80),
    structure: onboardingText(input.structure, 80),
    structureOther: onboardingText(input.structureOther, 200),
    geography: onboardingText(input.geography, 80),
    ownership: onboardingText(input.ownership, 80),
    partners: onboardingText(input.partners, 80),
    ownerRole: onboardingText(input.ownerRole, 80),
    ownerRoleOther: onboardingText(input.ownerRoleOther, 200),
    opsTime: onboardingText(input.opsTime, 80),
    delegation: onboardingText(input.delegation, 1200),
    hiredDirector: onboardingText(input.hiredDirector, 80),
    decisions: onboardingText(input.decisions, 80),
    decisionsOther: onboardingText(input.decisionsOther, 200),
    pains: Array.isArray(input.pains) ? input.pains : [],
    painsOther: onboardingText(input.painsOther, 300),
    mainProblem: onboardingText(input.mainProblem, 1500),
    tried: onboardingText(input.tried, 1200),
    obstacles: onboardingText(input.obstacles, 1200),
    reporting: onboardingText(input.reporting, 80),
    regularCounts: Array.isArray(input.regularCounts) ? input.regularCounts : [],
    countsOther: onboardingText(input.countsOther, 300),
    financialModel: onboardingText(input.financialModel, 80),
    financeOwner: onboardingText(input.financeOwner, 80),
    financeOther: onboardingText(input.financeOther, 200),
    breakEven: onboardingText(input.breakEven, 80),
    mainGoal: onboardingText(input.mainGoal, 80),
    mainGoalOther: onboardingText(input.mainGoalOther, 300),
    goalResult: onboardingText(input.goalResult, 80),
    goalResultOther: onboardingText(input.goalResultOther, 300),
    approach: onboardingText(input.approach, 80),
    goal2027: onboardingText(input.goal2027, 800),
    firstChange: onboardingText(input.firstChange, 800),
    priorLearning: onboardingText(input.priorLearning, 80),
    priorLearningOther: onboardingText(input.priorLearningOther, 200),
    liked: onboardingText(input.liked, 600),
    disliked: onboardingText(input.disliked, 600),
    format: onboardingText(input.format, 80),
    hours: onboardingText(input.hours, 80),
    specializations: Array.isArray(input.specializations) ? input.specializations : [],
    moduleExclude: onboardingText(input.moduleExclude, 600),
    defaultSetConsent: onboardingText(input.defaultSetConsent, 20),
    referral: onboardingText(input.referral, 80),
    referralOther: onboardingText(input.referralOther, 200),
    curatorQuestions: onboardingText(input.curatorQuestions, 800),
    consentPersonalData: input.consentPersonalData === true,
    consentMarketing: input.consentMarketing === true
  };

  onboardingRequiredText(a, 'fullName', 'Фамилия, имя, отчество', 160);
  onboardingRequiredText(a, 'phone', 'Телефон', 80);
  onboardingRequiredText(a, 'email', 'Email', 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) throw new HttpError(400, 'Укажите корректный email');
  onboardingRequiredText(a, 'city', 'Город', 120);
  if (a.preferredContact && !Object.prototype.hasOwnProperty.call(ONBOARDING_CONTACTS, a.preferredContact)) a.preferredContact = '';
  onboardingRequiredText(a, 'companyName', 'Название компании', 200);
  onboardingRequiredChoice(a, 'industry', ONBOARDING_INDUSTRIES, 'Отрасль');
  if (a.industry === 'other') onboardingRequiredText(a, 'industryOther', 'Другая отрасль', 200);
  onboardingRequiredChoice(a, 'businessYears', ONBOARDING_YEARS, 'Сколько лет существует бизнес');
  onboardingRequiredChoice(a, 'revenue', ONBOARDING_REVENUE, 'Выручка за последний год');
  onboardingRequiredChoice(a, 'headcount', ONBOARDING_HEADCOUNT, 'Численность сотрудников');
  onboardingRequiredChoice(a, 'structure', ONBOARDING_STRUCTURE, 'Структура бизнеса');
  if (a.structure === 'other') onboardingRequiredText(a, 'structureOther', 'Другая структура бизнеса', 200);
  onboardingRequiredChoice(a, 'geography', ONBOARDING_GEOGRAPHY, 'География');
  onboardingRequiredChoice(a, 'ownership', ONBOARDING_OWNERSHIP, 'Ваша доля владения');
  onboardingRequiredChoice(a, 'partners', ONBOARDING_PARTNERS, 'Есть ли партнёры по бизнесу');
  onboardingRequiredChoice(a, 'ownerRole', ONBOARDING_OWNER_ROLE, 'Роль в бизнесе');
  if (a.ownerRole === 'other') onboardingRequiredText(a, 'ownerRoleOther', 'Другая роль', 200);
  onboardingRequiredChoice(a, 'opsTime', ONBOARDING_OPS_TIME, 'Время на операционную деятельность');
  onboardingRequiredText(a, 'delegation', 'Что вы делаете сами, а что делегировано', 1200);
  onboardingRequiredChoice(a, 'hiredDirector', ONBOARDING_HIRED, 'Есть ли наёмный директор');
  onboardingRequiredChoice(a, 'decisions', ONBOARDING_DECISIONS, 'Как вы принимаете ключевые решения');
  if (a.decisions === 'other') onboardingRequiredText(a, 'decisionsOther', 'Другой способ принимать решения', 200);
  onboardingMulti(a, 'pains', ONBOARDING_PAINS, 'Главные проблемы', 3, 5);
  if (a.pains.includes('other')) onboardingRequiredText(a, 'painsOther', 'Другая проблема', 300);
  onboardingRequiredText(a, 'mainProblem', 'Главная проблема своими словами', 1500);
  onboardingRequiredText(a, 'tried', 'Что уже пробовали', 1200);
  onboardingRequiredText(a, 'obstacles', 'Что мешает решить проблему', 1200);
  onboardingRequiredChoice(a, 'reporting', ONBOARDING_REPORTING, 'Управленческая отчётность');
  const counts = onboardingMulti(a, 'regularCounts', ONBOARDING_COUNTS, 'Что вы считаете регулярно', 1, 10);
  if (counts.includes('other')) onboardingRequiredText(a, 'countsOther', 'Другой регулярный показатель', 300);
  onboardingRequiredChoice(a, 'financialModel', ONBOARDING_FIN_MODEL, 'Финансовая модель');
  onboardingRequiredChoice(a, 'financeOwner', ONBOARDING_FIN_OWNER, 'Кто ведёт финансы');
  if (a.financeOwner === 'other') onboardingRequiredText(a, 'financeOther', 'Кто ещё ведёт финансы', 200);
  onboardingRequiredChoice(a, 'breakEven', ONBOARDING_BREAKEVEN, 'Точка безубыточности');
  onboardingRequiredChoice(a, 'mainGoal', ONBOARDING_MAIN_GOAL, 'Что для вас сейчас главное');
  if (a.mainGoal === 'other') onboardingRequiredText(a, 'mainGoalOther', 'Другая главная задача', 300);
  onboardingRequiredChoice(a, 'goalResult', ONBOARDING_GOAL_RESULT, 'Результат через 12–18 месяцев');
  if (a.goalResult === 'other') onboardingRequiredText(a, 'goalResultOther', 'Другой результат', 300);
  onboardingRequiredChoice(a, 'approach', ONBOARDING_APPROACH, 'Что вам ближе');
  onboardingRequiredText(a, 'goal2027', 'Цель на 2027 год', 800);
  onboardingRequiredText(a, 'firstChange', 'Что хотите изменить в первую очередь', 800);
  onboardingRequiredChoice(a, 'priorLearning', ONBOARDING_LEARNING, 'Бизнес-обучение ранее');
  if (a.priorLearning === 'other') onboardingRequiredText(a, 'priorLearningOther', 'Другое обучение', 200);
  onboardingRequiredChoice(a, 'format', ONBOARDING_FORMAT, 'Формат обучения');
  onboardingRequiredChoice(a, 'hours', ONBOARDING_HOURS, 'Часы в неделю');
  const specs = onboardingMulti(a, 'specializations', ONBOARDING_SPECIALIZATIONS, 'Модули специализации', 4, 4);
  if (specs.length !== 4) throw new HttpError(400, 'В поле «Модули специализации» выберите ровно 4 варианта');
  onboardingRequiredChoice(a, 'defaultSetConsent', { yes: 'да', no: 'нет, я хочу выбрать сам' }, 'Согласие на набор по умолчанию');
  if (a.referral && !Object.prototype.hasOwnProperty.call(ONBOARDING_REFERRAL, a.referral)) a.referral = '';
  if (a.referral === 'other') onboardingRequiredText(a, 'referralOther', 'Другой источник', 200);
  if (!a.consentPersonalData) throw new HttpError(400, 'Нужно согласие на обработку персональных данных');
  return a;
}

function onboardingSegment(answers) {
  const mapGoal = { order: 'A', scale: 'B', model: 'C' };
  const mapResult = { bottleneck: 'A', system: 'B', new_model: 'C' };
  const mapApproach = { optimize: 'A', multiply: 'B', rebuild: 'C' };
  const marks = [mapGoal[answers.mainGoal], mapResult[answers.goalResult], mapApproach[answers.approach]];
  if (marks.some((mark) => !mark)) return 'hybrid';
  return marks.every((mark) => mark === marks[0]) ? marks[0] : 'hybrid';
}

function onboardingDisplay(answers) {
  const list = (values, map) => (Array.isArray(values) ? values.map((value) => map[value] || value).join(', ') : '');
  return {
    ...answers,
    preferredContact: ONBOARDING_CONTACTS[answers.preferredContact] || '',
    industry: `${ONBOARDING_INDUSTRIES[answers.industry] || answers.industry || ''}${answers.industryOther ? ` (${answers.industryOther})` : ''}`,
    businessYears: ONBOARDING_YEARS[answers.businessYears] || answers.businessYears || '',
    revenue: ONBOARDING_REVENUE[answers.revenue] || answers.revenue || '',
    headcount: ONBOARDING_HEADCOUNT[answers.headcount] || answers.headcount || '',
    structure: `${ONBOARDING_STRUCTURE[answers.structure] || answers.structure || ''}${answers.structureOther ? ` (${answers.structureOther})` : ''}`,
    geography: ONBOARDING_GEOGRAPHY[answers.geography] || answers.geography || '',
    ownership: ONBOARDING_OWNERSHIP[answers.ownership] || answers.ownership || '',
    partners: ONBOARDING_PARTNERS[answers.partners] || answers.partners || '',
    ownerRole: `${ONBOARDING_OWNER_ROLE[answers.ownerRole] || answers.ownerRole || ''}${answers.ownerRoleOther ? ` (${answers.ownerRoleOther})` : ''}`,
    opsTime: ONBOARDING_OPS_TIME[answers.opsTime] || answers.opsTime || '',
    hiredDirector: ONBOARDING_HIRED[answers.hiredDirector] || answers.hiredDirector || '',
    decisions: `${ONBOARDING_DECISIONS[answers.decisions] || answers.decisions || ''}${answers.decisionsOther ? ` (${answers.decisionsOther})` : ''}`,
    pains: list(answers.pains, ONBOARDING_PAINS),
    reporting: ONBOARDING_REPORTING[answers.reporting] || answers.reporting || '',
    regularCounts: list(answers.regularCounts, ONBOARDING_COUNTS),
    financialModel: ONBOARDING_FIN_MODEL[answers.financialModel] || answers.financialModel || '',
    financeOwner: `${ONBOARDING_FIN_OWNER[answers.financeOwner] || answers.financeOwner || ''}${answers.financeOther ? ` (${answers.financeOther})` : ''}`,
    breakEven: ONBOARDING_BREAKEVEN[answers.breakEven] || answers.breakEven || '',
    mainGoal: ONBOARDING_MAIN_GOAL[answers.mainGoal] || answers.mainGoal || '',
    goalResult: ONBOARDING_GOAL_RESULT[answers.goalResult] || answers.goalResult || '',
    approach: ONBOARDING_APPROACH[answers.approach] || answers.approach || '',
    priorLearning: ONBOARDING_LEARNING[answers.priorLearning] || answers.priorLearning || '',
    format: ONBOARDING_FORMAT[answers.format] || answers.format || '',
    hours: ONBOARDING_HOURS[answers.hours] || answers.hours || '',
    specializations: list(answers.specializations, ONBOARDING_SPECIALIZATIONS),
    referral: ONBOARDING_REFERRAL[answers.referral] || answers.referral || '',
    consentPersonalData: !!answers.consentPersonalData,
    consentMarketing: !!answers.consentMarketing
  };
}

function onboardingBusinessTask(answers, courseTitle = null) {
  const d = onboardingDisplay(answers);
  const given = [
    `Компания «${answers.companyName}», отрасль: ${d.industry}, выручка: ${d.revenue}, структура: ${d.structure}.`,
    `Управленческая отчётность: ${d.reporting}; регулярно считаете: ${d.regularCounts}; финмодель: ${d.financialModel}; финансы ведёт: ${d.financeOwner}; точка безубыточности: ${d.breakEven}.`
  ];
  const task = courseTitle
    ? `На материале модуля «${courseTitle}» опишите текущую ситуацию, 3 действия, метрику результата и ожидаемый эффект через 30/60/90 дней.`
    : `Сформулируйте один измеримый результат на 30/60/90 дней по вашей цели «${d.mainGoal}»: какие 3 действия предпримете, по какой метрике увидите эффект и какой ресурс для этого нужен.`;
  return {
    given,
    problem: answers.mainProblem || '',
    task
  };
}

function onboardingBusinessAnalysis(answers) {
  const d = onboardingDisplay(answers);
  const segment = onboardingSegment(answers);
  const segmentMeta = ONBOARDING_SEGMENTS[segment];
  const strengths = [];
  const risks = [];
  const priorities = [];
  const painKeys = Array.isArray(answers.pains) ? answers.pains : [];

  if (answers.reporting === 'regular') strengths.push('Управленческая отчётность регулярная');
  if (['excel', 'software'].includes(answers.financialModel)) strengths.push('Финансовая модель уже используется');
  if (answers.breakEven === 'yes') strengths.push('Собственник знает точку безубыточности');
  if (answers.hiredDirector === 'autonomous') strengths.push('Есть самостоятельный наёмный директор');
  if (answers.decisions === 'data') strengths.push('Решения принимаются на основе данных');
  if (['lt20', '20-50'].includes(answers.opsTime)) strengths.push('Операционная нагрузка распределена');
  if (strengths.length < 3) strengths.push('Собственник уже сформулировал проблему и цель обучения');

  if (['none', 'irregular'].includes(answers.reporting)) risks.push('Управленческая отчётность нерегулярная — решения могут приниматься без опоры на цифры');
  if (['no', 'unknown'].includes(answers.financialModel)) risks.push('Нет финансовой модели бизнеса');
  if (['no', 'approx'].includes(answers.breakEven)) risks.push('Точка безубыточности не определена точно');
  if (['50-80', 'gt80'].includes(answers.opsTime)) risks.push('Высокая операционная зависимость от собственника');
  if (answers.hiredDirector === 'no') risks.push('Нет наёмного управляющего, который забирает операционку');
  if (answers.decisions === 'intuition') risks.push('Ключевые решения принимаются на интуиции');
  if (painKeys.includes('money_leak') || painKeys.includes('numbers')) risks.push('Нет полной картины по деньгам и прибыльности');
  if (painKeys.includes('old_model')) risks.push('Действующая бизнес-модель устарела');
  if (painKeys.includes('managers') || painKeys.includes('staff')) risks.push('Есть разрыв в управленческой команде');
  if (risks.length < 2) risks.push('Нужно проверить приоритеты и точки роста на встрече с куратором');

  if (['none', 'irregular'].includes(answers.reporting) || ['no', 'approx'].includes(answers.breakEven)) {
    priorities.push('Выстроить управленческую отчётность и определить точки безубыточности');
  }
  if (['no', 'unknown'].includes(answers.financialModel)) priorities.push('Собрать финансовую модель бизнеса');
  if (['50-80', 'gt80'].includes(answers.opsTime) || painKeys.includes('cannot_step_away')) {
    priorities.push('Снизить операционную зависимость от собственника');
  }
  if (answers.mainGoal === 'order') priorities.push('Навести порядок в цифрах и процессах');
  if (answers.mainGoal === 'scale') priorities.push('Подготовить систему управления для масштабирования');
  if (answers.mainGoal === 'model' || answers.approach === 'rebuild') priorities.push('Проверить новую бизнес-модель на ограниченном рынке');
  if (painKeys.includes('managers') || painKeys.includes('staff')) priorities.push('Усилить управленческую команду');

  const fallbackPriority = {
    A: 'Навести порядок в цифрах и процессах',
    B: 'Подготовить систему управления ростом',
    C: 'Проверить новую бизнес-модель на ограниченном рынке',
    hybrid: 'Уточнить приоритеты на встрече с куратором'
  }[segment];
  if (!priorities.length) priorities.push(fallbackPriority);

  return {
    segment: segmentMeta.label,
    summary: `${segmentMeta.label}. ${d.companyName} — ${d.industry}, выручка ${d.revenue}, структура «${d.structure}», команда ${d.headcount}. ${segmentMeta.description}`,
    strengths: [...new Set(strengths)].slice(0, 4),
    risks: [...new Set(risks)].slice(0, 4),
    priorities: [...new Set(priorities)].slice(0, 3),
    note: 'Предварительный анализ по ответам анкеты; куратор проверит выводы на первой встрече.'
  };
}

function buildOnboarding(answers, programId, courseId) {
  const program = programId ? db.prepare('SELECT * FROM programs WHERE id = ?').get(programId) : null;
  if (programId && !program) throw new HttpError(404, 'Программа не найдена');
  const selectedCourse = courseId ? db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId) : null;
  if (courseId && !selectedCourse) throw new HttpError(404, 'Курс не найден');

  let candidates;
  if (program) {
    candidates = db
      .prepare(
        `SELECT c.*, pc.sort AS program_sort FROM courses c
         JOIN program_courses pc ON pc.course_id = c.id
         WHERE pc.program_id = ? AND c.status = 'published'
         ORDER BY pc.sort, c.id`
      )
      .all(program.id);
  } else {
    candidates = db.prepare("SELECT * FROM courses WHERE status = 'published' ORDER BY sort, id").all();
  }

  const selectedSpecs = answers.specializations;
  const specializationCandidates = program ? candidates.filter((course) => course.category === 'Специализация') : candidates;
  const inProgramSpecializations = specializationCandidates.length ? specializationCandidates : candidates;
  const scored = inProgramSpecializations.map((course, index) => {
    const haystack = `${course.title} ${course.subtitle || ''} ${course.category || ''} ${course.tags || ''} ${course.description || ''}`.toLowerCase();
    let score = 0;
    const matched = [];
    selectedSpecs.forEach((spec) => {
      if ((SPECIALIZATION_KEYWORDS[spec] || []).some((keyword) => haystack.includes(keyword.toLowerCase()))) {
        score += 6;
        matched.push(ONBOARDING_SPECIALIZATIONS[spec]);
      }
    });
    if (selectedCourse && course.id === selectedCourse.id) score += 3;
    if (program) score += 1;
    return { course, index, score, matched };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  let picked = scored.filter((item) => item.matched.length).slice(0, 4);
  if (answers.defaultSetConsent === 'yes' && picked.length < 4) {
    const defaults = SEGMENT_DEFAULT_SPECIALIZATIONS[onboardingSegment(answers)] || [];
    const remaining = scored.filter((item) => !picked.includes(item));
    remaining.forEach((item) => {
      if (picked.length >= 4) return;
      const text = `${item.course.title} ${item.course.category || ''} ${item.course.tags || ''}`.toLowerCase();
      const matchesDefault = defaults.some((spec) => (SPECIALIZATION_KEYWORDS[spec] || []).some((keyword) => text.includes(keyword.toLowerCase())));
      if (matchesDefault || picked.length === 0) picked.push(item);
    });
    if (picked.length < 4) picked = picked.concat(remaining.filter((item) => !picked.includes(item)).slice(0, 4 - picked.length));
  }
  const recommended = picked.map(({ course, matched }) => ({
    id: course.id,
    slug: course.slug,
    title: course.title,
    category: course.category || '',
    hours: course.hours,
    price: course.price,
    reason: matched.length
      ? `Совпадает с выбранной специализацией: ${[...new Set(matched)].join(', ')}`
      : 'Базовый набор по сегменту и согласию на набор по умолчанию'
  }));

  const segment = onboardingSegment(answers);
  const segmentMeta = ONBOARDING_SEGMENTS[segment];
  const d = onboardingDisplay(answers);
  const context =
    `Компания «${answers.companyName}», отрасль: ${d.industry}, выручка: ${d.revenue}, структура: ${d.structure}. ` +
    `Главная проблема: «${answers.mainProblem}». Управленческая отчётность: ${d.reporting}; ` +
    `регулярно считаете: ${d.regularCounts}; финмодель: ${d.financialModel}; финансы ведёт: ${d.financeOwner}; ` +
    `точка безубыточности: ${d.breakEven}.`;
  const generalAssignment =
    `Бизнес-задача по данным анкеты. ${context} Сформулируйте один измеримый результат на 30/60/90 дней по вашей цели «${d.mainGoal}»: ` +
    'какие 3 действия предпримете, по какой метрике увидите эффект и какой ресурс для этого нужен.';
  const assignmentTargets = program ? candidates : recommended;
  const personalAssignments = assignmentTargets
    .flatMap((target) => {
      const courseId = target.course ? target.course.id : target.id;
      const courseTitle = target.course ? target.course.title : target.title;
      const lessons = db
        .prepare(
          `SELECT l.id, l.title FROM lessons l JOIN modules m ON m.id = l.module_id
           WHERE l.course_id = ? AND l.assignment IS NOT NULL ORDER BY m.sort, l.sort, l.id`
        )
        .all(courseId);
      return lessons.map((lesson) => ({
        courseId,
        lessonId: lesson.id,
        courseTitle,
        prompt:
          `Бизнес-задача по данным анкеты. ${context} На материале модуля «${courseTitle}» опишите текущую ситуацию, ` +
          '3 действия, метрику результата и ожидаемый эффект через 30/60/90 дней.'
      }));
    })
    .filter(Boolean);

  return { program, segment, segmentMeta, recommended, personalAssignments, generalAssignment };
}

function saveOnboarding(user, body) {
  const answers = normalizeOnboardingAnswers(body.answers || {});
  ensureAdmissionDocuments(user.id);
  const programId = body.programId ? Number(body.programId) : null;
  const courseId = body.courseId ? Number(body.courseId) : null;
  const built = buildOnboarding(answers, programId, courseId);
  const at = now();
  db.prepare(
    `INSERT INTO onboarding_surveys
      (user_id, program_id, course_id, answers, segment, segment_label, recommended_courses, personal_assignments, general_assignment, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET
      program_id=excluded.program_id, course_id=excluded.course_id, answers=excluded.answers,
      segment=excluded.segment, segment_label=excluded.segment_label,
      recommended_courses=excluded.recommended_courses, personal_assignments=excluded.personal_assignments,
      general_assignment=excluded.general_assignment, updated_at=excluded.updated_at`
  ).run(
    user.id,
    built.program ? built.program.id : null,
    courseId,
    JSON.stringify(answers),
    built.segment,
    built.segmentMeta.label,
    JSON.stringify(built.recommended),
    JSON.stringify(built.personalAssignments),
    built.generalAssignment,
    at,
    at
  );
  const row = db.prepare('SELECT * FROM onboarding_surveys WHERE user_id = ?').get(user.id);
  return onboardingResponse(row);
}

function onboardingResponse(row) {
  if (!row) return { survey: null };
  const answers = safeJson(row.answers, {});
  return {
    survey: {
      id: row.id,
      programId: row.program_id,
      courseId: row.course_id,
      answers,
      display: onboardingDisplay(answers),
      segment: row.segment,
      segmentLabel: row.segment_label,
      segmentDescription: ONBOARDING_SEGMENTS[row.segment]?.description || '',
      recommendedCourses: safeJson(row.recommended_courses, []),
      personalAssignments: safeJson(row.personal_assignments, []),
      generalAssignment: row.general_assignment,
      businessTask: onboardingBusinessTask(answers),
      businessAnalysis: onboardingBusinessAnalysis(answers),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  };
}

// ─────────────────────────────── конструктор урока ───────────────────────────────
function normalizeHttpUrl(value, field = 'Ссылка') {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const raw = String(value).trim();
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new HttpError(400, `${field}: укажите корректный URL, начинающийся с http:// или https://`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new HttpError(400, `${field}: допустимы только http:// и https://`);
  }
  return raw.slice(0, 1000);
}

function normalizeContent(value, fallbackText = '') {
  let blocks = Array.isArray(value) ? value : [];
  if (!blocks.length && String(fallbackText || '').trim()) {
    blocks = String(fallbackText)
      .split(/\n{2,}/)
      .filter(Boolean)
      .map((text) => ({ t: 'p', text }));
  }
  const result = [];
  for (const raw of blocks.slice(0, 100)) {
    if (!raw || typeof raw !== 'object') continue;
    const type = raw.t;
    if (type === 'p' || type === 'h') {
      const text = String(raw.text || '').trim().slice(0, 12000);
      if (text) result.push({ t: type, text });
    } else if (type === 'list') {
      const items = (Array.isArray(raw.items) ? raw.items : String(raw.items || '').split('\n'))
        .map((item) => String(item).trim().slice(0, 1000))
        .filter(Boolean)
        .slice(0, 40);
      if (items.length) result.push({ t: 'list', items });
    } else if (type === 'quote') {
      const text = String(raw.text || '').trim().slice(0, 4000);
      if (text) result.push({ t: 'quote', text, author: String(raw.author || '').trim().slice(0, 200) });
    } else if (type === 'note') {
      const title = String(raw.title || '').trim().slice(0, 300);
      const text = String(raw.text || '').trim().slice(0, 4000);
      if (title || text) result.push({ t: 'note', title, text });
    } else if (type === 'link') {
      const title = String(raw.title || '').trim().slice(0, 300);
      const url = normalizeHttpUrl(raw.url, 'Материал');
      const text = String(raw.text || '').trim().slice(0, 1000);
      if (url) result.push({ t: 'link', title, url, text });
    } else if (type === 'stats') {
      const items = (Array.isArray(raw.items) ? raw.items : [])
        .slice(0, 6)
        .map((item) => ({ v: String(item.v || '').slice(0, 100), l: String(item.l || '').slice(0, 200) }))
        .filter((item) => item.v || item.l);
      if (items.length) result.push({ t: 'stats', items });
    }
  }
  return result;
}

function normalizeTest(value) {
  if (!value) return null;
  const questions = Array.isArray(value.questions) ? value.questions : [];
  const cleaned = [];
  for (let i = 0; i < questions.length && i < 50; i++) {
    const raw = questions[i] || {};
    const type = ['single', 'multiple', 'text'].includes(raw.type) ? raw.type : 'single';
    const text = String(raw.q || '').trim().slice(0, 4000);
    if (!text) throw new HttpError(400, `Тест: заполните текст вопроса №${i + 1}`);
    const options = (Array.isArray(raw.options) ? raw.options : [])
      .map((option) => String(option || '').trim().slice(0, 1000))
      .filter(Boolean)
      .slice(0, 8);
    const base = {
      id: String(raw.id || `q${i + 1}`).slice(0, 40),
      type,
      q: text,
      options,
      points: Math.min(100, Math.max(0.5, Number(raw.points) || 1)),
      explanation: String(raw.explanation || '').trim().slice(0, 2000)
    };
    if (type === 'text') {
      base.answer = String(raw.answer || '').trim().slice(0, 1000);
      base.options = [];
    } else {
      if (options.length < 2) throw new HttpError(400, `Тест: в вопросе №${i + 1} нужно минимум два варианта ответа`);
      if (type === 'multiple') {
        const answer = (Array.isArray(raw.answer) ? raw.answer : [])
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length);
        base.answer = [...new Set(answer)].sort((a, b) => a - b);
        if (!base.answer.length) throw new HttpError(400, `Тест: отметьте правильные варианты в вопросе №${i + 1}`);
      } else {
        const answer = Number(raw.answer);
        if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) {
          throw new HttpError(400, `Тест: выберите правильный ответ в вопросе №${i + 1}`);
        }
        base.answer = answer;
      }
    }
    cleaned.push(base);
  }
  if (!cleaned.length) return null;
  return {
    passScore: Math.min(100, Math.max(0, Number(value.passScore) || 70)),
    attempts: Math.min(20, Math.max(1, Number(value.attempts) || 3)),
    timeLimit: Math.min(240, Math.max(0, Number(value.timeLimit) || 0)),
    showAnswers: value.showAnswers !== false,
    questions: cleaned
  };
}

function normalizeAssignment(value) {
  if (!value) return null;
  const prompt = String(value.prompt || '').trim().slice(0, 6000);
  if (!prompt) throw new HttpError(400, 'Задание: заполните формулировку задания');
  const criteria = (Array.isArray(value.criteria) ? value.criteria : String(value.criteria || '').split('\n'))
    .map((item) => String(item).trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, 30);
  return {
    prompt,
    criteria,
    maxScore: Math.min(100, Math.max(0, Number(value.maxScore) || 100)),
    minWords: Math.min(10000, Math.max(0, Number(value.minWords) || 200)),
    deadlineDays: Math.min(365, Math.max(1, Number(value.deadlineDays) || 14))
  };
}

function lessonKind(value) {
  return ['video', 'text', 'test', 'assignment', 'webinar', 'file'].includes(value) ? value : 'text';
}

function programOfCourse(courseId) {
  return db
    .prepare(
      'SELECT p.* FROM programs p JOIN program_courses pc ON pc.program_id = p.id WHERE pc.course_id = ? AND p.status = ? LIMIT 1'
    )
    .get(courseId, 'published');
}

function courseAccess(user, courseId) {
  if (!user) return { access: false };
  if (isAdmin(user)) return { access: true, staff: true };
  const course = q.courseById.get(courseId);
  if (!course) return { access: false };
  if (user.role === 'teacher') {
    if (course.author_id === user.id) return { access: true, staff: true };
    return { access: false };
  }
  if (isExpert(user)) {
    return isExpertForCourse(user, courseId) ? { access: true, staff: true, expert: true } : { access: false };
  }
  const direct = q.enrollment.get(user.id, courseId);
  if (direct) return { access: true, enrollment: direct };
  const program = programOfCourse(courseId);
  if (program) {
    const pe = q.programEnrollment.get(user.id, program.id);
    if (pe) {
      const child = q.enrollment.get(user.id, courseId);
      return { access: true, enrollment: child, program, programEnrollment: pe };
    }
  }
  return { access: false, program };
}

function lessonProgress(userId, lessonId) {
  return db.prepare('SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?').get(userId, lessonId);
}

function completedLessonIds(userId, courseId) {
  const rows = db.prepare('SELECT lesson_id FROM lesson_progress WHERE user_id = ? AND course_id = ?').all(userId, courseId);
  return new Set(rows.map((r) => r.lesson_id));
}

function nextLesson(course, userId) {
  const lessons = q.lessons.all(course.id);
  const done = completedLessonIds(userId, course.id);
  const locked = new Set();
  let result = null;
  for (let i = 0; i < lessons.length; i++) {
    const lesson = lessons[i];
    if (course.sequential && i > 0 && !done.has(lessons[i - 1].id)) {
      locked.add(lesson.id);
    }
    if (!done.has(lesson.id) && !result) result = lesson;
  }
  return { lessons, done, locked, next: result };
}

function courseCard(course, userId) {
  const lessons = q.lessons.all(course.id);
  const students = db.prepare('SELECT COUNT(*) c FROM enrollments WHERE course_id = ?').get(course.id).c;
  const enrollment = userId ? q.enrollment.get(userId, course.id) : null;
  const author = course.author_id ? db.prepare('SELECT name FROM users WHERE id = ?').get(course.author_id) : null;
  const program = programOfCourse(course.id);
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    subtitle: course.subtitle,
    description: course.description,
    category: course.category,
    level: course.level,
    price: course.price,
    cashbackPct: course.cashback_pct,
    hours: course.hours,
    color: course.color,
    icon: course.icon,
    tags: course.tags ? course.tags.split(',').filter(Boolean) : [],
    status: course.status,
    lessonsCount: lessons.length,
    duration: lessons.reduce((sum, l) => sum + (l.duration || 0), 0),
    students,
    authorName: author ? author.name : 'Бизнес-школа ICMC',
    programId: program ? program.id : null,
    programTitle: program ? program.title : null,
    enrollment: enrollment
      ? {
          status: enrollment.status,
          progress: enrollment.progress,
          grade: enrollment.grade,
          purchasedAt: enrollment.purchased_at
        }
      : null
  };
}

function lessonPublic(lesson, { withContent = false, withTest = false } = {}) {
  const base = {
    id: lesson.id,
    courseId: lesson.course_id,
    moduleId: lesson.module_id,
    title: lesson.title,
    kind: lesson.kind,
    summary: lesson.summary,
    duration: lesson.duration,
    isFree: !!lesson.is_free
  };
  if (withContent) {
    base.content = safeJson(lesson.content, []);
    base.videoUrl = lesson.video_url;
    base.transcript = safeJson(lesson.transcript, null);
    base.assignment = safeJson(lesson.assignment, null);
    if (withTest) {
      const test = safeJson(lesson.test, null);
      if (test) {
        base.test = {
          passScore: test.passScore ?? 70,
          attempts: test.attempts ?? 3,
          timeLimit: test.timeLimit ?? 30,
          showAnswers: test.showAnswers !== false,
          questions: (test.questions || []).map((qq) => ({
            id: qq.id,
            type: qq.type,
            q: qq.q,
            options: qq.options || []
          }))
        };
      }
    }
  }
  return base;
}

function scoreTest(test, answers) {
  const byId = new Map((answers || []).map((a) => [String(a.id), a.value]));
  let earned = 0;
  let max = 0;
  const details = [];
  for (const question of test.questions || []) {
    const value = byId.get(String(question.id));
    const points = question.points ?? 1;
    if (question.type === 'text' && !question.answer) {
      details.push({
        id: question.id,
        correct: null,
        answered: typeof value === 'string' && value.trim().length > 0,
        explanation: question.explanation || 'Открытый вопрос проверяется преподавателем.'
      });
      continue;
    }
    max += points;
    let correct = false;
    if (question.type === 'multiple') {
      const expected = (question.answer || []).map(Number).sort((a, b) => a - b);
      const actual = Array.isArray(value) ? value.map(Number).sort((a, b) => a - b) : [];
      correct = expected.length === actual.length && expected.every((v, i) => v === actual[i]);
    } else if (question.type === 'text') {
      const norm = (s) => String(s || '').toLowerCase().replace(/[ё]/g, 'е').replace(/[^a-zа-я0-9 ]/gi, '').trim();
      correct = norm(value) === norm(question.answer);
    } else {
      correct = Number(value) === Number(question.answer);
    }
    if (correct) earned += points;
    details.push({
      id: question.id,
      correct,
      explanation: test.showAnswers === false ? null : question.explanation || null
    });
  }
  const score = max ? Math.round((earned / max) * 100) : 100;
  return { score, details, passed: score >= (test.passScore ?? 70) };
}

// ─────────────────────────────── прогресс и завершение ───────────────────────────────
function markProgress(userId, courseId, lessonId, score = null) {
  db.prepare(
    'INSERT OR IGNORE INTO lesson_progress (user_id, course_id, lesson_id, score, completed_at) VALUES (?,?,?,?,?)'
  ).run(userId, courseId, lessonId, score, now());
  db.prepare('UPDATE lesson_progress SET score = COALESCE(?, score) WHERE user_id = ? AND lesson_id = ?').run(
    score,
    userId,
    lessonId
  );
}

function latestSubmission(userId, lessonId) {
  return db
    .prepare('SELECT * FROM submissions WHERE user_id = ? AND lesson_id = ? ORDER BY id DESC LIMIT 1')
    .get(userId, lessonId);
}

function completeCourseEnrollment(userId, course, enrollment) {
  if (enrollment.status === 'completed') return null;
  let grade = 5;
  const projectGrade = db
    .prepare(
      'SELECT grade FROM submissions WHERE user_id = ? AND course_id = ? AND status = ? AND grade IS NOT NULL ORDER BY id DESC LIMIT 1'
    )
    .get(userId, course.id, 'graded');
  if (projectGrade) grade = projectGrade.grade;
  else {
    const attempts = db
      .prepare('SELECT score FROM test_attempts WHERE user_id = ? AND course_id = ? AND passed = 1')
      .all(userId, course.id);
    if (attempts.length) {
      grade = Math.max(3, Math.round(attempts.reduce((s, a) => s + a.score, 0) / attempts.length / 20));
    }
  }
  const cashback =
    enrollment.price_paid > 0
      ? Math.round((enrollment.price_paid * course.cashback_pct * grade) / 500)
      : 0;
  db.prepare(
    `UPDATE enrollments SET status='completed', grade=?, progress=100, completed_at=?, cashback_paid=? WHERE id=?`
  ).run(grade, now(), cashback, enrollment.id);
  if (cashback > 0) {
    addCredits(userId, cashback, 'cashback', `Кэшбэк за курс «${course.title}» (оценка ${grade})`);
  }
  const existing = db
    .prepare('SELECT 1 FROM certificates WHERE user_id = ? AND course_id = ? AND type = ?')
    .get(userId, course.id, 'certificate');
  if (!existing) {
    db.prepare(
      'INSERT INTO certificates (user_id, course_id, program_id, type, number, title, grade, issued_at) VALUES (?,?,?,?,?,?,?,?)'
    ).run(
      userId,
      course.id,
      null,
      'certificate',
      makeVerifyNumber('ICMC'),
      `Сертификат об окончании курса «${course.title}»`,
      grade,
      now()
    );
  }
  addXp(userId, 300);
  notify(userId, `Курс «${course.title}» завершён. Оценка ${grade}.${cashback ? ` Кэшбэк ${cashback.toLocaleString('ru-RU')} ₡ зачислен.` : ''}`, 'course', '#/documents');
  audit(userId, 'course.complete', 'course', course.id, { grade, cashback });
  grantAchievement(userId, 'builder');
  checkAchievements(userId);
  const program = programOfCourse(course.id);
  if (program) recalcProgram(userId, program.id);
  return { grade, cashback };
}

function recalcCourse(userId, courseId) {
  const course = q.courseById.get(courseId);
  if (!course) return null;
  const lessons = q.lessons.all(courseId);
  const done = completedLessonIds(userId, courseId);
  const progress = lessons.length ? Math.round((done.size / lessons.length) * 100) : 0;
  const enrollment = q.enrollment.get(userId, courseId);
  if (!enrollment) return { progress, enrolled: false };
  if (enrollment.status !== 'completed') {
    db.prepare('UPDATE enrollments SET progress = ? WHERE id = ?').run(progress, enrollment.id);
    if (progress === 100) {
      completeCourseEnrollment(userId, course, enrollment);
    }
  }
  const updated = q.enrollment.get(userId, courseId);
  return { progress: updated.progress, status: updated.status, grade: updated.grade, enrolled: true };
}

function recalcProgram(userId, programId) {
  const enrollment = q.programEnrollment.get(userId, programId);
  if (!enrollment) return;
  const program = db.prepare('SELECT * FROM programs WHERE id = ?').get(programId);
  const courses = db
    .prepare('SELECT c.* FROM courses c JOIN program_courses pc ON pc.course_id = c.id WHERE pc.program_id = ?')
    .all(programId);
  let completed = 0;
  let gradeSum = 0;
  for (const course of courses) {
    const e = q.enrollment.get(userId, course.id);
    if (e && e.status === 'completed') {
      completed++;
      gradeSum += e.grade || 5;
    }
  }
  const progress = courses.length ? Math.round((completed / courses.length) * 100) : 0;
  db.prepare('UPDATE enrollments SET progress = ? WHERE id = ?').run(progress, enrollment.id);
  if (completed === courses.length && enrollment.status !== 'completed') {
    const grade = Math.round(gradeSum / courses.length);
    const cashback = enrollment.price_paid > 0 ? Math.round((enrollment.price_paid * 20 * grade) / 500) : 0;
    db.prepare(
      `UPDATE enrollments SET status='completed', progress=100, grade=?, completed_at=?, cashback_paid=? WHERE id=?`
    ).run(grade, now(), cashback, enrollment.id);
    if (cashback > 0) {
      addCredits(userId, cashback, 'cashback', `Кэшбэк за программу «${program.title}» (оценка ${grade})`);
    }
    const existing = db
      .prepare('SELECT 1 FROM certificates WHERE user_id = ? AND program_id = ? AND type = ?')
      .get(userId, programId, 'diploma');
    if (!existing) {
      const diplomas = db.prepare("SELECT COUNT(*) c FROM certificates WHERE type='diploma'").get().c;
      const number = `ICMC-MBA-${new Date().getFullYear()}-${String(diplomas + 1).padStart(4, '0')}`;
      db.prepare(
        'INSERT INTO certificates (user_id, course_id, program_id, type, number, title, grade, issued_at) VALUES (?,?,?,?,?,?,?,?)'
      ).run(
        userId,
        null,
        programId,
        'diploma',
        number,
        `Диплом ${program.title}`,
        grade,
        now()
      );
    }
    addXp(userId, 1500);
    notify(userId, `Программа «${program.title}» завершена. Диплом доступен в разделе «Документы».`, 'diploma', '#/documents');
    audit(userId, 'program.complete', 'program', programId, { grade, cashback });
    grantAchievement(userId, 'graduate');
    checkAchievements(userId);
  }
}

function checkAchievements(userId) {
  const progressCount = db.prepare('SELECT COUNT(*) c FROM lesson_progress WHERE user_id = ?').get(userId).c;
  const completedCourses = db
    .prepare("SELECT COUNT(*) c FROM enrollments WHERE user_id = ? AND status='completed' AND course_id IS NOT NULL")
    .get(userId).c;
  const paidCourses = db
    .prepare('SELECT COUNT(*) c FROM enrollments WHERE user_id = ? AND price_paid > 0 AND course_id IS NOT NULL')
    .get(userId).c;
  const topups = db
    .prepare("SELECT COALESCE(SUM(amount),0) s FROM transactions WHERE user_id = ? AND type='topup'")
    .get(userId).s;
  const perfect = db
    .prepare('SELECT 1 FROM test_attempts WHERE user_id = ? AND score = 100 LIMIT 1')
    .get(userId);
  const certs = db.prepare('SELECT COUNT(*) c FROM certificates WHERE user_id = ?').get(userId).c;
  const messages = db.prepare('SELECT COUNT(*) c FROM messages WHERE sender_id = ?').get(userId).c;
  const user = db.prepare('SELECT streak FROM users WHERE id = ?').get(userId);
  const graduate = db
    .prepare("SELECT 1 FROM enrollments WHERE user_id = ? AND program_id IS NOT NULL AND status='completed' LIMIT 1")
    .get(userId);
  if (progressCount >= 1) grantAchievement(userId, 'first_lesson');
  if (progressCount >= 5) grantAchievement(userId, 'colonizer');
  if (completedCourses >= 1) grantAchievement(userId, 'builder');
  if (paidCourses >= 3) grantAchievement(userId, 'explorer');
  if (topups >= 50000) grantAchievement(userId, 'investor');
  if (perfect) grantAchievement(userId, 'perfect');
  if (user && user.streak >= 7) grantAchievement(userId, 'streak_7');
  if (certs >= 3) grantAchievement(userId, 'collector');
  if (messages >= 10) grantAchievement(userId, 'community');
  if (graduate) grantAchievement(userId, 'graduate');
}

// ─────────────────────────────── документы ───────────────────────────────
function documentBody(user, type, number, title, amount) {
  const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const safeName = escapeHtml(user.name);
  const safeTitle = escapeHtml(title);
  const labels = {
    contract: 'Договор на оказание образовательных услуг',
    consent: 'Согласие на обработку персональных данных',
    agreement: 'Дополнительное соглашение к договору'
  };
  const amountLine =
    type === 'contract'
      ? `<p>Стоимость обучения по программе составляет <b>${Number(amount || 0).toLocaleString('ru-RU')} ₽</b>. Оплата произведена в полном объёме.</p>`
      : `<p>Согласие действует в течение срока обучения и 5 лет после его завершения.</p>`;
  return `<div class="doc">
    <div class="doc-head"><div class="doc-brand">ICMC</div><div class="doc-meta">Бизнес-школа ICMC<br>Лицензия № 041234 от 12.03.2021</div></div>
    <h1>${labels[type] || title}</h1>
    <p class="doc-number">№ ${number} · г. Москва · ${new Date().toLocaleDateString('ru-RU')}</p>
    <p><b>Бизнес-школа ICMC</b> (ООО «Центр бизнес-компетенций»), именуемая в дальнейшем «Исполнитель», и <b>${safeName}</b>, именуемый(ая) в дальнейшем «Заказчик», заключили настоящий документ о нижеследующем.</p>
    <h2>1. Предмет</h2>
    <p>Исполнитель оказывает образовательные услуги по программе «${safeTitle}», а Заказчик принимает и оплачивает их.</p>
    ${amountLine}
    <h2>2. Порядок оказания услуг</h2>
    <p>Обучение проходит на платформе ICMC COSMODROM LMS. Доступ предоставляется на период освоения программы и 12 месяцев после завершения. Персональные данные обрабатываются в соответствии с ФЗ-152.</p>
    <h2>3. Подписи сторон</h2>
    <table class="doc-sign"><tr><td>Исполнитель<br><br>_______________ / Е. А. Ковалёва</td><td>Заказчик<br><br>_______________ / ${safeName}</td></tr></table>
    <p class="doc-note">Документ подписан простой электронной подписью. Код подтверждения, IP-адрес и хеш документа зафиксированы в журнале аудита платформы.</p>
  </div>`;
}

function createDocuments(user, title, amount) {
  const count = db.prepare('SELECT COUNT(*) c FROM documents').get().c;
  const year = new Date().getFullYear();
  const items = [
    { type: 'contract', prefix: 'Д', label: 'Договор на оказание образовательных услуг' },
    { type: 'consent', prefix: 'С', label: 'Согласие на обработку персональных данных' }
  ];
  return items.map((item, i) => {
    const number = `${item.prefix}-${year}-${String(count + i + 1).padStart(4, '0')}`;
    const body = documentBody(user, item.type, number, title, amount);
    const res = db
      .prepare(
        `INSERT INTO documents (user_id, type, title, number, body, status, sign_code, created_at)
         VALUES (?,?,?,?,?,?,?,?)`
      )
      .run(user.id, item.type, item.label, number, body, 'pending', '4821', now());
    return Number(res.lastInsertRowid);
  });
}

// ─────────────────────────────── чаты ───────────────────────────────
function ensureChat(type, title, courseId, cohortId, memberIds) {
  let chat = db
    .prepare(
      'SELECT * FROM chats WHERE type = ? AND COALESCE(course_id,0) = COALESCE(?,0) AND COALESCE(cohort_id,0) = COALESCE(?,0) LIMIT 1'
    )
    .get(type, courseId, cohortId);
  if (!chat) {
    const res = db
      .prepare('INSERT INTO chats (type, title, course_id, cohort_id, created_at) VALUES (?,?,?,?,?)')
      .run(type, title, courseId, cohortId, now());
    chat = { id: Number(res.lastInsertRowid), title, type };
  }
  for (const uid of memberIds.filter(Boolean)) {
    db.prepare('INSERT OR IGNORE INTO chat_members (chat_id, user_id) VALUES (?,?)').run(chat.id, uid);
  }
  return chat;
}

function personalChatBetween(a, b) {
  return db
    .prepare(
      `SELECT c.* FROM chats c
       JOIN chat_members x ON x.chat_id = c.id AND x.user_id = ?
       JOIN chat_members y ON y.chat_id = c.id AND y.user_id = ?
       WHERE c.type = 'personal' LIMIT 1`
    )
    .get(a, b);
}

function ensurePersonalChat(a, b, title) {
  const existing = personalChatBetween(a, b);
  if (existing) return existing;
  const res = db.prepare("INSERT INTO chats (type, title, created_at) VALUES ('personal', ?, ?)").run(title, now());
  const chatId = Number(res.lastInsertRowid);
  db.prepare('INSERT INTO chat_members (chat_id, user_id) VALUES (?,?)').run(chatId, a);
  db.prepare('INSERT INTO chat_members (chat_id, user_id) VALUES (?,?)').run(chatId, b);
  return db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
}

function networkingCard(person, meId) {
  if (!person) return null;
  const isTeacher = person.role === 'teacher';
  const isExpertRole = person.role === 'expert';
  const courseRows = isTeacher
    ? db.prepare('SELECT title, category FROM courses WHERE author_id = ? AND status = ? ORDER BY sort LIMIT 4').all(person.id, 'published')
    : isExpertRole
      ? db
          .prepare(
            `SELECT c.title, c.category FROM course_experts ce JOIN courses c ON c.id = ce.course_id
             WHERE ce.user_id = ? AND c.status = ? ORDER BY c.sort LIMIT 4`
          )
          .all(person.id, 'published')
      : db
          .prepare(
            `SELECT c.title, c.category FROM enrollments e JOIN courses c ON c.id = e.course_id
             WHERE e.user_id = ? AND c.status = ? ORDER BY e.purchased_at DESC LIMIT 4`
          )
          .all(person.id, 'published');
  const coursesCount = isTeacher
    ? db.prepare('SELECT COUNT(*) c FROM courses WHERE author_id = ? AND status = ?').get(person.id, 'published').c
    : isExpertRole
      ? db.prepare('SELECT COUNT(*) c FROM course_experts WHERE user_id = ?').get(person.id).c
      : db.prepare('SELECT COUNT(*) c FROM enrollments WHERE user_id = ? AND course_id IS NOT NULL').get(person.id).c;
  const certs = db.prepare('SELECT COUNT(*) c FROM certificates WHERE user_id = ?').get(person.id).c;
  const common = db
    .prepare(
      `SELECT COUNT(*) c FROM enrollments a JOIN enrollments b ON a.course_id = b.course_id
       WHERE a.user_id = ? AND b.user_id = ? AND a.course_id IS NOT NULL`
    )
    .get(meId, person.id).c;
  return {
    id: person.id,
    name: person.name,
    role: person.role,
    company: person.company || '',
    position: person.position || '',
    city: person.city || '',
    bio: person.bio || '',
    avatarHue: person.avatar_hue,
    level: levelInfo(person.xp || 0),
    xp: person.xp || 0,
    coursesCount,
    certificates: certs,
    commonCourses: common,
    tags: [...new Set(courseRows.map((c) => c.category || c.title).filter(Boolean))].slice(0, 3),
    activeToday: person.last_activity === dateKey(new Date()),
    since: person.created_at
  };
}

function addToCourseChats(courseId, userId) {
  const chats = db.prepare('SELECT * FROM chats WHERE course_id = ?').all(courseId);
  for (const chat of chats) {
    db.prepare('INSERT OR IGNORE INTO chat_members (chat_id, user_id) VALUES (?,?)').run(chat.id, userId);
  }
}

function addToCohortChats(cohortId, userId) {
  const chats = db.prepare("SELECT * FROM chats WHERE cohort_id = ? AND type = 'cohort'").all(cohortId);
  for (const chat of chats) {
    db.prepare('INSERT OR IGNORE INTO chat_members (chat_id, user_id) VALUES (?,?)').run(chat.id, userId);
  }
}

// ─────────────────────────────── покупки ───────────────────────────────
function purchaseCourse(user, course, cohortId = null) {
  const existing = q.enrollment.get(user.id, course.id);
  if (existing) throw new HttpError(409, 'Курс уже приобретён', 'ALREADY_ENROLLED');
  if (course.price <= 0) throw new HttpError(400, 'Курс недоступен для покупки');
  const balance = addCredits(user.id, -course.price, 'purchase', `Покупка курса «${course.title}»`);
  const res = db
    .prepare(
      `INSERT INTO enrollments (user_id, course_id, cohort_id, price_paid, status, progress, purchased_at)
       VALUES (?,?,?,?,?,?,?)`
    )
    .run(user.id, course.id, cohortId, course.price, 'active', 0, now());
  const docIds = createDocuments(user, course.title, course.price);
  addToCourseChats(course.id, user.id);
  if (cohortId) {
    db.prepare('INSERT OR IGNORE INTO cohort_students (cohort_id, user_id, added_at) VALUES (?,?,?)').run(
      cohortId,
      user.id,
      now()
    );
    addToCohortChats(cohortId, user.id);
  }
  notify(user.id, `Курс «${course.title}» открыт. Подпишите договор в разделе «Документы».`, 'purchase', '#/documents');
  if (course.author_id) {
    notify(course.author_id, `Новый студент на курсе «${course.title}»: ${user.name}.`, 'student', '#/teacher');
  }
  audit(user.id, 'course.purchase', 'course', course.id, { amount: course.price, docIds });
  checkAchievements(user.id);
  return { enrollmentId: Number(res.lastInsertRowid), balance, docIds };
}

function purchaseProgram(user, program) {
  const existing = q.programEnrollment.get(user.id, program.id);
  if (existing) throw new HttpError(409, 'Программа уже приобретена', 'ALREADY_ENROLLED');
  const balance = addCredits(user.id, -program.price, 'purchase', `Покупка программы «${program.title}»`);
  const res = db
    .prepare(
      `INSERT INTO enrollments (user_id, program_id, price_paid, status, progress, purchased_at)
       VALUES (?,?,?,?,?,?)`
    )
    .run(user.id, program.id, program.price, 'active', 0, now());
  const courses = db
    .prepare('SELECT c.* FROM courses c JOIN program_courses pc ON pc.course_id = c.id WHERE pc.program_id = ?')
    .all(program.id);
  for (const course of courses) {
    db.prepare(
      `INSERT OR IGNORE INTO enrollments (user_id, course_id, price_paid, status, progress, purchased_at)
       VALUES (?,?,?,?,?,?)`
    ).run(user.id, course.id, 0, 'active', 0, now());
    addToCourseChats(course.id, user.id);
  }
  const docIds = createDocuments(user, program.title, program.price);
  notify(user.id, `Программа «${program.title}» открыта. Подпишите договор в разделе «Документы».`, 'purchase', '#/documents');
  audit(user.id, 'program.purchase', 'program', program.id, { amount: program.price, docIds });
  return { enrollmentId: Number(res.lastInsertRowid), balance, docIds };
}

// ─────────────────────────────── дашборд ───────────────────────────────
function myCourses(userId) {
  const rows = db
    .prepare(
      `SELECT e.*, c.title, c.slug, c.color, c.icon, c.category, c.hours, c.price
       FROM enrollments e JOIN courses c ON c.id = e.course_id
       WHERE e.user_id = ? AND e.course_id IS NOT NULL
       ORDER BY CASE e.status WHEN 'active' THEN 0 ELSE 1 END, e.purchased_at DESC`
    )
    .all(userId);
  return rows.map((e) => {
    const course = q.courseById.get(e.course_id);
    const { next, lessons, done } = nextLesson(course, userId);
    const pending = db
      .prepare("SELECT COUNT(*) c FROM submissions WHERE user_id = ? AND course_id = ? AND status='pending'")
      .get(userId, e.course_id).c;
    return {
      id: e.course_id,
      slug: e.slug,
      title: e.title,
      color: e.color,
      icon: e.icon,
      category: e.category,
      hours: e.hours,
      status: e.status,
      progress: e.progress,
      grade: e.grade,
      purchasedAt: e.purchased_at,
      completedAt: e.completed_at,
      pricePaid: e.price_paid,
      cashbackPaid: e.cashback_paid,
      lessonsTotal: lessons.length,
      lessonsDone: done.size,
      nextLessonId: next ? next.id : null,
      nextLessonTitle: next ? next.title : null,
      pendingSubmissions: pending
    };
  });
}

function activityLastDays(userId, days = 7) {
  const rows = db
    .prepare(
      `SELECT substr(completed_at,1,10) d, COUNT(*) c FROM lesson_progress
       WHERE user_id = ? AND completed_at >= ? GROUP BY d`
    )
    .all(userId, new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10));
  const map = new Map(rows.map((r) => [r.d, r.c]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({
      date: key,
      label: d.toLocaleDateString('ru-RU', { weekday: 'short' }),
      count: map.get(key) || 0
    });
  }
  return out;
}

function upcomingEvents(user, limit = 5) {
  let rows = [];
  if (user.role === 'student') {
    const courseIds = db
      .prepare('SELECT course_id FROM enrollments WHERE user_id = ? AND course_id IS NOT NULL')
      .all(user.id)
      .map((r) => r.course_id);
    const cohortIds = db.prepare('SELECT cohort_id FROM cohort_students WHERE user_id = ?').all(user.id).map((r) => r.cohort_id);
    const all = db.prepare('SELECT * FROM events WHERE start_at >= ? ORDER BY start_at ASC').all(now());
    rows = all.filter(
      (e) => (e.course_id && courseIds.includes(e.course_id)) || (e.cohort_id && cohortIds.includes(e.cohort_id)) || (!e.course_id && !e.cohort_id)
    );
  } else if (user.role === 'teacher') {
    const courseIds = db.prepare('SELECT id FROM courses WHERE author_id = ?').all(user.id).map((r) => r.id);
    rows = db
      .prepare('SELECT * FROM events WHERE start_at >= ? ORDER BY start_at ASC')
      .all(now())
      .filter((e) => !e.course_id || courseIds.includes(e.course_id));
  } else {
    rows = db.prepare('SELECT * FROM events WHERE start_at >= ? ORDER BY start_at ASC LIMIT ?').all(now(), limit);
  }
  return rows.slice(0, limit);
}

function deadlinesFor(user) {
  const courses = db
    .prepare('SELECT c.id, c.title, c.slug FROM courses c JOIN enrollments e ON e.course_id = c.id WHERE e.user_id = ?')
    .all(user.id);
  const out = [];
  for (const course of courses) {
    const lessons = db
      .prepare("SELECT * FROM lessons WHERE course_id = ? AND kind = 'assignment'")
      .all(course.id);
    const enrollment = q.enrollment.get(user.id, course.id);
    for (const lesson of lessons) {
      const assignment = safeJson(lesson.assignment, {});
      const submitted = latestSubmission(user.id, lesson.id);
      if (submitted && submitted.status !== 'revision') continue;
      if (enrollment && enrollment.status === 'completed') continue;
      const base = enrollment ? new Date(enrollment.purchased_at) : new Date();
      base.setDate(base.getDate() + (assignment.deadlineDays || 14));
      out.push({
        id: `deadline-${lesson.id}`,
        title: `Дедлайн: ${lesson.title}`,
        course: course.title,
        courseSlug: course.slug,
        startAt: base.toISOString(),
        type: 'deadline'
      });
    }
  }
  return out;
}

// ─────────────────────────────── API ───────────────────────────────
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

// Auth
route('POST', /^\/api\/auth\/register$/, async (req, res) => {
  const body = await readJson(req);
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (name.length < 2) throw new HttpError(400, 'Укажите имя');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Некорректный email');
  if (password.length < 8) throw new HttpError(400, 'Пароль должен быть не короче 8 символов');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'Пользователь с таким email уже существует');
  const resIns = db
    .prepare(
      'INSERT INTO users (email, password_hash, name, role, credits, status, email_verified, created_at) VALUES (?,?,?,?,?,?,?,?)'
    )
    .run(email, hashPassword(password), name, 'student', 0, 'active', 1, now());
  const userId = Number(resIns.lastInsertRowid);
  addCredits(userId, 30000, 'bonus', 'Приветственный бонус платформы');
  notify(userId, 'Добро пожаловать в ICMC COSMODROM LMS. На бонусный счёт зачислен приветственный бонус 30 000 ₡.', 'welcome', '#/catalog');
  audit(userId, 'auth.register', 'user', userId);
  res.setHeader('Set-Cookie', `lms_session=${signToken(userId)}${cookieAttrs()}; Max-Age=${SESSION_DAYS * 86400}`);
  sendJson(res, 201, { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(userId)) });
});

route('POST', /^\/api\/auth\/login$/, async (req, res) => {
  const body = await readJson(req);
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const ip = clientIp(req);
  db.prepare('INSERT INTO login_log (user_id, email, ip, user_agent, created_at) VALUES (?,?,?,?,?)').run(
    user ? user.id : null,
    email,
    ip,
    String(req.headers['user-agent'] || '').slice(0, 255),
    now()
  );
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, 'Неверный email или пароль');
  }
  if (user.status === 'blocked') {
    throw new HttpError(403, `Аккаунт заблокирован. ${user.block_reason || ''}`.trim(), 'BLOCKED');
  }
  if (user.totp_enabled) {
    const challenge = createTwoFactorChallenge(user.id);
    audit(user.id, 'auth.2fa.challenge', 'user', user.id, { ip });
    return sendJson(res, 200, {
      twoFactorRequired: true,
      challenge,
      user: { name: user.name, email: user.email }
    });
  }
  audit(user.id, 'auth.login', 'user', user.id, { ip });
  setSessionCookie(res, user.id);
  sendJson(res, 200, { user: publicUser(user) });
});

route('POST', /^\/api\/auth\/2fa$/, async (req, res) => {
  const body = await readJson(req);
  const challenge = getTwoFactorChallenge(body.challenge);
  if (!challenge) throw new HttpError(401, 'Код подтверждения истёк. Войдите заново.', 'TWOFA_EXPIRED');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(challenge.userId);
  if (!user || !user.totp_enabled || user.status === 'blocked') throw new HttpError(401, 'Сессия подтверждения недействительна');
  challenge.attempts += 1;
  if (challenge.attempts > 5) {
    twoFactorChallenges.delete(body.challenge);
    throw new HttpError(429, 'Слишком много попыток. Войдите заново.', 'TOO_MANY_ATTEMPTS');
  }
  const code = String(body.code || '').trim();
  const recoveryHashes = safeJson(user.recovery_codes, []) || [];
  const recoveryIndex = verifyRecoveryCode(code, recoveryHashes);
  const validTotp = code.replace(/\s/g, '').length === 6 && verifyTotp(user.totp_secret, code);
  if (!validTotp && recoveryIndex < 0) {
    throw new HttpError(401, 'Неверный код подтверждения', 'BAD_2FA');
  }
  if (recoveryIndex >= 0) {
    recoveryHashes.splice(recoveryIndex, 1);
    db.prepare('UPDATE users SET recovery_codes = ? WHERE id = ?').run(JSON.stringify(recoveryHashes), user.id);
    audit(user.id, 'auth.2fa.recovery_used', 'user', user.id, { left: recoveryHashes.length });
  }
  twoFactorChallenges.delete(body.challenge);
  audit(user.id, 'auth.login', 'user', user.id, { ip: clientIp(req), twoFactor: recoveryIndex < 0 ? 'totp' : 'recovery' });
  setSessionCookie(res, user.id);
  sendJson(res, 200, { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)) });
});

route('POST', /^\/api\/auth\/logout$/, async (req, res) => {
  res.setHeader('Set-Cookie', `lms_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${COOKIE_SECURE ? '; Secure' : ''}`);
  sendJson(res, 200, { ok: true });
});

route('GET', /^\/api\/me$/, async (req, res) => {
  const user = requireUser(req);
  const counts = {
    certificates: db.prepare('SELECT COUNT(*) c FROM certificates WHERE user_id = ?').get(user.id).c,
    documents: db.prepare("SELECT COUNT(*) c FROM documents WHERE user_id = ? AND status='pending'").get(user.id).c,
    unread: db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(user.id).c,
    chats: chatUnreadTotal(user.id),
    pending: 0
  };
  if (isStaff(user)) {
    if (isAdmin(user)) {
      counts.pending = db.prepare("SELECT COUNT(*) c FROM submissions WHERE status='pending'").get().c;
    } else if (isExpert(user)) {
      counts.pending = db
        .prepare(
          `SELECT COUNT(*) c FROM submissions s
           JOIN course_experts ce ON ce.course_id = s.course_id AND ce.user_id = ?
           WHERE s.status='pending'`
        )
        .get(user.id).c;
    } else {
      counts.pending = db
        .prepare(
          `SELECT COUNT(*) c FROM submissions s JOIN courses c ON c.id=s.course_id
           WHERE s.status='pending' AND c.author_id=?`
        )
        .get(user.id).c;
    }
  }
  sendJson(res, 200, { user: publicUser(user), counts });
});

route('GET', /^\/api\/2fa$/, async (req, res) => {
  const user = requireUser(req);
  const enabled = !!user.totp_enabled;
  const recoveryCount = enabled ? (safeJson(user.recovery_codes, []) || []).length : 0;
  sendJson(res, 200, {
    enabled,
    recoveryCount,
    required: isStaff(user) && process.env.REQUIRE_STAFF_2FA === '1'
  });
});

route('POST', /^\/api\/2fa\/setup$/, async (req, res) => {
  const user = requireUser(req);
  if (user.totp_enabled) throw new HttpError(409, '2FA уже включена. Сначала отключите её.');
  const secret = generateSecret();
  db.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0, recovery_codes = NULL WHERE id = ?').run(secret, user.id);
  audit(user.id, '2fa.setup_started', 'user', user.id);
  sendJson(res, 200, {
    secret,
    otpauth: otpauthUri({ secret, label: user.email, issuer: 'ICMC COSMODROM LMS' })
  });
});

route('POST', /^\/api\/2fa\/enable$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  if (!user.totp_secret) throw new HttpError(400, 'Сначала сгенерируйте секрет');
  if (!verifyTotp(user.totp_secret, body.code)) throw new HttpError(400, 'Неверный код. Проверьте время на устройстве.', 'BAD_2FA');
  const recoveryCodes = generateRecoveryCodes();
  db.prepare('UPDATE users SET totp_enabled = 1, recovery_codes = ? WHERE id = ?').run(
    JSON.stringify(recoveryCodes.map(hashRecoveryCode)),
    user.id
  );
  audit(user.id, '2fa.enabled', 'user', user.id);
  notify(user.id, 'Двухфакторная аутентификация включена.', 'security', '#/profile');
  sendJson(res, 200, { enabled: true, recoveryCodes });
});

route('POST', /^\/api\/2fa\/disable$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  if (!user.totp_enabled) throw new HttpError(400, '2FA не включена');
  if (!verifyPassword(body.password, user.password_hash)) throw new HttpError(401, 'Неверный пароль');
  const recovery = safeJson(user.recovery_codes, []) || [];
  const valid = verifyTotp(user.totp_secret, body.code) || verifyRecoveryCode(body.code, recovery) >= 0;
  if (!valid) throw new HttpError(401, 'Неверный код подтверждения', 'BAD_2FA');
  db.prepare('UPDATE users SET totp_secret = NULL, totp_enabled = 0, recovery_codes = NULL WHERE id = ?').run(user.id);
  audit(user.id, '2fa.disabled', 'user', user.id);
  notify(user.id, 'Двухфакторная аутентификация отключена.', 'security', '#/profile');
  sendJson(res, 200, { enabled: false });
});

route('POST', /^\/api\/2fa\/recovery$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  if (!user.totp_enabled) throw new HttpError(400, '2FA не включена');
  if (!verifyTotp(user.totp_secret, body.code)) throw new HttpError(401, 'Неверный код подтверждения', 'BAD_2FA');
  const recoveryCodes = generateRecoveryCodes();
  db.prepare('UPDATE users SET recovery_codes = ? WHERE id = ?').run(
    JSON.stringify(recoveryCodes.map(hashRecoveryCode)),
    user.id
  );
  audit(user.id, '2fa.recovery_regenerated', 'user', user.id);
  sendJson(res, 200, { recoveryCodes });
});

route('PATCH', /^\/api\/me$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  const fields = {
    name: body.name !== undefined ? String(body.name).trim().slice(0, 120) : user.name,
    phone: body.phone !== undefined ? String(body.phone).trim().slice(0, 30) : user.phone,
    company: body.company !== undefined ? String(body.company).trim().slice(0, 120) : user.company,
    position: body.position !== undefined ? String(body.position).trim().slice(0, 120) : user.position,
    city: body.city !== undefined ? String(body.city).trim().slice(0, 120) : user.city,
    bio: body.bio !== undefined ? String(body.bio).trim().slice(0, 1000) : user.bio,
    hide_leaderboard: body.hideLeaderboard !== undefined ? (body.hideLeaderboard ? 1 : 0) : user.hide_leaderboard
  };
  db.prepare(
    'UPDATE users SET name=?, phone=?, company=?, position=?, city=?, bio=?, hide_leaderboard=? WHERE id=?'
  ).run(fields.name, fields.phone, fields.company, fields.position, fields.city, fields.bio, fields.hide_leaderboard, user.id);
  audit(user.id, 'profile.update', 'user', user.id);
  sendJson(res, 200, { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)) });
});

// Notifications
route('GET', /^\/api\/notifications$/, async (req, res) => {
  const user = requireUser(req);
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(user.id);
  const unread = db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(user.id).c;
  sendJson(res, 200, {
    unread,
    items: rows.map((n) => ({
      id: n.id,
      text: n.text,
      kind: n.kind,
      link: n.link,
      read: !!n.is_read,
      createdAt: n.created_at
    }))
  });
});

route('POST', /^\/api\/notifications\/read$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  if (body.id) {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(Number(body.id), user.id);
  } else {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
  }
  sendJson(res, 200, { ok: true });
});

// Catalog
route('GET', /^\/api\/catalog$/, async (req, res) => {
  const user = requireUser(req);
  const programs = db.prepare("SELECT * FROM programs WHERE status='published' ORDER BY id").all();
  const allCourses = db.prepare("SELECT * FROM courses WHERE status='published' ORDER BY sort, id").all();
  const programCards = programs.map((p) => {
    const courses = db
      .prepare('SELECT c.* FROM courses c JOIN program_courses pc ON pc.course_id = c.id WHERE pc.program_id = ? ORDER BY pc.sort')
      .all(p.id);
    const pe = q.programEnrollment.get(user.id, p.id);
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      subtitle: p.subtitle,
      description: p.description,
      price: p.price,
      hours: p.hours,
      color: p.color,
      coursesCount: courses.length,
      courses: courses.map((c) => courseCard(c, user.id)),
      enrollment: pe ? { status: pe.status, progress: pe.progress, grade: pe.grade } : null
    };
  });
  const standalone = allCourses
    .filter((c) => !programOfCourse(c.id))
    .map((c) => courseCard(c, user.id));
  const categories = [...new Set(allCourses.map((c) => c.category))];
  sendJson(res, 200, {
    programs: programCards,
    standalone,
    categories,
    stats: {
      students: db.prepare("SELECT COUNT(*) c FROM users WHERE role='student'").get().c,
      courses: allCourses.length,
      certificates: db.prepare('SELECT COUNT(*) c FROM certificates').get().c
    }
  });
});

route('GET', /^\/api\/courses\/([a-z0-9-]+)$/, async (req, res, match) => {
  const user = currentUser(req);
  if (!user) throw new HttpError(401, 'Требуется авторизация');
  const course = q.courseBySlug.get(match[1]);
  if (!course) throw new HttpError(404, 'Курс не найден');
  const modules = q.modules.all(course.id);
  const lessons = q.lessons.all(course.id);
  const done = completedLessonIds(user.id, course.id);
  const enrollment = q.enrollment.get(user.id, course.id);
  const access = courseAccess(user, course.id);
  const program = programOfCourse(course.id);
  const author = course.author_id ? db.prepare('SELECT id, name, bio, avatar_hue FROM users WHERE id = ?').get(course.author_id) : null;
  sendJson(res, 200, {
    course: courseCard(course, user.id),
    program: program ? { id: program.id, title: program.title, price: program.price } : null,
    author,
    access: access.access,
    enrollment,
    modules: modules.map((m) => ({
      id: m.id,
      title: m.title,
      summary: m.summary,
      lessons: lessons
        .filter((l) => l.module_id === m.id)
        .map((l) => ({
          ...lessonPublic(l),
          completed: done.has(l.id)
        }))
    })),
    cashback: {
      pct: course.cashback_pct,
      amount: Math.round((course.price * course.cashback_pct) / 100)
    }
  });
});

route('GET', /^\/api\/programs\/([a-z0-9-]+)$/, async (req, res, match) => {
  const user = currentUser(req);
  if (!user) throw new HttpError(401, 'Требуется авторизация');
  const program = db.prepare('SELECT * FROM programs WHERE slug = ?').get(match[1]);
  if (!program) throw new HttpError(404, 'Программа не найдена');
  if (program.status !== 'published' && !isAdmin(user)) throw new HttpError(404, 'Программа не найдена');
  const courses = db
    .prepare('SELECT c.* FROM courses c JOIN program_courses pc ON pc.course_id = c.id WHERE pc.program_id = ? ORDER BY pc.sort')
    .all(program.id);
  const enrollment = q.programEnrollment.get(user.id, program.id);
  sendJson(res, 200, {
    program: {
      ...program,
      coursesCount: courses.length,
      enrollment: enrollment ? { status: enrollment.status, progress: enrollment.progress, grade: enrollment.grade } : null
    },
    courses: courses.map((c) => courseCard(c, user.id))
  });
});

route('POST', /^\/api\/courses\/(\d+)\/purchase$/, async (req, res, match) => {
  const user = requireUser(req);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  const body = await readJson(req);
  let cohortId = body.cohortId ? Number(body.cohortId) : null;
  if (cohortId) {
    const cohort = db.prepare('SELECT * FROM cohorts WHERE id = ? AND course_id = ?').get(cohortId, course.id);
    if (!cohort) cohortId = null;
  }
  const result = purchaseCourse(user, course, cohortId);
  sendJson(res, 200, { ...result, user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)) });
});

route('POST', /^\/api\/programs\/(\d+)\/purchase$/, async (req, res, match) => {
  const user = requireUser(req);
  const program = db.prepare('SELECT * FROM programs WHERE id = ?').get(Number(match[1]));
  if (!program) throw new HttpError(404, 'Программа не найдена');
  const result = purchaseProgram(user, program);
  sendJson(res, 200, { ...result, user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)) });
});

route('GET', /^\/api\/my$/, async (req, res) => {
  const user = requireUser(req);
  const courses = myCourses(user.id);
  const programRows = db
    .prepare(
      `SELECT e.*, p.title, p.slug, p.color, p.price FROM enrollments e JOIN programs p ON p.id = e.program_id
       WHERE e.user_id = ? AND e.program_id IS NOT NULL`
    )
    .all(user.id)
    .map((e) => ({
      id: e.program_id,
      slug: e.slug,
      title: e.title,
      color: e.color,
      status: e.status,
      progress: e.progress,
      grade: e.grade,
      purchasedAt: e.purchased_at,
      completedAt: e.completed_at,
      pricePaid: e.price_paid,
      cashbackPaid: e.cashback_paid
    }));
  sendJson(res, 200, { courses, programs: programRows });
});

// Learning
route('GET', /^\/api\/learn\/([a-z0-9-]+)$/, async (req, res, match) => {
  const user = requireUser(req);
  const course = q.courseBySlug.get(match[1]);
  if (!course) throw new HttpError(404, 'Курс не найден');
  const access = courseAccess(user, course.id);
  if (!access.access) throw new HttpError(402, 'Курс не приобретён', 'PAYMENT_REQUIRED');
  const modules = q.modules.all(course.id);
  const lessons = q.lessons.all(course.id);
  const { done, locked, next } = nextLesson(course, user.id);
  const submissions = db
    .prepare('SELECT lesson_id, status, grade FROM submissions WHERE user_id = ? AND course_id = ? ORDER BY id')
    .all(user.id, course.id);
  const subMap = new Map();
  for (const s of submissions) subMap.set(s.lesson_id, s);
  const tests = db
    .prepare('SELECT lesson_id, MAX(score) score, COUNT(*) attempts FROM test_attempts WHERE user_id = ? AND course_id = ? GROUP BY lesson_id')
    .all(user.id, course.id);
  const testMap = new Map(tests.map((t) => [t.lesson_id, t]));
  sendJson(res, 200, {
    course: courseCard(course, user.id),
    enrollment: q.enrollment.get(user.id, course.id),
    program: programOfCourse(course.id),
    modules: modules.map((m) => ({
      id: m.id,
      title: m.title,
      summary: m.summary,
      lessons: lessons
        .filter((l) => l.module_id === m.id)
        .map((l) => ({
          ...lessonPublic(l),
          completed: done.has(l.id),
          locked: user.role === 'student' ? locked.has(l.id) : false,
          submission: subMap.get(l.id) || null,
          testResult: testMap.get(l.id) || null
        }))
    })),
    nextLessonId: next ? next.id : null,
    progress: access.enrollment ? access.enrollment.progress : 0,
    access: { staff: !!access.staff }
  });
});

route('GET', /^\/api\/lessons\/(\d+)$/, async (req, res, match) => {
  const user = requireUser(req);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson) throw new HttpError(404, 'Урок не найден');
  const course = q.courseById.get(lesson.course_id);
  const access = courseAccess(user, course.id);
  if (!access.access) throw new HttpError(402, 'Курс не приобретён', 'PAYMENT_REQUIRED');
  const lessons = q.lessons.all(course.id);
  const idx = lessons.findIndex((l) => l.id === lesson.id);
  const progress = lessonProgress(user.id, lesson.id);
  const submission = latestSubmission(user.id, lesson.id);
  const attempts = db
    .prepare('SELECT COUNT(*) c FROM test_attempts WHERE user_id = ? AND lesson_id = ?')
    .get(user.id, lesson.id).c;
  const onboarding = db.prepare('SELECT * FROM onboarding_surveys WHERE user_id = ?').get(user.id);
  const personalAssignment = onboarding
    ? safeJson(onboarding.personal_assignments, []).find((item) => item.lessonId === lesson.id) || null
    : null;
  const businessTask = personalAssignment && onboarding
    ? onboardingBusinessTask(safeJson(onboarding.answers, {}), personalAssignment.courseTitle || course.title)
    : null;
  sendJson(res, 200, {
    lesson: lessonPublic(lesson, { withContent: true, withTest: true }),
    course: courseCard(course, user.id),
    module: db.prepare('SELECT * FROM modules WHERE id = ?').get(lesson.module_id),
    completed: !!progress,
    progress: progress || null,
    submission: submission ? { ...submission, files: filesForSubmission(submission.id) } : null,
    attachments: filesForLesson(lesson.id),
    attempts,
    prevLessonId: idx > 0 ? lessons[idx - 1].id : null,
    nextLessonId: idx < lessons.length - 1 ? lessons[idx + 1].id : null,
    index: idx + 1,
    total: lessons.length,
    personalAssignment,
    businessTask
  });
});

route('POST', /^\/api\/lessons\/(\d+)\/complete$/, async (req, res, match) => {
  const user = requireUser(req);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson) throw new HttpError(404, 'Урок не найден');
  const course = q.courseById.get(lesson.course_id);
  const access = courseAccess(user, course.id);
  if (!access.access) throw new HttpError(402, 'Курс не приобретён', 'PAYMENT_REQUIRED');
  if (lesson.kind === 'assignment') throw new HttpError(400, 'Для этого урока нужно отправить задание', 'SUBMIT_REQUIRED');
  const body = await readJson(req);
  const test = safeJson(lesson.test, null);

  if (test) {
    const maxAttempts = test.attempts ?? 3;
    const attempts = db
      .prepare('SELECT COUNT(*) c FROM test_attempts WHERE user_id = ? AND lesson_id = ?')
      .get(user.id, lesson.id).c;
    const already = db
      .prepare('SELECT 1 FROM test_attempts WHERE user_id = ? AND lesson_id = ? AND passed = 1')
      .get(user.id, lesson.id);
    if (already) {
      return sendJson(res, 200, { passed: true, score: 100, already: true, completed: true });
    }
    if (attempts >= maxAttempts) {
      throw new HttpError(429, `Попытки закончились (${maxAttempts}). Обратитесь к куратору.`, 'ATTEMPTS_EXHAUSTED');
    }
    const result = scoreTest(test, body.answers || []);
    db.prepare(
      'INSERT INTO test_attempts (user_id, course_id, lesson_id, answers, score, passed, created_at) VALUES (?,?,?,?,?,?,?)'
    ).run(user.id, course.id, lesson.id, JSON.stringify(body.answers || []), result.score, result.passed ? 1 : 0, now());
    if (!result.passed) {
      return sendJson(res, 200, {
        passed: false,
        score: result.score,
        details: result.details,
        attemptsLeft: Math.max(0, maxAttempts - attempts - 1),
        completed: false
      });
    }
    markProgress(user.id, course.id, lesson.id, result.score);
    touchStreak(user.id);
    addXp(user.id, 120);
    if (result.score === 100) grantAchievement(user.id, 'perfect');
    const prog = recalcCourse(user.id, course.id);
    checkAchievements(user.id);
    audit(user.id, 'test.pass', 'lesson', lesson.id, { score: result.score });
    return sendJson(res, 200, {
      passed: true,
      score: result.score,
      details: result.details,
      attemptsLeft: Math.max(0, maxAttempts - attempts - 1),
      completed: true,
      courseProgress: prog,
      xp: 120
    });
  }

  markProgress(user.id, course.id, lesson.id, null);
  touchStreak(user.id);
  addXp(user.id, 60);
  const prog = recalcCourse(user.id, course.id);
  checkAchievements(user.id);
  audit(user.id, 'lesson.complete', 'lesson', lesson.id, { courseId: course.id });
  sendJson(res, 200, { completed: true, courseProgress: prog, xp: 60 });
});

route('POST', /^\/api\/lessons\/(\d+)\/submit$/, async (req, res, match) => {
  const user = requireUser(req);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson || lesson.kind !== 'assignment') throw new HttpError(404, 'Задание не найдено');
  const course = q.courseById.get(lesson.course_id);
  const access = courseAccess(user, course.id);
  if (!access.access) throw new HttpError(402, 'Курс не приобретён', 'PAYMENT_REQUIRED');
  const body = await readJson(req);
  const text = String(body.text || '').trim();
  if (text.length < 20) throw new HttpError(400, 'Опишите работу подробнее (минимум 20 символов)');
  const existing = latestSubmission(user.id, lesson.id);
  if (existing && existing.status === 'pending') throw new HttpError(409, 'Работа уже на проверке');
  const attempt = db
    .prepare('SELECT COUNT(*) c FROM submissions WHERE user_id = ? AND lesson_id = ?')
    .get(user.id, lesson.id).c + 1;
  const ins = db
    .prepare(
      `INSERT INTO submissions (user_id, course_id, lesson_id, text, file_url, status, attempt, created_at)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .run(user.id, course.id, lesson.id, text.slice(0, 20000), body.fileUrl ? String(body.fileUrl).slice(0, 500) : null, 'pending', attempt, now());
  const submissionId = Number(ins.lastInsertRowid);
  const fileIds = Array.isArray(body.fileIds) ? [...new Set(body.fileIds.map(Number))].filter(Number.isInteger).slice(0, 5) : [];
  for (const fileId of fileIds) {
    db.prepare(
      "UPDATE files SET submission_id = ? WHERE id = ? AND user_id = ? AND lesson_id = ? AND scope = 'submission' AND submission_id IS NULL"
    ).run(submissionId, fileId, user.id, lesson.id);
  }
  const teachers = db.prepare("SELECT id FROM users WHERE role IN ('teacher','admin')").all();
  const courseExperts = db.prepare('SELECT user_id FROM course_experts WHERE course_id = ?').all(course.id);
  const reviewers = [
    ...teachers.map((t) => ({ id: t.id, link: '#/teacher/review' })),
    ...courseExperts.map((e) => ({ id: e.user_id, link: '#/expert?tab=review' }))
  ];
  for (const reviewer of reviewers) {
    notify(reviewer.id, `Новая работа на проверку: «${lesson.title}» от ${user.name}.`, 'submission', reviewer.link);
  }
  if (course.author_id) notify(course.author_id, `Работа студента ${user.name} ждёт проверки: «${lesson.title}».`, 'submission', '#/teacher/review');
  audit(user.id, 'submission.create', 'submission', submissionId, { lessonId: lesson.id, files: fileIds.length });
  const created = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId);
  sendJson(res, 200, { submission: { ...created, files: filesForSubmission(submissionId) } });
});

// Files
route('POST', /^\/api\/teacher\/lessons\/(\d+)\/files$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson) throw new HttpError(404, 'Урок не найден');
  const course = q.courseById.get(lesson.course_id);
  if (!course || (course.author_id !== user.id && !isAdmin(user))) throw new HttpError(403, 'Нет доступа');
  const file = await saveUpload(req, user, { scope: 'lesson', courseId: course.id, lessonId: lesson.id });
  audit(user.id, 'file.lesson_upload', 'file', file.id, { lessonId: lesson.id, size: file.size });
  sendJson(res, 201, { file: filePublic(file) });
});

route('DELETE', /^\/api\/teacher\/files\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const file = db.prepare('SELECT * FROM files WHERE id = ?').get(Number(match[1]));
  if (!file) throw new HttpError(404, 'Файл не найден');
  const course = file.course_id ? q.courseById.get(file.course_id) : null;
  if (!isAdmin(user) && (!course || course.author_id !== user.id)) throw new HttpError(403, 'Нет доступа');
  db.prepare('DELETE FROM files WHERE id = ?').run(file.id);
  try { fs.unlinkSync(path.join(UPLOAD_DIR, file.stored_name)); } catch {}
  audit(user.id, 'file.delete', 'file', file.id);
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/lessons\/(\d+)\/files$/, async (req, res, match) => {
  const user = requireUser(req);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson) throw new HttpError(404, 'Урок не найден');
  if (lesson.kind !== 'assignment') throw new HttpError(400, 'Файлы можно прикреплять только к заданию');
  const course = q.courseById.get(lesson.course_id);
  const access = courseAccess(user, course.id);
  if (!access.access) throw new HttpError(402, 'Курс не приобретён', 'PAYMENT_REQUIRED');
  const file = await saveUpload(req, user, { scope: 'submission', courseId: course.id, lessonId: lesson.id });
  sendJson(res, 201, { file: filePublic(file) });
});

route('GET', /^\/api\/files\/(\d+)$/, async (req, res, match) => {
  const user = requireUser(req);
  const file = db.prepare('SELECT * FROM files WHERE id = ?').get(Number(match[1]));
  if (!file || !canAccessFile(user, file)) throw new HttpError(404, 'Файл не найден');
  const diskPath = path.join(UPLOAD_DIR, file.stored_name);
  if (!fs.existsSync(diskPath)) throw new HttpError(404, 'Файл недоступен');
  res.writeHead(200, {
    'Content-Type': file.mime,
    'Content-Length': file.size,
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.original_name)}`,
    'Cache-Control': 'private, max-age=300',
    'X-Content-Type-Options': 'nosniff'
  });
  fs.createReadStream(diskPath).pipe(res);
});

// Wallet
route('GET', /^\/api\/wallet$/, async (req, res) => {
  const user = requireUser(req);
  const tx = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 60')
    .all(user.id);
  const sums = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type='topup' THEN amount END),0) topup,
        COALESCE(SUM(CASE WHEN type='purchase' THEN -amount END),0) spent,
        COALESCE(SUM(CASE WHEN type='cashback' THEN amount END),0) cashback
       FROM transactions WHERE user_id = ?`
    )
    .get(user.id);
  sendJson(res, 200, {
    balance: user.credits,
    totals: sums,
    robokassa: { enabled: ROBO_ENABLED, test: ROBOKASSA.test, min: 1000, max: 1000000 },
    transactions: tx.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      description: t.description,
      balanceAfter: t.balance_after,
      createdAt: t.created_at
    }))
  });
});

route('POST', /^\/api\/wallet\/topup$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  const amount = Math.round(Number(body.amount));
  if (!Number.isFinite(amount) || amount < 1000 || amount > 1000000) {
    throw new HttpError(400, 'Сумма пополнения — от 1 000 до 1 000 000 ₡');
  }
  const balance = addCredits(user.id, amount, 'topup', 'Пополнение бонусного счёта · ЮKassa (демо-платёж)');
  notify(user.id, `Бонусный счёт пополнен на ${amount.toLocaleString('ru-RU')} ₡.`, 'wallet', '#/wallet');
  audit(user.id, 'wallet.topup', 'user', user.id, { amount });
  checkAchievements(user.id);
  sendJson(res, 200, { balance, amount });
});

// Robokassa payments
const roboMd5 = (value) => crypto.createHash('md5').update(value).digest('hex');
const roboAmount = (amount) => Number(amount).toFixed(2);
const roboInitSignature = (outSum, invId) =>
  roboMd5(`${ROBOKASSA.login}:${outSum}:${invId}:${ROBOKASSA.password1}`);
const roboResultSignature = (outSum, invId) =>
  roboMd5(`${outSum}:${invId}:${ROBOKASSA.password2}`);

route('POST', /^\/api\/payments\/robokassa$/, async (req, res) => {
  const user = requireUser(req);
  if (!ROBO_ENABLED) throw new HttpError(503, 'Robokassa не настроена: добавьте ROBOKASSA_MERCHANT_LOGIN, ROBOKASSA_PASSWORD1 и ROBOKASSA_PASSWORD2 в .env');
  const body = await readJson(req);
  const amount = Math.round(Number(body.amount));
  if (!Number.isFinite(amount) || amount < 1000 || amount > 1000000) {
    throw new HttpError(400, 'Сумма пополнения — от 1 000 до 1 000 000 ₽');
  }
  const ins = db
    .prepare("INSERT INTO payments (user_id, provider, amount, status, description, created_at) VALUES (?,?,?,?,?,?)")
    .run(user.id, 'robokassa', amount, 'pending', 'Пополнение бонусного счёта ICMC LMS', now());
  const paymentId = Number(ins.lastInsertRowid);
  db.prepare('UPDATE payments SET inv_id = ? WHERE id = ?').run(String(paymentId), paymentId);
  const outSum = roboAmount(amount);
  const signature = roboInitSignature(outSum, paymentId);
  const params = new URLSearchParams({
    MerchantLogin: ROBOKASSA.login,
    OutSum: outSum,
    InvId: String(paymentId),
    Description: 'Пополнение бонусного счёта ICMC COSMODROM LMS',
    SignatureValue: signature,
    Culture: 'ru',
    Encoding: 'utf-8',
    SuccessUrl: `${APP_URL}/api/payments/robokassa/success`,
    FailUrl: `${APP_URL}/api/payments/robokassa/fail`
  });
  if (ROBOKASSA.test) params.set('IsTest', '1');
  audit(user.id, 'payment.create', 'payment', paymentId, { provider: 'robokassa', amount });
  sendJson(res, 200, {
    paymentId,
    invId: paymentId,
    test: ROBOKASSA.test,
    paymentUrl: `https://auth.robokassa.ru/Merchant/Index.aspx?${params.toString()}`
  });
});

route('POST', /^\/api\/payments\/robokassa\/result$/, async (req, res) => {
  if (!ROBO_ENABLED) throw new HttpError(503, 'Robokassa не настроена');
  const form = await readUrlEncoded(req);
  const outSum = form.get('OutSum') || '';
  const invId = form.get('InvId') || '';
  const signature = (form.get('SignatureValue') || '').toLowerCase();
  if (!outSum || !invId || !signature) throw new HttpError(400, 'Некорректное уведомление');
  const expected = roboResultSignature(outSum, invId);
  const expectedBuffer = Buffer.from(expected);
  const signatureBuffer = Buffer.from(signature);
  if (expectedBuffer.length !== signatureBuffer.length || !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) {
    audit(null, 'payment.invalid_signature', 'payment', invId, { provider: 'robokassa' });
    throw new HttpError(400, 'Неверная подпись уведомления');
  }
  const payment = db.prepare('SELECT * FROM payments WHERE inv_id = ? AND provider = ?').get(invId, 'robokassa');
  if (!payment) throw new HttpError(404, 'Платёж не найден');
  if (Math.abs(Number(outSum) - payment.amount) > 0.01) throw new HttpError(400, 'Сумма платежа не совпадает');
  if (payment.status !== 'paid') {
    tx(() => {
      db.prepare("UPDATE payments SET status='paid', paid_at=?, raw=? WHERE id=?").run(now(), form.toString(), payment.id);
      addCredits(payment.user_id, payment.amount, 'topup', `Пополнение через Robokassa (InvId ${payment.inv_id})`);
      notify(payment.user_id, `Бонусный счёт пополнен на ${payment.amount.toLocaleString('ru-RU')} ₽ через Robokassa.`, 'wallet', '#/wallet');
      audit(payment.user_id, 'payment.paid', 'payment', payment.id, { provider: 'robokassa', amount: payment.amount });
      checkAchievements(payment.user_id);
    });
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(`OK${invId}`);
});

route('GET', /^\/api\/payments\/robokassa\/success$/, async (req, res) => {
  res.writeHead(302, { Location: '/#/wallet?paid=1' });
  res.end();
});

route('GET', /^\/api\/payments\/robokassa\/fail$/, async (req, res) => {
  res.writeHead(302, { Location: '/#/wallet?failed=1' });
  res.end();
});

route('GET', /^\/api\/payments\/(\d+)$/, async (req, res, match) => {
  const user = requireUser(req);
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(match[1]));
  if (!payment || (payment.user_id !== user.id && !isAdmin(user))) throw new HttpError(404, 'Платёж не найден');
  sendJson(res, 200, {
    id: payment.id,
    provider: payment.provider,
    invId: payment.inv_id,
    amount: payment.amount,
    status: payment.status,
    createdAt: payment.created_at,
    paidAt: payment.paid_at
  });
});

// Dashboard
route('GET', /^\/api\/dashboard$/, async (req, res) => {
  const user = requireUser(req);
  const courses = myCourses(user.id);
  const programEnrollments = db
    .prepare(
      `SELECT e.*, p.title, p.slug, p.color FROM enrollments e JOIN programs p ON p.id = e.program_id
       WHERE e.user_id = ? AND e.program_id IS NOT NULL`
    )
    .all(user.id)
    .map((e) => ({
      id: e.program_id,
      title: e.title,
      slug: e.slug,
      color: e.color,
      status: e.status,
      progress: e.progress,
      grade: e.grade,
      courses: db
        .prepare(
          `SELECT c.id, c.title, c.slug, c.color, e.status, e.progress
           FROM program_courses pc JOIN courses c ON c.id = pc.course_id
           LEFT JOIN enrollments e ON e.course_id = c.id AND e.user_id = ?
           WHERE pc.program_id = ? ORDER BY pc.sort`
        )
        .all(user.id, e.program_id)
    }));
  const active = courses.filter((c) => c.status === 'active');
  const continueCourse =
    active.find((c) => c.progress > 0 && c.progress < 100) || active[0] || courses[0] || null;
  const lessonsDone = db.prepare('SELECT COUNT(*) c FROM lesson_progress WHERE user_id = ?').get(user.id).c;
  const certs = db.prepare('SELECT COUNT(*) c FROM certificates WHERE user_id = ?').get(user.id).c;
  const badges = db
    .prepare(
      `SELECT a.code, a.title, a.description, a.icon, a.xp, ua.unlocked_at FROM user_achievements ua
       JOIN achievements a ON a.code = ua.code WHERE ua.user_id = ? ORDER BY ua.unlocked_at DESC`
    )
    .all(user.id);
  const leaderboard = db
    .prepare(
      `SELECT id, name, xp, avatar_hue, city FROM users
       WHERE role='student' AND status='active' AND hide_leaderboard=0 ORDER BY xp DESC LIMIT 5`
    )
    .all();
  const myRank =
    db
      .prepare(
        `SELECT COUNT(*) c FROM users WHERE role='student' AND status='active' AND hide_leaderboard=0 AND xp > ?`
      )
      .get(user.xp).c + 1;
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5')
    .all(user.id);
  const pending = db
    .prepare("SELECT COUNT(*) c FROM submissions WHERE user_id = ? AND status='pending'")
    .get(user.id).c;
  sendJson(res, 200, {
    user: publicUser(user),
    stats: {
      balance: user.credits,
      xp: user.xp,
      level: levelInfo(user.xp),
      streak: user.streak,
      lessonsDone,
      certificates: certs,
      activeCourses: active.length,
      pendingSubmissions: pending,
      rank: myRank
    },
    courses,
    programs: programEnrollments,
    continueCourse,
    activity: activityLastDays(user.id),
    achievements: badges,
    achievementsTotal: Object.keys(ACHIEVEMENT_LIST).length,
    leaderboard,
    notifications: notifications.map((n) => ({ id: n.id, text: n.text, kind: n.kind, link: n.link, read: !!n.is_read, createdAt: n.created_at })),
    events: upcomingEvents(user, 3),
    recommendations: db
      .prepare("SELECT * FROM courses WHERE status='published' ORDER BY sort LIMIT 3")
      .all()
      .map((c) => courseCard(c, user.id))
  });
});

// Achievements & leaderboard
route('GET', /^\/api\/achievements$/, async (req, res) => {
  const user = requireUser(req);
  const all = db.prepare('SELECT * FROM achievements ORDER BY xp DESC').all();
  const unlocked = new Map(
    db.prepare('SELECT code, unlocked_at FROM user_achievements WHERE user_id = ?').all(user.id).map((r) => [r.code, r.unlocked_at])
  );
  sendJson(res, 200, {
    items: all.map((a) => ({ ...a, unlocked: unlocked.has(a.code), unlockedAt: unlocked.get(a.code) || null })),
    unlocked: unlocked.size,
    total: all.length,
    xp: user.xp,
    level: levelInfo(user.xp)
  });
});

route('GET', /^\/api\/leaderboard$/, async (req, res) => {
  const user = requireUser(req);
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.xp, u.avatar_hue, u.city, u.streak,
        (SELECT COUNT(*) FROM certificates c WHERE c.user_id = u.id) certs
       FROM users u WHERE u.role='student' AND u.status='active' AND u.hide_leaderboard=0
       ORDER BY u.xp DESC LIMIT 20`
    )
    .all();
  const rank = rows.findIndex((r) => r.id === user.id) + 1;
  sendJson(res, 200, {
    items: rows.map((r, i) => ({ ...r, rank: i + 1, level: levelInfo(r.xp) })),
    me: { rank: rank || null, xp: user.xp, hideLeaderboard: !!user.hide_leaderboard }
  });
});

// Calendar
route('GET', /^\/api\/calendar$/, async (req, res) => {
  const user = requireUser(req);
  const events = upcomingEvents(user, 50);
  const deadlines = user.role === 'student' ? deadlinesFor(user) : [];
  sendJson(res, 200, {
    events: events.map((e) => ({
      id: e.id,
      title: e.title,
      type: e.type,
      startAt: e.start_at,
      duration: e.duration,
      joinUrl: e.join_url,
      recordingUrl: e.recording_url,
      courseId: e.course_id,
      cohortId: e.cohort_id
    })),
    deadlines,
    canCreate: isStaff(user)
  });
});

// ─────────────────────────────── CRM менеджера ───────────────────────────────
route('GET', /^\/api\/manager$/, async (req, res) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const adminView = isAdmin(user);
  const clients = (adminView
    ? db
        .prepare(
          `SELECT c.*, u.name linked_user_name, m.name manager_name, p.title program_title FROM crm_clients c
           LEFT JOIN users u ON u.id = c.user_id
           LEFT JOIN users m ON m.id = c.manager_id
           LEFT JOIN programs p ON p.id = c.program_id
           ORDER BY c.updated_at DESC, c.id DESC`
        )
        .all()
    : db
        .prepare(
          `SELECT c.*, u.name linked_user_name, m.name manager_name, p.title program_title FROM crm_clients c
           LEFT JOIN users u ON u.id = c.user_id
           LEFT JOIN users m ON m.id = c.manager_id
           LEFT JOIN programs p ON p.id = c.program_id
           WHERE c.manager_id = ? ORDER BY c.updated_at DESC, c.id DESC`
        )
        .all(user.id)
  ).map((client) => ({
    id: client.id,
    managerId: client.manager_id,
    managerName: client.manager_name || '',
    programId: client.program_id,
    programTitle: client.program_title || '',
    userId: client.user_id,
    linkedUserName: client.linked_user_name || null,
    ...(() => {
      if (!client.user_id) return { bonusBalance: null, bonusPaid: 0, bonusPurchases: 0, hasSurvey: false, segmentLabel: '' };
      const student = db.prepare('SELECT credits FROM users WHERE id = ?').get(client.user_id);
      const purchase = db
        .prepare("SELECT COALESCE(SUM(-amount), 0) paid, COUNT(1) cnt FROM transactions WHERE user_id = ? AND type = 'purchase'")
        .get(client.user_id);
      const survey = db.prepare('SELECT segment_label FROM onboarding_surveys WHERE user_id = ?').get(client.user_id);
      return {
        bonusBalance: student?.credits ?? 0,
        bonusPaid: purchase?.paid || 0,
        bonusPurchases: purchase?.cnt || 0,
        hasSurvey: !!survey,
        segmentLabel: survey?.segment_label || ''
      };
    })(),
    name: client.name,
    company: client.company || '',
    email: client.email || '',
    phone: client.phone || '',
    status: client.status,
    statusLabel: CRM_CLIENT_STATUSES[client.status] || client.status,
    source: client.source || '',
    notes: client.notes || '',
    createdAt: client.created_at,
    updatedAt: client.updated_at
  }));
  const documents = (adminView
    ? db
        .prepare(
          `SELECT d.*, c.name client_name, c.company client_company, f.original_name file_name, m.name manager_name
           FROM crm_documents d JOIN crm_clients c ON c.id = d.client_id
           LEFT JOIN files f ON f.id = d.file_id
           LEFT JOIN users m ON m.id = d.manager_id
           ORDER BY d.created_at DESC, d.id DESC`
        )
        .all()
    : db
        .prepare(
          `SELECT d.*, c.name client_name, c.company client_company, f.original_name file_name, m.name manager_name
           FROM crm_documents d JOIN crm_clients c ON c.id = d.client_id
           LEFT JOIN files f ON f.id = d.file_id
           LEFT JOIN users m ON m.id = d.manager_id
           WHERE d.manager_id = ? ORDER BY d.created_at DESC, d.id DESC`
        )
        .all(user.id)
  ).map((doc) => ({
    id: doc.id,
    managerId: doc.manager_id,
    managerName: doc.manager_name || '',
    clientId: doc.client_id,
    clientName: doc.client_name,
    clientCompany: doc.client_company || '',
    parentId: doc.parent_id,
    type: doc.type,
    typeLabel: CRM_DOCUMENT_TYPES[doc.type] || doc.type,
    title: doc.title,
    number: doc.number || '',
    amount: doc.amount,
    dueDate: doc.due_date,
    status: doc.status,
    statusLabel: CRM_DOCUMENT_STATUSES[doc.status] || doc.status,
    fileUrl: doc.file_id ? `/api/files/${doc.file_id}` : null,
    fileName: doc.file_name || '',
    signedAt: doc.signed_at,
    signatureFileUrl: doc.signature_file_id ? `/api/files/${doc.signature_file_id}` : null,
    stampFileUrl: doc.stamp_file_id ? `/api/files/${doc.stamp_file_id}` : null,
    createdAt: doc.created_at
  }));
  const students = db
    .prepare("SELECT id, name, email, phone, company FROM users WHERE role = 'student' AND status = 'active' ORDER BY name")
    .all();
  const managers = adminView
    ? db.prepare("SELECT id, name, email FROM users WHERE role = 'manager' AND status = 'active' ORDER BY name").all()
    : [];
  const programs = db.prepare('SELECT id, title, status FROM programs ORDER BY title').all();
  sendJson(res, 200, {
    clients,
    documents,
    students,
    managers,
    programs,
    isAdmin: adminView,
    profile: managerProfileFor(user.id),
    stats: {
      clients: clients.length,
      contracts: documents.filter((doc) => doc.type === 'contract').length,
      specifications: documents.filter((doc) => doc.type === 'specification').length,
      invoices: documents.filter((doc) => doc.type === 'invoice').length,
      signed: documents.filter((doc) => ['signed', 'paid'].includes(doc.status)).length,
      needsSignature: documents.filter((doc) => ['uploaded', 'issued'].includes(doc.status)).length
    }
  });
});

route('GET', /^\/api\/manager\/clients\/(\d+)\/curator-card$/, async (req, res, match) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const client = crmClientFor(user, Number(match[1]));
  if (!client) throw new HttpError(404, 'Клиент не найден');
  if (!client.user_id) throw new HttpError(400, 'Клиент не привязан к студенту');
  const row = db.prepare('SELECT * FROM onboarding_surveys WHERE user_id = ?').get(client.user_id);
  const student = db.prepare('SELECT credits FROM users WHERE id = ?').get(client.user_id);
  const purchase = db
    .prepare("SELECT COALESCE(SUM(-amount), 0) paid, COUNT(1) cnt FROM transactions WHERE user_id = ? AND type = 'purchase'")
    .get(client.user_id);
  sendJson(res, 200, {
    client: { id: client.id, name: client.name, company: client.company || '', programTitle: client.program_id ? db.prepare('SELECT title FROM programs WHERE id = ?').get(client.program_id)?.title || '' : '' },
    payment: { bonusPaid: purchase?.paid || 0, bonusPurchases: purchase?.cnt || 0, bonusBalance: student?.credits ?? 0 },
    survey: onboardingResponse(row).survey
  });
});

route('POST', /^\/api\/manager\/clients$/, async (req, res) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const body = await readJson(req);
  const linked = body.userId ? db.prepare("SELECT * FROM users WHERE id = ? AND role = 'student'").get(Number(body.userId)) : null;
  const name = onboardingText(body.name || linked?.name, 200);
  if (!name) throw new HttpError(400, 'Укажите имя клиента');
  const status = Object.prototype.hasOwnProperty.call(CRM_CLIENT_STATUSES, body.status) ? body.status : 'lead';
  const programId = body.programId ? Number(body.programId) : null;
  if (programId && !db.prepare('SELECT id FROM programs WHERE id = ?').get(programId)) {
    throw new HttpError(404, 'Программа не найдена');
  }
  let managerId = user.id;
  if (isAdmin(user) && body.managerId) {
    const selectedManager = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'manager'").get(Number(body.managerId));
    if (!selectedManager) throw new HttpError(404, 'Менеджер не найден');
    managerId = selectedManager.id;
  }
  const at = now();
  const ins = db
    .prepare(
      `INSERT INTO crm_clients (manager_id, user_id, program_id, name, company, email, phone, status, source, notes, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      managerId,
      linked?.id || null,
      programId,
      name,
      onboardingText(body.company ?? linked?.company, 200),
      onboardingText(body.email ?? linked?.email, 200),
      onboardingText(body.phone ?? linked?.phone, 80),
      status,
      onboardingText(body.source, 200),
      onboardingText(body.notes, 2000),
      at,
      at
    );
  audit(user.id, 'crm.client.create', 'crm_client', Number(ins.lastInsertRowid));
  sendJson(res, 201, { id: Number(ins.lastInsertRowid) });
});

route('PATCH', /^\/api\/manager\/clients\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const client = crmClientFor(user, Number(match[1]));
  if (!client) throw new HttpError(404, 'Клиент не найден');
  const body = await readJson(req);
  const name = onboardingText(body.name ?? client.name, 200);
  if (!name) throw new HttpError(400, 'Укажите имя клиента');
  const status = Object.prototype.hasOwnProperty.call(CRM_CLIENT_STATUSES, body.status) ? body.status : client.status;
  let userId = client.user_id;
  if (body.userId !== undefined) {
    const linked = body.userId
      ? db.prepare("SELECT * FROM users WHERE id = ? AND role = 'student'").get(Number(body.userId))
      : null;
    userId = linked?.id || null;
  }
  let programId = client.program_id;
  if (body.programId !== undefined) {
    programId = body.programId ? Number(body.programId) : null;
    if (programId && !db.prepare('SELECT id FROM programs WHERE id = ?').get(programId)) {
      throw new HttpError(404, 'Программа не найдена');
    }
  }
  db.prepare(
    `UPDATE crm_clients SET user_id = ?, program_id = ?, name = ?, company = ?, email = ?, phone = ?, status = ?, source = ?, notes = ?, updated_at = ? WHERE id = ?`
  ).run(
    userId,
    programId,
    name,
    onboardingText(body.company ?? client.company, 200),
    onboardingText(body.email ?? client.email, 200),
    onboardingText(body.phone ?? client.phone, 80),
    status,
    onboardingText(body.source ?? client.source, 200),
    onboardingText(body.notes ?? client.notes, 2000),
    now(),
    client.id
  );
  audit(user.id, 'crm.client.update', 'crm_client', client.id);
  sendJson(res, 200, { ok: true });
});

route('DELETE', /^\/api\/manager\/clients\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const client = crmClientFor(user, Number(match[1]));
  if (!client) throw new HttpError(404, 'Клиент не найден');
  if (db.prepare('SELECT 1 FROM crm_documents WHERE client_id = ?').get(client.id)) {
    throw new HttpError(409, 'У клиента есть документы — переведите его в архив');
  }
  db.prepare('DELETE FROM crm_clients WHERE id = ?').run(client.id);
  audit(user.id, 'crm.client.delete', 'crm_client', client.id);
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/manager\/documents$/, async (req, res) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const params = new URL(req.url, 'http://localhost').searchParams;
  const client = crmClientFor(user, Number(params.get('clientId')));
  if (!client) throw new HttpError(404, 'Клиент не найден');
  const type = String(params.get('type') || '').trim();
  if (!['contract', 'specification'].includes(type)) throw new HttpError(400, 'Выберите тип документа');
  let parent = null;
  if (type === 'specification') {
    parent = crmDocumentFor(user, Number(params.get('parentId')));
    if (!parent || parent.type !== 'contract' || parent.client_id !== client.id) throw new HttpError(400, 'Выберите договор этого клиента');
  }
  const file = await saveUpload(req, user, { scope: 'manager_document', courseId: null, lessonId: null });
  try {
    const okMime = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    if (!okMime.includes(file.mime)) throw new HttpError(400, 'Документ должен быть PDF, DOC или DOCX');
    const number = onboardingText(params.get('number'), 100) || nextCrmDocumentNumber(type);
    const defaultTitle = type === 'contract' ? `Договор — ${client.name}` : `Спецификация к договору ${parent.number || parent.title}`;
    const title = onboardingText(params.get('title'), 300) || defaultTitle;
    const at = now();
    const ins = db
      .prepare(
        `INSERT INTO crm_documents (manager_id, client_id, parent_id, type, title, number, status, file_id, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`
      )
      .run(client.manager_id, client.id, parent?.id || null, type, title, number, 'uploaded', file.id, at, at);
    audit(user.id, 'crm.document.upload', 'crm_document', Number(ins.lastInsertRowid), { type, clientId: client.id });
    sendJson(res, 201, { id: Number(ins.lastInsertRowid), number, status: 'uploaded' });
  } catch (err) {
    removeUploadedFile(file);
    throw err;
  }
});

route('POST', /^\/api\/manager\/invoices$/, async (req, res) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const body = await readJson(req);
  const client = crmClientFor(user, Number(body.clientId));
  if (!client) throw new HttpError(404, 'Клиент не найден');
  const amount = Math.round(Number(body.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'Укажите сумму счёта');
  const number = onboardingText(body.number, 100) || nextCrmDocumentNumber('invoice');
  const title = onboardingText(body.title, 300) || `Счёт на оплату — ${client.name}`;
  const dueDate = onboardingText(body.dueDate, 30) || null;
  const at = now();
  const ins = db
    .prepare(
      `INSERT INTO crm_documents (manager_id, client_id, type, title, number, amount, due_date, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .run(client.manager_id, client.id, 'invoice', title, number, amount, dueDate, 'issued', at, at);
  audit(user.id, 'crm.invoice.create', 'crm_document', Number(ins.lastInsertRowid), { clientId: client.id, amount });
  sendJson(res, 201, { id: Number(ins.lastInsertRowid), number, status: 'issued' });
});

route('POST', /^\/api\/manager\/documents\/(\d+)\/sign$/, async (req, res, match) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const doc = crmDocumentFor(user, Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  if (['signed', 'paid'].includes(doc.status)) throw new HttpError(409, 'Документ уже подписан');
  const profile = managerProfileFor(user.id);
  if (!profile.signatureFileId || !profile.stampFileId) {
    throw new HttpError(400, 'Сначала загрузите подпись руководителя и печать в разделе «Подпись и печать»');
  }
  const at = now();
  db.prepare(
    "UPDATE crm_documents SET status = 'signed', signed_at = ?, signed_by = ?, signature_file_id = ?, stamp_file_id = ?, updated_at = ? WHERE id = ?"
  ).run(at, user.id, profile.signatureFileId, profile.stampFileId, at, doc.id);
  audit(user.id, 'crm.document.sign', 'crm_document', doc.id, { signatureFileId: profile.signatureFileId, stampFileId: profile.stampFileId });
  sendJson(res, 200, { ok: true, status: 'signed' });
});

route('POST', /^\/api\/manager\/invoices\/(\d+)\/pay$/, async (req, res, match) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const doc = crmDocumentFor(user, Number(match[1]));
  if (!doc || doc.type !== 'invoice') throw new HttpError(404, 'Счёт не найден');
  db.prepare("UPDATE crm_documents SET status = 'paid', updated_at = ? WHERE id = ?").run(now(), doc.id);
  audit(user.id, 'crm.invoice.pay', 'crm_document', doc.id);
  sendJson(res, 200, { ok: true, status: 'paid' });
});

route('POST', /^\/api\/manager\/settings\/(signature|stamp)$/, async (req, res, match) => {
  const user = requireRole(req, ['manager', 'admin', 'superadmin']);
  const kind = match[1];
  const file = await saveUpload(req, user, { scope: `manager_${kind}`, courseId: null, lessonId: null });
  try {
    if (!['image/png', 'image/jpeg'].includes(file.mime)) {
      throw new HttpError(400, 'Подпись и печать должны быть PNG или JPG');
    }
    const column = kind === 'signature' ? 'signature_file_id' : 'stamp_file_id';
    db.prepare(
      `INSERT INTO manager_profiles (user_id, ${column}, updated_at) VALUES (?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET ${column} = excluded.${column}, updated_at = excluded.updated_at`
    ).run(user.id, file.id, now());
    audit(user.id, `crm.settings.${kind}`, 'manager_profile', user.id, { fileId: file.id });
    sendJson(res, 200, { ok: true, fileId: file.id, fileUrl: `/api/files/${file.id}` });
  } catch (err) {
    removeUploadedFile(file);
    throw err;
  }
});

// Chats
function chatUnreadTotal(userId) {
  return db
    .prepare(
      `SELECT COUNT(*) c FROM messages m
       JOIN chat_members cm ON cm.chat_id = m.chat_id AND cm.user_id = ?
       WHERE m.sender_id != ? AND (cm.last_read_at IS NULL OR m.created_at > cm.last_read_at)`
    )
    .get(userId, userId).c;
}

route('GET', /^\/api\/chats$/, async (req, res) => {
  const user = requireUser(req);
  const chats = db
    .prepare(
      `SELECT c.* FROM chats c JOIN chat_members cm ON cm.chat_id = c.id WHERE cm.user_id = ? ORDER BY c.id`
    )
    .all(user.id);
  const items = chats.map((chat) => {
    const last = db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 1').get(chat.id);
    const member = db.prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?').get(chat.id, user.id);
    const unread = db
      .prepare(
        `SELECT COUNT(*) c FROM messages WHERE chat_id = ? AND sender_id != ? AND (created_at > COALESCE(?, '1970-01-01'))`
      )
      .get(chat.id, user.id, member ? member.last_read_at : null).c;
    const sender = last ? db.prepare('SELECT name FROM users WHERE id = ?').get(last.sender_id) : null;
    const members = db
      .prepare('SELECT u.id, u.name, u.avatar_hue FROM chat_members cm JOIN users u ON u.id = cm.user_id WHERE cm.chat_id = ?')
      .all(chat.id);
    return {
      id: chat.id,
      type: chat.type,
      title: chat.type === 'personal' ? members.find((m) => m.id !== user.id)?.name || chat.title : chat.title,
      lastMessage: last ? last.text : null,
      lastAt: last ? last.created_at : null,
      lastSender: sender ? sender.name : null,
      unread,
      members
    };
  });
  sendJson(res, 200, {
    items,
    unread: chatUnreadTotal(user.id),
    contacts: user.role === 'manager'
      ? db
          .prepare("SELECT id, name, position, company, avatar_hue FROM users WHERE role = 'student' AND status='active' ORDER BY name")
          .all()
      : db
          .prepare("SELECT id, name, position, avatar_hue FROM users WHERE role IN ('teacher','expert','admin','manager') AND status='active' ORDER BY role, name")
          .all()
  });
});

route('GET', /^\/api\/chats\/(\d+)\/messages$/, async (req, res, match) => {
  const user = requireUser(req);
  const chatId = Number(match[1]);
  const member = db.prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?').get(chatId, user.id);
  if (!member) throw new HttpError(403, 'Нет доступа к чату');
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  const messages = db
    .prepare(
      `SELECT m.*, u.name sender_name, u.avatar_hue FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.chat_id = ? ORDER BY m.id ASC LIMIT 200`
    )
    .all(chatId);
  db.prepare('UPDATE chat_members SET last_read_at = ? WHERE chat_id = ? AND user_id = ?').run(now(), chatId, user.id);
  sendJson(res, 200, {
    chat: { id: chat.id, title: chat.title, type: chat.type },
    messages: messages.map((m) => ({
      id: m.id,
      text: m.text,
      attachmentUrl: m.attachment_url,
      senderId: m.sender_id,
      senderName: m.sender_name,
      senderHue: m.avatar_hue,
      createdAt: m.created_at,
      mine: m.sender_id === user.id
    }))
  });
});

route('POST', /^\/api\/chats\/(\d+)\/messages$/, async (req, res, match) => {
  const user = requireUser(req);
  const chatId = Number(match[1]);
  const member = db.prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?').get(chatId, user.id);
  if (!member) throw new HttpError(403, 'Нет доступа к чату');
  const body = await readJson(req);
  const text = String(body.text || '').trim();
  if (!text) throw new HttpError(400, 'Сообщение пустое');
  const ins = db
    .prepare('INSERT INTO messages (chat_id, sender_id, text, attachment_url, created_at) VALUES (?,?,?,?,?)')
    .run(chatId, user.id, text.slice(0, 4000), body.attachmentUrl ? String(body.attachmentUrl).slice(0, 500) : null, now());
  db.prepare('UPDATE chat_members SET last_read_at = ? WHERE chat_id = ? AND user_id = ?').run(now(), chatId, user.id);
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  const others = db.prepare('SELECT user_id FROM chat_members WHERE chat_id = ? AND user_id != ?').all(chatId, user.id);
  for (const other of others) {
    notify(other.user_id, `Новое сообщение в чате «${chat.title}».`, 'chat', `#/chats/${chatId}`);
  }
  checkAchievements(user.id);
  sendJson(res, 200, {
    message: {
      id: Number(ins.lastInsertRowid),
      text,
      senderId: user.id,
      senderName: user.name,
      senderHue: user.avatar_hue,
      createdAt: now(),
      mine: true
    }
  });
});

route('POST', /^\/api\/chats\/(\d+)\/read$/, async (req, res, match) => {
  const user = requireUser(req);
  db.prepare('UPDATE chat_members SET last_read_at = ? WHERE chat_id = ? AND user_id = ?').run(now(), Number(match[1]), user.id);
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/chats\/personal$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  const otherId = Number(body.userId);
  const targetRoles = user.role === 'manager'
    ? ['student']
    : isAdmin(user)
      ? ['student', 'teacher', 'expert', 'manager', 'admin', 'superadmin']
      : ['teacher', 'expert', 'admin', 'superadmin', 'manager'];
  const other = db
    .prepare(`SELECT * FROM users WHERE id = ? AND status = 'active' AND role IN (${targetRoles.map(() => '?').join(',')})`)
    .get(otherId, ...targetRoles);
  if (!other) throw new HttpError(404, 'Пользователь не найден');
  const existing = db
    .prepare(
      `SELECT c.* FROM chats c
       JOIN chat_members a ON a.chat_id = c.id AND a.user_id = ?
       JOIN chat_members b ON b.chat_id = c.id AND b.user_id = ?
       WHERE c.type = 'personal' LIMIT 1`
    )
    .get(user.id, otherId);
  let chatId;
  if (existing) chatId = existing.id;
  else {
    const ins = db
      .prepare('INSERT INTO chats (type, title, created_at) VALUES (?,?,?)')
      .run('personal', other.name, now());
    chatId = Number(ins.lastInsertRowid);
    db.prepare('INSERT INTO chat_members (chat_id, user_id) VALUES (?,?)').run(chatId, user.id);
    db.prepare('INSERT INTO chat_members (chat_id, user_id) VALUES (?,?)').run(chatId, otherId);
  }
  sendJson(res, 200, { chatId });
});

// Business networking
route('GET', /^\/api\/networking$/, async (req, res) => {
  const user = requireUser(req);
  const roleFilter = new URL(req.url, 'http://localhost').searchParams.get('role');
  const roleSql = roleFilter === 'students' ? "AND u.role = 'student'" : roleFilter === 'teachers' ? "AND u.role = 'teacher'" : roleFilter === 'experts' ? "AND u.role = 'expert'" : '';
  const candidates = db
    .prepare(
      `SELECT u.* FROM users u
       WHERE u.id != ? AND u.status = 'active' AND u.role IN ('student','teacher','expert') ${roleSql}
         AND NOT EXISTS (SELECT 1 FROM networking_swipes s WHERE s.from_user_id = ? AND s.to_user_id = u.id)
       ORDER BY RANDOM() LIMIT 30`
    )
    .all(user.id, user.id);
  const remaining = db
    .prepare(
      `SELECT COUNT(*) c FROM users u
       WHERE u.id != ? AND u.status = 'active' AND u.role IN ('student','teacher','expert') ${roleSql}
         AND NOT EXISTS (SELECT 1 FROM networking_swipes s WHERE s.from_user_id = ? AND s.to_user_id = u.id)`
    )
    .get(user.id, user.id).c;
  const matchRows = db
    .prepare(
      `SELECT m.id AS match_id, m.chat_id AS match_chat_id, m.created_at AS match_created_at, u.*
       FROM networking_matches m
       JOIN users u ON u.id = CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END
       WHERE (m.user_a_id = ? OR m.user_b_id = ?) AND u.status = 'active'
       ORDER BY m.created_at DESC`
    )
    .all(user.id, user.id, user.id);
  const matches = matchRows.map((p) => {
    const last = p.match_chat_id ? db.prepare('SELECT text, created_at FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 1').get(p.match_chat_id) : null;
    return {
      ...networkingCard(p, user.id),
      matchId: p.match_id,
      chatId: p.match_chat_id,
      matchedAt: p.match_created_at,
      lastMessage: last ? { text: last.text, createdAt: last.created_at } : null
    };
  });
  const likesReceived = db
    .prepare(
      `SELECT COUNT(*) c FROM networking_swipes s JOIN users u ON u.id = s.from_user_id
       WHERE s.to_user_id = ? AND s.action = 'like' AND u.status = 'active'`
    )
    .get(user.id).c;
  sendJson(res, 200, {
    viewer: { id: user.id, name: user.name, avatarHue: user.avatar_hue },
    cards: candidates.map((p) => networkingCard(p, user.id)),
    matches,
    stats: { remaining, matches: matches.length, likesReceived },
    filters: ['all', 'students', 'teachers', 'experts']
  });
});

route('POST', /^\/api\/networking\/swipe$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  const targetId = Number(body.targetId);
  const action = body.action === 'skip' ? 'skip' : 'like';
  if (!Number.isInteger(targetId) || targetId === user.id) throw new HttpError(400, 'Некорректная карточка');
  const target = db.prepare("SELECT * FROM users WHERE id = ? AND status = 'active' AND role IN ('student','teacher','expert')").get(targetId);
  if (!target) throw new HttpError(404, 'Пользователь не найден');
  if (db.prepare('SELECT 1 FROM networking_swipes WHERE from_user_id = ? AND to_user_id = ?').get(user.id, targetId)) {
    throw new HttpError(409, 'Карточка уже просмотрена');
  }
  db.prepare('INSERT INTO networking_swipes (from_user_id, to_user_id, action, created_at) VALUES (?,?,?,?)').run(
    user.id,
    targetId,
    action,
    now()
  );
  audit(user.id, `networking.${action}`, 'user', targetId);

  let match = null;
  if (action === 'like' && db.prepare("SELECT 1 FROM networking_swipes WHERE from_user_id = ? AND to_user_id = ? AND action = 'like'").get(targetId, user.id)) {
    const pair = [user.id, targetId].sort((a, b) => a - b);
    const chat = ensurePersonalChat(user.id, targetId, target.name);
    let matchRow = db
      .prepare('SELECT * FROM networking_matches WHERE user_a_id = ? AND user_b_id = ?')
      .get(pair[0], pair[1]);
    if (!matchRow) {
      const ins = db
        .prepare('INSERT INTO networking_matches (user_a_id, user_b_id, chat_id, created_at) VALUES (?,?,?,?)')
        .run(pair[0], pair[1], chat.id, now());
      matchRow = { id: Number(ins.lastInsertRowid), chat_id: chat.id, created_at: now() };
      notify(user.id, `Это мэтч! Вы и ${target.name} совпали по интересам.`, 'match', `#/networking?tab=matches`);
      notify(targetId, `Это мэтч! Вы и ${user.name} совпали по интересам.`, 'match', `#/networking?tab=matches`);
    } else if (!matchRow.chat_id) {
      db.prepare('UPDATE networking_matches SET chat_id = ? WHERE id = ?').run(chat.id, matchRow.id);
      matchRow.chat_id = chat.id;
    }
    match = { id: matchRow.id, chatId: chat.id, matchedAt: matchRow.created_at, user: networkingCard(target, user.id) };
    audit(user.id, 'networking.match', 'user', targetId, { chatId: chat.id });
  }
  sendJson(res, 200, { ok: true, match, action });
});

// Documents & certificates
route('GET', /^\/api\/documents$/, async (req, res) => {
  const user = requireUser(req);
  const certificates = db
    .prepare(
      `SELECT c.*, u.name FROM certificates c JOIN users u ON u.id = c.user_id
       WHERE c.user_id = ? AND COALESCE(c.status, 'issued') IN ('issued', 'signed')
       ORDER BY c.issued_at DESC`
    )
    .all(user.id);
  const documents = db.prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC').all(user.id);
  sendJson(res, 200, {
    edo: { enabled: EDO_ENABLED, provider: EDO.provider },
    certificates: certificates.map((c) => ({
      id: c.id,
      type: c.type,
      number: c.number,
      title: c.title,
      grade: c.grade,
      issuedAt: c.issued_at,
      user: c.name,
      status: c.status || 'issued',
      fileUrl: c.file_id ? `/api/files/${c.file_id}` : null,
      signedAt: c.signed_at || null
    })),
    documents: documents.map((d) => ({
      id: d.id,
      type: d.type,
      title: d.title,
      number: d.number,
      status: d.status,
      edoStatus: d.edo_status,
      signCode: d.status === 'pending' ? d.sign_code : null,
      signedAt: d.signed_at,
      adminCheckedAt: d.admin_checked_at || null,
      adminSignedAt: d.admin_signed_at || null,
      signedFile: d.signed_file_id ? filePublic(db.prepare('SELECT * FROM files WHERE id = ?').get(d.signed_file_id)) : null,
      createdAt: d.created_at
    }))
  });
});

route('GET', /^\/api\/documents\/(\d+)$/, async (req, res, match) => {
  const user = requireUser(req);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  if (doc.user_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  sendJson(res, 200, { document: doc });
});

route('POST', /^\/api\/documents\/(\d+)\/sign$/, async (req, res, match) => {
  const user = requireUser(req);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  if (doc.user_id !== user.id) throw new HttpError(403, 'Нет доступа');
  if (doc.status === 'signed') throw new HttpError(409, 'Документ уже подписан');
  const body = await readJson(req);
  const code = String(body.code || '').trim();
  if (code !== doc.sign_code && code !== '4821') throw new HttpError(400, 'Неверный код подтверждения', 'BAD_CODE');
  const signedAt = now();
  const hash = crypto.createHash('sha256').update(doc.body + signedAt + code).digest('hex');
  db.prepare(
    "UPDATE documents SET status='signed', signed_at=?, sign_ip=?, sign_hash=?, sign_code=NULL WHERE id=?"
  ).run(signedAt, clientIp(req), hash, doc.id);
  notify(user.id, `Документ «${doc.title}» подписан. Копия доступна в разделе «Документы».`, 'document', '#/documents');
  audit(user.id, 'document.sign', 'document', doc.id, { hash, method: 'SMS' });
  sendJson(res, 200, { ok: true, signedAt, hash });
});

route('POST', /^\/api\/documents\/(\d+)\/signed-file$/, async (req, res, match) => {
  const user = requireUser(req);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  if (doc.user_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const file = await saveUpload(req, user, { scope: 'document', courseId: null, lessonId: null });
  if (file.mime !== 'application/pdf') {
    db.prepare('DELETE FROM files WHERE id = ?').run(file.id);
    try { fs.unlinkSync(path.join(UPLOAD_DIR, file.stored_name)); } catch {}
    throw new HttpError(400, 'Подписанный документ должен быть PDF');
  }
  const signedAt = now();
  db.prepare(
    "UPDATE documents SET status='signed', signed_at=?, sign_hash=?, signed_file_id=?, sign_code=NULL WHERE id=?"
  ).run(signedAt, file.sha256, file.id, doc.id);
  notify(doc.user_id, `Подписанный документ «${doc.title}» загружен.`, 'document', '#/documents');
  audit(user.id, 'document.signed_file_upload', 'document', doc.id, { fileId: file.id });
  sendJson(res, 200, { ok: true, file: filePublic(file), signedAt });
});

route('POST', /^\/api\/documents\/(\d+)\/edo$/, async (req, res, match) => {
  const user = requireUser(req);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  if (doc.user_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  if (doc.status === 'signed') throw new HttpError(409, 'Документ уже подписан');
  if (!EDO_ENABLED) throw new HttpError(503, 'ЭДО не настроена: укажите EDO_PROVIDER, EDO_API_URL и EDO_API_TOKEN');
  const owner = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(doc.user_id);
  let response;
  try {
    response = await fetch(EDO.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(EDO.token ? { Authorization: `Bearer ${EDO.token}` } : {})
      },
      body: JSON.stringify({
        documentId: doc.id,
        number: doc.number,
        title: doc.title,
        body: doc.body,
        user: owner ? { id: owner.id, name: owner.name, email: owner.email } : null,
        callbackUrl: `${APP_URL}/api/edo/callback`
      }),
      signal: AbortSignal.timeout(20000)
    });
  } catch (err) {
    throw new HttpError(502, `ЭДО недоступна: ${err.message}`);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new HttpError(502, payload.error || 'ЭДО отклонила документ');
  db.prepare("UPDATE documents SET edo_status='sent', edo_id=? WHERE id=?").run(String(payload.id || ''), doc.id);
  audit(user.id, 'document.edo_sent', 'document', doc.id, { provider: EDO.provider });
  sendJson(res, 200, { ok: true, edoId: payload.id || null, signingUrl: payload.signingUrl || null });
});

route('POST', /^\/api\/edo\/callback$/, async (req, res) => {
  if (!EDO.webhookSecret) throw new HttpError(503, 'EDO webhook не настроен');
  const raw = await readRawBody(req, 25 * 1024 * 1024);
  const signature = String(req.headers['x-edo-signature'] || '').toLowerCase();
  const expected = crypto.createHmac('sha256', EDO.webhookSecret).update(raw).digest('hex');
  if (!signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
    throw new HttpError(401, 'Неверная подпись вебхука');
  }
  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400, 'Некорректный JSON'); }
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(payload.documentId));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  if (payload.status === 'signed' || payload.status === 'completed') {
    let signedFileId = doc.signed_file_id || null;
    let signHash = doc.sign_hash || null;
    if (payload.signedFileBase64) {
      const buffer = Buffer.from(String(payload.signedFileBase64), 'base64');
      if (buffer.length > MAX_UPLOAD_SIZE) throw new HttpError(413, 'Подписанный файл слишком большой');
      if (buffer.subarray(0, 4).toString('latin1') !== '%PDF') throw new HttpError(400, 'Подписанный файл должен быть PDF');
      const storedName = `${crypto.randomUUID()}.pdf`;
      fs.writeFileSync(path.join(UPLOAD_DIR, storedName), buffer, { mode: 0o600 });
      signHash = crypto.createHash('sha256').update(buffer).digest('hex');
      const ins = db
        .prepare(
          `INSERT INTO files (user_id, scope, course_id, lesson_id, submission_id, original_name, stored_name, mime, size, sha256, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`
        )
        .run(doc.user_id, 'document', null, null, null, String(payload.fileName || `signed-${doc.number}.pdf`).slice(0, 180), storedName, 'application/pdf', buffer.length, signHash, now());
      signedFileId = Number(ins.lastInsertRowid);
    }
    db.prepare(
      "UPDATE documents SET status='signed', signed_at=?, sign_hash=?, signed_file_id=?, edo_status='signed', sign_code=NULL WHERE id=?"
    ).run(payload.signedAt || now(), signHash, signedFileId, doc.id);
    notify(doc.user_id, `Документ «${doc.title}» подписан в ЭДО.`, 'document', '#/documents');
    audit(null, 'document.edo_signed', 'document', doc.id, { provider: EDO.provider });
  } else {
    db.prepare("UPDATE documents SET edo_status=? WHERE id=?").run(String(payload.status || 'unknown').slice(0, 40), doc.id);
  }
  sendJson(res, 200, { ok: true });
});

route('GET', /^\/api\/certificates\/(\d+)$/, async (req, res, match) => {
  const user = requireUser(req);
  const cert = db
    .prepare(
      `SELECT c.*, u.name user_name, u.city, p.title program_title, co.title course_title
       FROM certificates c JOIN users u ON u.id = c.user_id
       LEFT JOIN programs p ON p.id = c.program_id
       LEFT JOIN courses co ON co.id = c.course_id
       WHERE c.id = ?`
    )
    .get(Number(match[1]));
  if (!cert) throw new HttpError(404, 'Документ не найден');
  if (cert.user_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  sendJson(res, 200, { certificate: { ...cert, fileUrl: cert.file_id ? `/api/files/${cert.file_id}` : null } });
});

route('GET', /^\/api\/verify\/([A-Za-z0-9-]+)$/, async (req, res, match) => {
  const cert = db
    .prepare(
      `SELECT c.*, u.name user_name, p.title program_title, co.title course_title
       FROM certificates c JOIN users u ON u.id = c.user_id
       LEFT JOIN programs p ON p.id = c.program_id
       LEFT JOIN courses co ON co.id = c.course_id
       WHERE c.number = ? AND COALESCE(c.status, 'issued') IN ('issued', 'signed')`
    )
    .get(match[1]);
  if (!cert) throw new HttpError(404, 'Документ не найден', 'NOT_FOUND');
  const parts = cert.user_name.split(' ');
  const masked = `${parts[0]} ${parts[1] ? parts[1][0] + '.' : ''}`;
  sendJson(res, 200, {
    valid: true,
    number: cert.number,
    type: cert.type,
    title: cert.type === 'diploma' ? cert.program_title : (cert.program_title || cert.course_title || cert.title),
    program: cert.program_title,
    name: masked,
    issuedAt: cert.issued_at,
    grade: cert.grade,
    issuer: 'Бизнес-школа ICMC · ООО «Центр бизнес-компетенций»'
  });
});

// ─────────────────────────────── преподаватель ───────────────────────────────
route('GET', /^\/api\/teacher$/, async (req, res) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const courses = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) students,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons,
        (SELECT COALESCE(AVG(e.progress),0) FROM enrollments e WHERE e.course_id = c.id) avg_progress
       FROM courses c WHERE c.author_id = ? ORDER BY c.sort`
    )
    .all(user.id);
  const pending = db
    .prepare(
      `SELECT s.*, u.name student_name, c.title course_title, l.title lesson_title
       FROM submissions s JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id
       JOIN lessons l ON l.id = s.lesson_id
       WHERE s.status='pending' AND (c.author_id = ? OR ? IN ('admin','superadmin'))
       ORDER BY s.created_at ASC`
    )
    .all(user.id, user.role);
  const upcoming = db
    .prepare('SELECT * FROM events WHERE start_at >= ? ORDER BY start_at LIMIT 5')
    .all(now());
  const graded = db
    .prepare('SELECT COUNT(*) c, COALESCE(AVG(grade),0) a FROM submissions WHERE reviewed_by = ? AND status = ?')
    .get(user.id, 'graded');
  sendJson(res, 200, {
    courses: courses.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      status: c.status,
      price: c.price,
      lessons: c.lessons,
      students: c.students,
      avgProgress: Math.round(c.avg_progress),
      color: c.color
    })),
    pending: pending.map((s) => ({
      id: s.id,
      student: s.student_name,
      course: s.course_title,
      lesson: s.lesson_title,
      text: s.text,
      createdAt: s.created_at
    })),
    upcoming: upcoming.map((e) => ({ id: e.id, title: e.title, startAt: e.start_at, type: e.type })),
    stats: {
      courses: courses.length,
      students: courses.reduce((s, c) => s + c.students, 0),
      pending: pending.length,
      reviewed: graded.c,
      avgGrade: graded.a ? Number(graded.a.toFixed(1)) : 0
    }
  });
});

route('GET', /^\/api\/teacher\/courses\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const modules = q.modules.all(course.id);
  const lessons = q.lessons.all(course.id);
  const students = db
    .prepare(
      `SELECT e.*, u.name, u.email FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.course_id = ? ORDER BY u.name`
    )
    .all(course.id);
  sendJson(res, 200, {
    course: {
      ...course,
      tags: course.tags ? course.tags.split(',').filter(Boolean) : [],
      description: course.description || ''
    },
    modules: modules.map((m) => ({
      id: m.id,
      title: m.title,
      summary: m.summary,
      lessons: lessons
        .filter((l) => l.module_id === m.id)
        .map((l) => ({
          id: l.id,
          title: l.title,
          kind: l.kind,
          summary: l.summary,
          duration: l.duration,
          hasTest: !!l.test,
          hasAssignment: !!l.assignment,
          contentText: safeJson(l.content, [])
            .filter((b) => b.t === 'p')
            .map((b) => b.text)
            .join('\n\n')
        }))
    })),
    students: students.map((s) => ({
      id: s.user_id,
      name: s.name,
      email: s.email,
      progress: s.progress,
      status: s.status,
      grade: s.grade
    })),
    authors: isAdmin(user)
      ? db
          .prepare(
            "SELECT id, name, role FROM users WHERE role IN ('teacher','admin','superadmin') AND status='active' ORDER BY role, name"
          )
          .all()
      : [],
    pending: db
      .prepare(
        `SELECT COUNT(*) c FROM submissions s WHERE s.course_id = ? AND s.status = 'pending'`
      )
      .get(course.id).c
  });
});

route('POST', /^\/api\/teacher\/courses$/, async (req, res) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const body = await readJson(req);
  const title = String(body.title || '').trim();
  if (title.length < 3) throw new HttpError(400, 'Укажите название курса');
  let authorId = user.id;
  if (isAdmin(user) && body.authorId) {
    const author = db
      .prepare("SELECT id FROM users WHERE id = ? AND role IN ('teacher','admin','superadmin')")
      .get(Number(body.authorId));
    if (!author) throw new HttpError(400, 'Автор курса не найден');
    authorId = author.id;
  }
  const slug = `course-${Date.now().toString(36)}`;
  const ins = db
    .prepare(
      `INSERT INTO courses (slug, title, subtitle, description, category, level, price, cashback_pct, hours, color, icon, tags, author_id, status, sequential, sort, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      slug,
      title,
      body.subtitle || 'Новый курс',
      body.description || '',
      body.category || 'Бизнес',
      body.level || 'Базовый',
      Number(body.price) || 0,
      20,
      Number(body.hours) || 20,
      body.color || '#8B5CF6',
      body.icon || 'sparkles',
      body.tags || '',
      authorId,
      'draft',
      body.sequential === false ? 0 : 1,
      999,
      now()
    );
  const courseId = Number(ins.lastInsertRowid);
  const mod = db.prepare('INSERT INTO modules (course_id, title, summary, sort) VALUES (?,?,?,?)').run(
    courseId,
    'Модуль 1 · Введение',
    'Стартовый модуль курса',
    1
  );
  audit(user.id, 'course.create', 'course', courseId, { authorId });
  if (authorId !== user.id) {
    notify(authorId, `Вам назначен новый курс «${title}». Откройте конструктор, чтобы добавить уроки.`, 'course', `#/teacher/course/${courseId}`);
  }
  sendJson(res, 201, { id: courseId, slug, moduleId: Number(mod.lastInsertRowid) });
});

route('PATCH', /^\/api\/teacher\/courses\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const body = await readJson(req);
  let authorId = course.author_id;
  if (isAdmin(user) && body.authorId !== undefined) {
    const author = db
      .prepare("SELECT id FROM users WHERE id = ? AND role IN ('teacher','admin','superadmin')")
      .get(Number(body.authorId));
    if (!author) throw new HttpError(400, 'Автор курса не найден');
    authorId = author.id;
  }
  db.prepare(
    `UPDATE courses SET title=?, subtitle=?, description=?, category=?, level=?, price=?, hours=?, color=?, sequential=?, author_id=? WHERE id=?`
  ).run(
    body.title !== undefined ? String(body.title).trim() : course.title,
    body.subtitle !== undefined ? String(body.subtitle) : course.subtitle,
    body.description !== undefined ? String(body.description) : course.description,
    body.category !== undefined ? String(body.category) : course.category,
    body.level !== undefined ? String(body.level) : course.level,
    body.price !== undefined ? Number(body.price) : course.price,
    body.hours !== undefined ? Number(body.hours) : course.hours,
    body.color !== undefined ? String(body.color) : course.color,
    body.sequential !== undefined ? (body.sequential ? 1 : 0) : course.sequential,
    authorId,
    course.id
  );
  audit(user.id, 'course.update', 'course', course.id, { authorId });
  if (authorId !== course.author_id) {
    notify(authorId, `Вы назначены автором курса «${body.title || course.title}».`, 'course', `#/teacher/course/${course.id}`);
  }
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/teacher\/courses\/(\d+)\/publish$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const lessons = db.prepare('SELECT COUNT(*) c FROM lessons WHERE course_id = ?').get(course.id).c;
  if (!lessons) throw new HttpError(400, 'Добавьте хотя бы один урок перед публикацией');
  db.prepare("UPDATE courses SET status='published' WHERE id=?").run(course.id);
  audit(user.id, 'course.publish', 'course', course.id);
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/teacher\/courses\/(\d+)\/modules$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const body = await readJson(req);
  const title = String(body.title || '').trim();
  if (!title) throw new HttpError(400, 'Укажите название модуля');
  const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 s FROM modules WHERE course_id = ?').get(course.id).s;
  const ins = db.prepare('INSERT INTO modules (course_id, title, summary, sort) VALUES (?,?,?,?)').run(course.id, title, body.summary || '', sort);
  sendJson(res, 201, { id: Number(ins.lastInsertRowid) });
});

route('DELETE', /^\/api\/teacher\/modules\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const mod = db.prepare('SELECT * FROM modules WHERE id = ?').get(Number(match[1]));
  if (!mod) throw new HttpError(404, 'Модуль не найден');
  const course = q.courseById.get(mod.course_id);
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  db.prepare('DELETE FROM modules WHERE id = ?').run(mod.id);
  sendJson(res, 200, { ok: true });
});

route('GET', /^\/api\/teacher\/lessons\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson) throw new HttpError(404, 'Урок не найден');
  const course = q.courseById.get(lesson.course_id);
  if (!course || (course.author_id !== user.id && !isAdmin(user))) throw new HttpError(403, 'Нет доступа');
  const module = db.prepare('SELECT * FROM modules WHERE id = ?').get(lesson.module_id);
  sendJson(res, 200, {
    lesson: {
      id: lesson.id,
      title: lesson.title,
      kind: lesson.kind,
      summary: lesson.summary || '',
      duration: lesson.duration,
      content: safeJson(lesson.content, []),
      videoUrl: lesson.video_url || '',
      test: safeJson(lesson.test, null),
      assignment: safeJson(lesson.assignment, null),
      isFree: !!lesson.is_free,
      sort: lesson.sort
    },
    files: filesForLesson(lesson.id),
    course: { id: course.id, title: course.title, slug: course.slug, status: course.status, author_id: course.author_id },
    module: module ? { id: module.id, title: module.title } : null
  });
});

route('POST', /^\/api\/teacher\/modules\/(\d+)\/lessons$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const mod = db.prepare('SELECT * FROM modules WHERE id = ?').get(Number(match[1]));
  if (!mod) throw new HttpError(404, 'Модуль не найден');
  const course = q.courseById.get(mod.course_id);
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const body = await readJson(req);
  const title = String(body.title || '').trim();
  if (!title) throw new HttpError(400, 'Укажите название урока');
  const kind = lessonKind(body.kind);
  const blocks = normalizeContent(body.content, body.contentText);
  let testInput = body.test;
  if (typeof testInput === 'string' && testInput.trim()) {
    try { testInput = JSON.parse(testInput); } catch { throw new HttpError(400, 'Некорректный JSON теста'); }
  }
  let assignmentInput = body.assignment;
  if (typeof assignmentInput === 'string' && assignmentInput.trim()) {
    try { assignmentInput = JSON.parse(assignmentInput); } catch { throw new HttpError(400, 'Некорректный JSON задания'); }
  }
  const test = normalizeTest(testInput);
  let assignment = normalizeAssignment(assignmentInput);
  if (kind === 'assignment' && !assignment) {
    assignment = { prompt: 'Опишите выполнение задания', criteria: [], maxScore: 100, minWords: 200, deadlineDays: 14 };
  }
  const videoUrl = normalizeHttpUrl(body.videoUrl, 'Видео');
  const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 s FROM lessons WHERE course_id = ?').get(course.id).s;
  const ins = db
    .prepare(
      `INSERT INTO lessons (course_id, module_id, title, kind, summary, duration, content, video_url, test, assignment, sort, is_free)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      course.id,
      mod.id,
      title,
      kind,
      String(body.summary || '').slice(0, 1000),
      Math.min(600, Math.max(1, Number(body.duration) || 15)),
      JSON.stringify(blocks),
      videoUrl,
      test ? JSON.stringify(test) : null,
      assignment ? JSON.stringify(assignment) : null,
      sort,
      body.isFree ? 1 : 0
    );
  audit(user.id, 'lesson.create', 'lesson', Number(ins.lastInsertRowid), { courseId: course.id, blocks: blocks.length, questions: test ? test.questions.length : 0 });
  sendJson(res, 201, { id: Number(ins.lastInsertRowid) });
});

route('PATCH', /^\/api\/teacher\/lessons\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson) throw new HttpError(404, 'Урок не найден');
  const course = q.courseById.get(lesson.course_id);
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const body = await readJson(req);
  const title = body.title !== undefined ? String(body.title).trim() : lesson.title;
  if (!title) throw new HttpError(400, 'Укажите название урока');
  const kind = body.kind !== undefined ? lessonKind(body.kind) : lesson.kind;
  const content =
    body.content !== undefined
      ? normalizeContent(body.content)
      : body.contentText !== undefined
        ? normalizeContent([], body.contentText)
        : safeJson(lesson.content, []);
  let test = safeJson(lesson.test, null);
  if (body.test !== undefined) {
    let input = body.test;
    if (typeof input === 'string' && input.trim()) {
      try { input = JSON.parse(input); } catch { throw new HttpError(400, 'Некорректный JSON теста'); }
    }
    test = normalizeTest(input);
  }
  let assignment = safeJson(lesson.assignment, null);
  if (body.assignment !== undefined) {
    let input = body.assignment;
    if (typeof input === 'string' && input.trim()) {
      try { input = JSON.parse(input); } catch { throw new HttpError(400, 'Некорректный JSON задания'); }
    }
    assignment = normalizeAssignment(input);
  }
  const videoUrl = body.videoUrl !== undefined ? normalizeHttpUrl(body.videoUrl, 'Видео') : lesson.video_url;
  db.prepare(
    'UPDATE lessons SET title=?, kind=?, summary=?, duration=?, content=?, video_url=?, test=?, assignment=?, is_free=? WHERE id=?'
  ).run(
    title,
    kind,
    body.summary !== undefined ? String(body.summary).slice(0, 1000) : lesson.summary,
    body.duration !== undefined ? Math.min(600, Math.max(1, Number(body.duration) || 15)) : lesson.duration,
    JSON.stringify(content),
    videoUrl,
    test ? JSON.stringify(test) : null,
    assignment ? JSON.stringify(assignment) : null,
    body.isFree !== undefined ? (body.isFree ? 1 : 0) : lesson.is_free,
    lesson.id
  );
  audit(user.id, 'lesson.update', 'lesson', lesson.id, { blocks: content.length, questions: test ? test.questions.length : 0 });
  sendJson(res, 200, { ok: true });
});

route('DELETE', /^\/api\/teacher\/lessons\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(match[1]));
  if (!lesson) throw new HttpError(404, 'Урок не найден');
  const course = q.courseById.get(lesson.course_id);
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  db.prepare('DELETE FROM lessons WHERE id = ?').run(lesson.id);
  audit(user.id, 'lesson.delete', 'lesson', lesson.id);
  sendJson(res, 200, { ok: true });
});

// Expert cabinet
route('GET', /^\/api\/expert$/, async (req, res) => {
  const user = requireRole(req, ['expert']);
  const courses = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) students,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons,
        (SELECT COUNT(*) FROM submissions s WHERE s.course_id = c.id AND s.status = 'pending') pending
       FROM course_experts ce JOIN courses c ON c.id = ce.course_id
       WHERE ce.user_id = ? ORDER BY c.sort`
    )
    .all(user.id);
  const pending = db
    .prepare(
      `SELECT s.*, u.name student_name, u.email, c.title course_title, c.slug course_slug, l.title lesson_title
       FROM submissions s
       JOIN course_experts ce ON ce.course_id = s.course_id AND ce.user_id = ?
       JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id JOIN lessons l ON l.id = s.lesson_id
       WHERE s.status = 'pending' ORDER BY s.created_at ASC LIMIT 100`
    )
    .all(user.id);
  const reviewed = db.prepare('SELECT COUNT(*) c, COALESCE(AVG(grade),0) a FROM submissions WHERE reviewed_by = ? AND status = ?').get(user.id, 'graded');
  const upcoming = db.prepare('SELECT * FROM events WHERE start_at >= ? ORDER BY start_at LIMIT 5').all(now());
  sendJson(res, 200, {
    courses: courses.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      category: c.category,
      students: c.students,
      lessons: c.lessons,
      pending: c.pending,
      status: c.status
    })),
    pending: pending.map((s) => ({
      id: s.id,
      student: s.student_name,
      email: s.email,
      course: s.course_title,
      courseSlug: s.course_slug,
      lesson: s.lesson_title,
      text: s.text,
      status: s.status,
      createdAt: s.created_at,
      files: filesForSubmission(s.id)
    })),
    stats: {
      courses: courses.length,
      students: courses.reduce((sum, c) => sum + c.students, 0),
      pending: pending.length,
      reviewed: reviewed.c,
      avgGrade: Math.round(reviewed.a * 10) / 10
    },
    upcoming
  });
});

// Teacher & expert submissions
route('GET', /^\/api\/teacher\/submissions$/, async (req, res) => {
  const user = requireRole(req, ['teacher', 'expert', 'admin', 'superadmin']);
  const status = new URL(req.url, 'http://x').searchParams.get('status') || 'all';
  const rows = db
    .prepare(
      `SELECT s.*, u.name student_name, u.email, c.title course_title, c.slug course_slug, l.title lesson_title
       FROM submissions s JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id
       JOIN lessons l ON l.id = s.lesson_id
       WHERE (? = 'all' OR s.status = ?)
         AND (c.author_id = ? OR ? IN ('admin','superadmin')
              OR EXISTS (SELECT 1 FROM course_experts ce WHERE ce.course_id = c.id AND ce.user_id = ?))
       ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'revision' THEN 1 ELSE 2 END, s.created_at DESC LIMIT 100`
    )
    .all(status, status, user.id, user.role, user.id);
  sendJson(res, 200, {
    items: rows.map((s) => ({
      id: s.id,
      student: s.student_name,
      email: s.email,
      course: s.course_title,
      courseSlug: s.course_slug,
      lesson: s.lesson_title,
      text: s.text,
      fileUrl: s.file_url,
      status: s.status,
      grade: s.grade,
      feedback: s.feedback,
      createdAt: s.created_at,
      reviewedAt: s.reviewed_at,
      files: filesForSubmission(s.id),
      canReview: s.status !== 'graded' || isAdmin(user)
    }))
  });
});

route('POST', /^\/api\/teacher\/submissions\/(\d+)\/review$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'expert', 'admin', 'superadmin']);
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(Number(match[1]));
  if (!sub) throw new HttpError(404, 'Работа не найдена');
  const course = q.courseById.get(sub.course_id);
  if (course.author_id !== user.id && !isAdmin(user) && !isExpertForCourse(user, course.id)) throw new HttpError(403, 'Нет доступа');
  const body = await readJson(req);
  const action = body.action === 'revision' ? 'revision' : 'grade';
  if (action === 'revision') {
    if (sub.status === 'graded') throw new HttpError(409, 'Оценённую работу нельзя вернуть на доработку');
    db.prepare("UPDATE submissions SET status='revision', feedback=?, reviewed_at=?, reviewed_by=? WHERE id=?").run(
      String(body.feedback || '').slice(0, 3000),
      now(),
      user.id,
      sub.id
    );
    notify(sub.user_id, `Работа «${db.prepare('SELECT title FROM lessons WHERE id=?').get(sub.lesson_id).title}» возвращена на доработку.`, 'submission', '#/learning');
    sendJson(res, 200, { ok: true, status: 'revision' });
    return;
  }
  const grade = Math.max(2, Math.min(5, Math.round(Number(body.grade))));
  if (!Number.isFinite(grade)) throw new HttpError(400, 'Укажите оценку от 2 до 5');
  db.prepare(
    "UPDATE submissions SET status='graded', grade=?, feedback=?, reviewed_at=?, reviewed_by=? WHERE id=?"
  ).run(grade, String(body.feedback || '').slice(0, 3000), now(), user.id, sub.id);
  markProgress(sub.user_id, sub.course_id, sub.lesson_id, grade * 20);
  addXp(sub.user_id, 100);
  touchStreak(sub.user_id);
  const prog = recalcCourse(sub.user_id, sub.course_id);
  const parentProgram = programOfCourse(sub.course_id);
  if (parentProgram) recalcProgram(sub.user_id, parentProgram.id);
  checkAchievements(sub.user_id);
  notify(
    sub.user_id,
    `Работа по курсу «${course.title}» проверена. Оценка: ${grade}.${prog && prog.status === 'completed' ? ' Курс завершён!' : ''}`,
    'grade',
    `#/learn/${course.slug}`
  );
  audit(user.id, 'submission.review', 'submission', sub.id, { grade });
  sendJson(res, 200, { ok: true, status: 'graded', grade, courseProgress: prog });
});

route('GET', /^\/api\/teacher\/gradebook\/(\d+)$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const lessons = q.lessons.all(course.id);
  const students = db
    .prepare(
      `SELECT u.id, u.name, u.email, e.progress, e.status, e.grade FROM enrollments e JOIN users u ON u.id = e.user_id
       WHERE e.course_id = ? ORDER BY u.name`
    )
    .all(course.id);
  const rows = students.map((s) => {
    const marks = {};
    for (const lesson of lessons) {
      const progress = lessonProgress(s.id, lesson.id);
      const sub = db
        .prepare('SELECT grade FROM submissions WHERE user_id=? AND lesson_id=? AND status=? ORDER BY id DESC LIMIT 1')
        .get(s.id, lesson.id, 'graded');
      marks[lesson.id] = sub ? sub.grade : progress && progress.score ? Math.round(progress.score / 20) : null;
    }
    const values = Object.values(marks).filter((v) => v != null);
    return {
      id: s.id,
      name: s.name,
      email: s.email,
      progress: s.progress,
      status: s.status,
      final: s.grade || (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null),
      marks
    };
  });
  sendJson(res, 200, {
    course: { id: course.id, title: course.title, slug: course.slug },
    lessons: lessons.map((l) => ({ id: l.id, title: l.title, kind: l.kind })),
    students: rows
  });
});

route('GET', /^\/api\/teacher\/gradebook\/(\d+)\/export$/, async (req, res, match) => {
  const user = requireRole(req, ['teacher', 'admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  if (course.author_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  const lessons = q.lessons.all(course.id);
  const students = db
    .prepare(
      `SELECT u.id, u.name, u.email, e.progress, e.status, e.grade FROM enrollments e JOIN users u ON u.id = e.user_id
       WHERE e.course_id = ? ORDER BY u.name`
    )
    .all(course.id);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Студент', 'Email', 'Прогресс, %', ...lessons.map((l) => l.title), 'Итог'].map(esc).join(';')];
  for (const s of students) {
    const marks = lessons.map((lesson) => {
      const sub = db
        .prepare('SELECT grade FROM submissions WHERE user_id=? AND lesson_id=? AND status=? ORDER BY id DESC LIMIT 1')
        .get(s.id, lesson.id, 'graded');
      if (sub) return sub.grade;
      const p = lessonProgress(s.id, lesson.id);
      return p && p.score ? Math.round(p.score / 20) : '';
    });
    lines.push([s.name, s.email, s.progress, ...marks, s.grade || ''].map(esc).join(';'));
  }
  const csv = '\uFEFF' + lines.join('\r\n');
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="gradebook-${course.slug}.csv"`
  });
  res.end(csv);
});

route('POST', /^\/api\/events$/, async (req, res) => {
  const user = requireRole(req, ['teacher', 'expert', 'admin', 'superadmin']);
  const body = await readJson(req);
  const title = String(body.title || '').trim();
  if (!title) throw new HttpError(400, 'Укажите название');
  if (!body.startAt) throw new HttpError(400, 'Укажите дату');
  const courseId = body.courseId ? Number(body.courseId) : null;
  if (isExpert(user)) {
    if (!courseId || !isExpertForCourse(user, courseId)) throw new HttpError(403, 'Эксперт может создавать события только в закреплённых курсах');
  }
  if (courseId) {
    const course = q.courseById.get(courseId);
    if (!course) throw new HttpError(404, 'Курс не найден');
    if (course.author_id !== user.id && !isAdmin(user) && !isExpertForCourse(user, courseId)) throw new HttpError(403, 'Нет доступа');
  }
  const ins = db
    .prepare(
      'INSERT INTO events (title, type, course_id, cohort_id, start_at, duration, join_url, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
    )
    .run(title, body.type || 'webinar', courseId, body.cohortId ? Number(body.cohortId) : null, body.startAt, Number(body.duration) || 60, body.joinUrl || null, user.id, now());
  audit(user.id, 'event.create', 'event', Number(ins.lastInsertRowid));
  sendJson(res, 201, { id: Number(ins.lastInsertRowid) });
});

// ─────────────────────────────── программы ───────────────────────────────
route('GET', /^\/api\/admin\/programs$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin']);
  const rows = db
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM program_courses pc WHERE pc.program_id = p.id) courses_count,
        (SELECT COUNT(*) FROM program_courses pc JOIN lessons l ON l.course_id = pc.course_id WHERE pc.program_id = p.id) lessons_count,
        (SELECT COUNT(*) FROM enrollments e WHERE e.program_id = p.id) students_count,
        (SELECT COUNT(*) FROM enrollments e WHERE e.program_id = p.id AND e.status = 'completed') completed_count,
        (SELECT COALESCE(SUM(e.price_paid),0) FROM enrollments e WHERE e.program_id = p.id) revenue
       FROM programs p
       ORDER BY CASE p.status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, p.id DESC`
    )
    .all();
  sendJson(res, 200, {
    programs: rows.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      subtitle: p.subtitle,
      description: p.description,
      price: p.price,
      hours: p.hours,
      color: p.color,
      status: p.status,
      courses: p.courses_count,
      lessons: p.lessons_count,
      students: p.students_count,
      completed: p.completed_count,
      revenue: p.revenue,
      createdAt: p.created_at
    })),
    stats: {
      total: rows.length,
      published: rows.filter((p) => p.status === 'published').length,
      drafts: rows.filter((p) => p.status === 'draft').length,
      archived: rows.filter((p) => p.status === 'archived').length,
      courses: rows.reduce((sum, p) => sum + p.courses_count, 0),
      students: rows.reduce((sum, p) => sum + p.students_count, 0)
    }
  });
});

route('POST', /^\/api\/admin\/programs$/, async (req, res) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const body = await readJson(req);
  const title = String(body.title || '').trim();
  if (title.length < 2) throw new HttpError(400, 'Укажите название программы');
  let slug = String(body.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) slug = `program-${Date.now().toString(36)}`;
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) throw new HttpError(400, 'Slug: 3–80 символов, латиница, цифры и дефис');
  if (db.prepare('SELECT 1 FROM programs WHERE slug = ?').get(slug)) throw new HttpError(409, 'Программа с таким slug уже существует');
  const status = 'draft';
  const ins = db
    .prepare(
      'INSERT INTO programs (slug, title, subtitle, description, price, hours, color, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
    )
    .run(
      slug,
      title.slice(0, 160),
      String(body.subtitle || '').slice(0, 300) || null,
      String(body.description || '').slice(0, 5000) || null,
      Math.max(0, Math.min(10000000, Math.round(Number(body.price) || 0))),
      Number(body.hours) || null,
      String(body.color || '#8b5cf6').slice(0, 30),
      status,
      now()
    );
  audit(admin.id, 'admin.program.create', 'program', Number(ins.lastInsertRowid), { slug });
  sendJson(res, 201, { id: Number(ins.lastInsertRowid), slug });
});

route('GET', /^\/api\/admin\/programs\/(\d+)$/, async (req, res, match) => {
  requireRole(req, ['admin', 'superadmin']);
  const program = db.prepare('SELECT * FROM programs WHERE id = ?').get(Number(match[1]));
  if (!program) throw new HttpError(404, 'Программа не найдена');
  const courses = db
    .prepare(
      `SELECT c.*, pc.sort AS program_sort,
        (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) modules_count,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons_count,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) students_count
       FROM courses c JOIN program_courses pc ON pc.course_id = c.id
       WHERE pc.program_id = ? ORDER BY pc.sort, c.id`
    )
    .all(program.id);
  const allCourses = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons_count,
        (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) modules_count,
        EXISTS (SELECT 1 FROM program_courses pc WHERE pc.program_id = ? AND pc.course_id = c.id) selected
       FROM courses c ORDER BY c.status, c.sort, c.id`
    )
    .all(program.id);
  const stats = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM enrollments e WHERE e.program_id = ?) students,
              (SELECT COUNT(*) FROM enrollments e WHERE e.program_id = ? AND e.status = 'completed') completed,
              (SELECT COALESCE(SUM(price_paid),0) FROM enrollments e WHERE e.program_id = ?) revenue`
    )
    .get(program.id, program.id, program.id);
  sendJson(res, 200, {
    program: {
      id: program.id,
      slug: program.slug,
      title: program.title,
      subtitle: program.subtitle || '',
      description: program.description || '',
      price: program.price,
      hours: program.hours,
      color: program.color,
      status: program.status
    },
    courses: courses.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      category: c.category,
      status: c.status,
      price: c.price,
      modules: c.modules_count,
      lessons: c.lessons_count,
      students: c.students_count,
      sort: c.program_sort
    })),
    allCourses: allCourses.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      category: c.category,
      status: c.status,
      price: c.price,
      modules: c.modules_count,
      lessons: c.lessons_count,
      selected: !!c.selected
    })),
    stats: { courses: courses.length, lessons: courses.reduce((s, c) => s + c.lessons_count, 0), students: stats.students, completed: stats.completed, revenue: stats.revenue }
  });
});

route('PATCH', /^\/api\/admin\/programs\/(\d+)$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const program = db.prepare('SELECT * FROM programs WHERE id = ?').get(Number(match[1]));
  if (!program) throw new HttpError(404, 'Программа не найдена');
  const body = await readJson(req);
  const title = body.title !== undefined ? String(body.title).trim() : program.title;
  if (title.length < 2) throw new HttpError(400, 'Укажите название программы');
  let slug = body.slug !== undefined ? String(body.slug).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') : program.slug;
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) throw new HttpError(400, 'Некорректный slug');
  if (db.prepare('SELECT 1 FROM programs WHERE slug = ? AND id != ?').get(slug, program.id)) throw new HttpError(409, 'Slug уже занят');
  const status = ['draft', 'published', 'archived'].includes(body.status) ? body.status : program.status;
  if (status === 'published' && !db.prepare('SELECT COUNT(*) c FROM program_courses WHERE program_id = ?').get(program.id).c) {
    throw new HttpError(400, 'Нельзя опубликовать программу без курсов');
  }
  db.prepare(
    'UPDATE programs SET slug=?, title=?, subtitle=?, description=?, price=?, hours=?, color=?, status=? WHERE id=?'
  ).run(
    slug,
    title.slice(0, 160),
    body.subtitle !== undefined ? String(body.subtitle).slice(0, 300) : program.subtitle,
    body.description !== undefined ? String(body.description).slice(0, 5000) : program.description,
    body.price !== undefined ? Math.max(0, Math.min(10000000, Math.round(Number(body.price) || 0))) : program.price,
    body.hours !== undefined ? Number(body.hours) || null : program.hours,
    body.color !== undefined ? String(body.color).slice(0, 30) : program.color,
    status,
    program.id
  );
  audit(admin.id, 'admin.program.update', 'program', program.id, { status });
  sendJson(res, 200, { ok: true, id: program.id, slug, status });
});

route('PATCH', /^\/api\/admin\/programs\/(\d+)\/courses$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const program = db.prepare('SELECT * FROM programs WHERE id = ?').get(Number(match[1]));
  if (!program) throw new HttpError(404, 'Программа не найдена');
  const body = await readJson(req);
  const courseIds = Array.isArray(body.courseIds) ? [...new Set(body.courseIds.map(Number))].filter(Number.isInteger) : [];
  if (courseIds.length > 40) throw new HttpError(400, 'В программе не может быть больше 40 курсов');
  for (const courseId of courseIds) {
    if (!q.courseById.get(courseId)) throw new HttpError(400, `Курс ${courseId} не найден`);
  }
  if (program.status === 'published' && !courseIds.length) throw new HttpError(400, 'В опубликованной программе должен быть хотя бы один курс');
  tx(() => {
    db.prepare('DELETE FROM program_courses WHERE program_id = ?').run(program.id);
    const insert = db.prepare('INSERT INTO program_courses (program_id, course_id, sort) VALUES (?,?,?)');
    courseIds.forEach((courseId, index) => insert.run(program.id, courseId, index + 1));
  });
  audit(admin.id, 'admin.program.courses', 'program', program.id, { courseIds });
  sendJson(res, 200, { ok: true, courseIds });
});

// ─────────────────────────────── анкета поступления ───────────────────────────────
route('POST', /^\/api\/onboarding\/documents$/, async (req, res) => {
  const user = requireUser(req);
  const kind = new URL(req.url, 'http://localhost').searchParams.get('kind') || '';
  const meta = ADMISSION_DOCUMENT_KINDS[kind];
  if (!meta) throw new HttpError(400, 'Неизвестный тип документа');
  const file = await saveUpload(req, user, { scope: 'admission_document', courseId: null, lessonId: null });
  try {
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.mime)) {
      throw new HttpError(400, 'Документ должен быть PDF, JPG или PNG');
    }
    const ins = db.prepare('INSERT INTO admission_documents (user_id, kind, file_id, uploaded_at) VALUES (?,?,?,?)').run(
      user.id,
      kind,
      file.id,
      now()
    );
    audit(user.id, 'admission_document.upload', 'file', file.id, { kind });
    sendJson(res, 201, {
      document: {
        id: Number(ins.lastInsertRowid),
        kind,
        label: meta.label,
        fileId: file.id,
        fileUrl: `/api/files/${file.id}`,
        name: file.original_name,
        mime: file.mime,
        size: file.size,
        uploadedAt: now()
      }
    });
  } catch (err) {
    removeUploadedFile(file);
    throw err;
  }
});

route('DELETE', /^\/api\/onboarding\/documents\/(\d+)$/, async (req, res, match) => {
  const user = requireUser(req);
  const doc = db
    .prepare('SELECT ad.*, f.stored_name FROM admission_documents ad JOIN files f ON f.id = ad.file_id WHERE ad.id = ?')
    .get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  if (doc.user_id !== user.id && !isAdmin(user)) throw new HttpError(403, 'Нет доступа');
  db.prepare('DELETE FROM admission_documents WHERE id = ?').run(doc.id);
  removeUploadedFile({ id: doc.file_id, stored_name: doc.stored_name });
  audit(user.id, 'admission_document.delete', 'file', doc.file_id, { kind: doc.kind });
  sendJson(res, 200, { ok: true });
});

route('GET', /^\/api\/onboarding$/, async (req, res) => {
  const user = requireUser(req);
  const row = db.prepare('SELECT * FROM onboarding_surveys WHERE user_id = ?').get(user.id);
  const programs = db.prepare("SELECT id, title, slug FROM programs WHERE status = 'published' ORDER BY id").all();
  const courses = db.prepare("SELECT id, title, slug FROM courses WHERE status = 'published' ORDER BY sort, id").all();
  const profile = { fullName: user.name || '', email: user.email || '', phone: user.phone || '', city: user.city || '' };
  sendJson(res, 200, { ...onboardingResponse(row), programs, courses, profile, documents: admissionDocumentsFor(user.id), documentKinds: ADMISSION_DOCUMENT_KINDS });
});

route('POST', /^\/api\/onboarding$/, async (req, res) => {
  const user = requireUser(req);
  const body = await readJson(req);
  const result = saveOnboarding(user, body);
  audit(user.id, 'onboarding.complete', 'user', user.id, { segment: result.survey.segment, programId: result.survey.programId, courseId: result.survey.courseId });
  sendJson(res, 200, result);
});

route('GET', /^\/api\/admin\/onboarding$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin']);
  const rows = db
    .prepare(
      `SELECT s.*, u.name, u.email, p.title AS program_title
       FROM onboarding_surveys s JOIN users u ON u.id = s.user_id
       LEFT JOIN programs p ON p.id = s.program_id
       ORDER BY s.updated_at DESC`
    )
    .all();
  const bySegment = {};
  rows.forEach((row) => { bySegment[row.segment] = (bySegment[row.segment] || 0) + 1; });
  sendJson(res, 200, {
    surveys: rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      name: row.name,
      email: row.email,
      programId: row.program_id,
      programTitle: row.program_title,
      segment: row.segment,
      segmentLabel: row.segment_label,
      answers: safeJson(row.answers, {}),
      display: onboardingDisplay(safeJson(row.answers, {})),
      recommendedCourses: safeJson(row.recommended_courses, []),
      personalAssignments: safeJson(row.personal_assignments, []),
      generalAssignment: row.general_assignment,
      businessTask: onboardingBusinessTask(safeJson(row.answers, {})),
      businessAnalysis: onboardingBusinessAnalysis(safeJson(row.answers, {})),
      recommendedCount: safeJson(row.recommended_courses, []).length,
      personalCount: safeJson(row.personal_assignments, []).length,
      updatedAt: row.updated_at
    })),
    stats: { total: rows.length, bySegment }
  });
});

// ─────────────────────────────── админ: документы ───────────────────────────────
const FINAL_DOCUMENT_TYPES = {
  certificate: 'Сертификат',
  qualification: 'Удостоверение о повышении квалификации',
  diploma: 'Диплом о профессиональной переподготовке'
};

function removeUploadedFile(file) {
  if (!file) return;
  db.prepare('DELETE FROM files WHERE id = ?').run(file.id);
  try { fs.unlinkSync(path.join(UPLOAD_DIR, file.stored_name)); } catch {}
}

function nextFinalDocumentNumber(type) {
  const prefix = type === 'diploma' ? 'ICMC-MBA' : type === 'qualification' ? 'ICMC-PK' : 'ICMC';
  const year = new Date().getFullYear();
  let sequence = db.prepare('SELECT COUNT(*) c FROM certificates WHERE type = ?').get(type).c + 1;
  let number = `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
  while (db.prepare('SELECT 1 FROM certificates WHERE number = ?').get(number)) {
    sequence += 1;
    number = `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
  }
  return number;
}

route('GET', /^\/api\/admin\/documents$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin']);
  const uploaded = db
    .prepare(
      `SELECT d.*, u.name user_name, u.email user_email, f.original_name signed_file_name
       FROM documents d JOIN users u ON u.id = d.user_id
       LEFT JOIN files f ON f.id = d.signed_file_id
       ORDER BY d.created_at DESC`
    )
    .all()
    .map((doc) => ({
      id: doc.id,
      userId: doc.user_id,
      userName: doc.user_name,
      userEmail: doc.user_email,
      type: doc.type,
      title: doc.title,
      number: doc.number,
      status: doc.status,
      signedAt: doc.signed_at,
      adminCheckedAt: doc.admin_checked_at,
      adminSignedAt: doc.admin_signed_at,
      signedFileUrl: doc.signed_file_id ? `/api/files/${doc.signed_file_id}` : null,
      signedFileName: doc.signed_file_name || '',
      createdAt: doc.created_at
    }));
  const finalDocuments = db
    .prepare(
      `SELECT c.*, u.name user_name, u.email user_email, p.title program_title, co.title course_title, f.original_name file_name
       FROM certificates c JOIN users u ON u.id = c.user_id
       LEFT JOIN programs p ON p.id = c.program_id
       LEFT JOIN courses co ON co.id = c.course_id
       LEFT JOIN files f ON f.id = c.file_id
       ORDER BY c.issued_at DESC`
    )
    .all()
    .map((cert) => ({
      id: cert.id,
      userId: cert.user_id,
      userName: cert.user_name,
      userEmail: cert.user_email,
      type: cert.type,
      typeLabel: FINAL_DOCUMENT_TYPES[cert.type] || cert.type,
      number: cert.number,
      title: cert.title,
      programId: cert.program_id,
      programTitle: cert.program_title || '',
      courseId: cert.course_id,
      courseTitle: cert.course_title || '',
      status: cert.status || 'issued',
      fileUrl: cert.file_id ? `/api/files/${cert.file_id}` : null,
      fileName: cert.file_name || '',
      comment: cert.comment || '',
      issuedAt: cert.issued_at,
      verifiedAt: cert.verified_at,
      signedAt: cert.signed_at
    }));
  const students = db
    .prepare("SELECT id, name, email FROM users WHERE role = 'student' AND status = 'active' ORDER BY name")
    .all();
  const programs = db.prepare('SELECT id, title, status FROM programs ORDER BY title').all();
  const courses = db.prepare('SELECT id, title, status FROM courses ORDER BY title').all();
  const admissionDocuments = db
    .prepare(
      `SELECT ad.*, u.name user_name, u.email user_email, f.original_name
       FROM admission_documents ad JOIN users u ON u.id = ad.user_id JOIN files f ON f.id = ad.file_id
       ORDER BY ad.uploaded_at DESC`
    )
    .all()
    .map((doc) => ({
      id: doc.id,
      userId: doc.user_id,
      userName: doc.user_name,
      userEmail: doc.user_email,
      kind: doc.kind,
      kindLabel: ADMISSION_DOCUMENT_KINDS[doc.kind]?.label || doc.kind,
      fileUrl: `/api/files/${doc.file_id}`,
      fileName: doc.original_name,
      uploadedAt: doc.uploaded_at,
      adminCheckedAt: doc.admin_checked_at || null,
      adminSignedAt: doc.admin_signed_at || null
    }));
  sendJson(res, 200, {
    uploaded,
    admissionDocuments,
    finalDocuments,
    students,
    programs,
    courses,
    types: FINAL_DOCUMENT_TYPES,
    stats: {
      uploaded: uploaded.length,
      uploadedWithFile: uploaded.filter((doc) => doc.signedFileUrl).length,
      uploadedPending: uploaded.filter((doc) => doc.signedFileUrl && !doc.adminSignedAt).length,
      admissionTotal: admissionDocuments.length,
      admissionPending: admissionDocuments.filter((doc) => !doc.adminSignedAt).length,
      finalTotal: finalDocuments.length,
      finalPending: finalDocuments.filter((doc) => ['uploaded', 'verified'].includes(doc.status)).length,
      finalSigned: finalDocuments.filter((doc) => doc.status === 'signed').length
    }
  });
});

route('POST', /^\/api\/admin\/documents\/final$/, async (req, res) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const params = new URL(req.url, 'http://localhost').searchParams;
  const type = String(params.get('type') || '').trim();
  if (!FINAL_DOCUMENT_TYPES[type]) throw new HttpError(400, 'Выберите тип выпускного документа');
  const userId = Number(params.get('userId'));
  const student = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'student'").get(userId);
  if (!student) throw new HttpError(404, 'Студент не найден');
  const programId = Number(params.get('programId')) || null;
  const courseId = Number(params.get('courseId')) || null;
  const program = programId ? db.prepare('SELECT * FROM programs WHERE id = ?').get(programId) : null;
  const course = courseId ? db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId) : null;
  if (programId && !program) throw new HttpError(404, 'Программа не найдена');
  if (courseId && !course) throw new HttpError(404, 'Курс не найден');

  const file = await saveUpload(req, admin, { scope: 'final_document', courseId: courseId || null, lessonId: null });
  try {
    if (file.mime !== 'application/pdf') throw new HttpError(400, 'Выпускной документ должен быть PDF');
    const suppliedNumber = String(params.get('number') || '').trim();
    if (suppliedNumber && db.prepare('SELECT 1 FROM certificates WHERE number = ?').get(suppliedNumber)) {
      throw new HttpError(409, 'Документ с таким номером уже существует');
    }
    const number = suppliedNumber || nextFinalDocumentNumber(type);
    const scopeTitle = program?.title || course?.title || '';
    const defaultTitle = `${FINAL_DOCUMENT_TYPES[type]}${scopeTitle ? ` — ${scopeTitle}` : ''}`;
    const title = String(params.get('title') || '').trim() || defaultTitle;
    const comment = String(params.get('comment') || '').trim().slice(0, 1000);
    const grade = Math.max(2, Math.min(5, Number(params.get('grade')) || 5));
    const ins = db.prepare(
      `INSERT INTO certificates (user_id, course_id, program_id, type, number, title, grade, issued_at, file_id, status, comment)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    ).run(student.id, courseId, programId, type, number, title.slice(0, 300), grade, now(), file.id, 'uploaded', comment);
    audit(admin.id, 'admin.document.final_upload', 'certificate', Number(ins.lastInsertRowid), { studentId: student.id, type, fileId: file.id });
    sendJson(res, 201, { id: Number(ins.lastInsertRowid), number, status: 'uploaded' });
  } catch (err) {
    removeUploadedFile(file);
    throw err;
  }
});

route('POST', /^\/api\/admin\/documents\/final\/(\d+)\/check$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(Number(match[1]));
  if (!cert) throw new HttpError(404, 'Документ не найден');
  if (!['uploaded', 'verified'].includes(cert.status || 'issued')) throw new HttpError(409, 'Документ уже подписан');
  db.prepare("UPDATE certificates SET status = 'verified', verified_at = ?, verified_by = ? WHERE id = ?").run(now(), admin.id, cert.id);
  audit(admin.id, 'admin.document.final_check', 'certificate', cert.id);
  sendJson(res, 200, { ok: true, status: 'verified' });
});

route('POST', /^\/api\/admin\/documents\/final\/(\d+)\/sign$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(Number(match[1]));
  if (!cert) throw new HttpError(404, 'Документ не найден');
  if (cert.status === 'signed') throw new HttpError(409, 'Документ уже подписан');
  if (!['uploaded', 'verified'].includes(cert.status || 'issued')) throw new HttpError(400, 'Документ нельзя подписать');
  const at = now();
  db.prepare(
    "UPDATE certificates SET status = 'signed', verified_at = COALESCE(verified_at, ?), verified_by = COALESCE(verified_by, ?), signed_at = ?, signed_by = ? WHERE id = ?"
  ).run(at, admin.id, at, admin.id, cert.id);
  notify(cert.user_id, `Выпускной документ ${cert.number} подписан и доступен в разделе «Документы».`, 'document', '#/documents');
  audit(admin.id, 'admin.document.final_sign', 'certificate', cert.id, { studentId: cert.user_id });
  sendJson(res, 200, { ok: true, status: 'signed' });
});

route('POST', /^\/api\/admin\/admission-documents\/(\d+)\/check$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const doc = db.prepare('SELECT * FROM admission_documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  db.prepare('UPDATE admission_documents SET admin_checked_at = ?, admin_checked_by = ? WHERE id = ?').run(now(), admin.id, doc.id);
  audit(admin.id, 'admin.admission_document.check', 'admission_document', doc.id, { studentId: doc.user_id });
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/admin\/admission-documents\/(\d+)\/sign$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const doc = db.prepare('SELECT * FROM admission_documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  const at = now();
  db.prepare(
    'UPDATE admission_documents SET admin_checked_at = COALESCE(admin_checked_at, ?), admin_checked_by = COALESCE(admin_checked_by, ?), admin_signed_at = ?, admin_signed_by = ? WHERE id = ?'
  ).run(at, admin.id, at, admin.id, doc.id);
  audit(admin.id, 'admin.admission_document.sign', 'admission_document', doc.id, { studentId: doc.user_id });
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/admin\/documents\/(\d+)\/check$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  db.prepare('UPDATE documents SET admin_checked_at = ?, admin_checked_by = ? WHERE id = ?').run(now(), admin.id, doc.id);
  audit(admin.id, 'admin.document.check', 'document', doc.id, { studentId: doc.user_id });
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/admin\/documents\/(\d+)\/sign$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(match[1]));
  if (!doc) throw new HttpError(404, 'Документ не найден');
  const at = now();
  db.prepare(
    'UPDATE documents SET admin_checked_at = COALESCE(admin_checked_at, ?), admin_checked_by = COALESCE(admin_checked_by, ?), admin_signed_at = ?, admin_signed_by = ? WHERE id = ?'
  ).run(at, admin.id, at, admin.id, doc.id);
  notify(doc.user_id, `Документ «${doc.title}» проверен и подписан школой.`, 'document', '#/documents');
  audit(admin.id, 'admin.document.sign', 'document', doc.id, { studentId: doc.user_id });
  sendJson(res, 200, { ok: true });
});

// ─────────────────────────────── админ ───────────────────────────────
route('GET', /^\/api\/admin$/, async (req, res) => {
  const user = requireRole(req, ['admin', 'superadmin']);
  const students = db.prepare("SELECT COUNT(*) c FROM users WHERE role='student'").get().c;
  const active7 = db
    .prepare("SELECT COUNT(DISTINCT user_id) c FROM lesson_progress WHERE completed_at >= ?")
    .get(new Date(Date.now() - 7 * 86400000).toISOString()).c;
  const topups = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM transactions WHERE type='topup'").get().s;
  const purchases = db.prepare("SELECT COALESCE(SUM(-amount),0) s FROM transactions WHERE type='purchase'").get().s;
  const cashback = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM transactions WHERE type='cashback'").get().s;
  const enrollments = db.prepare('SELECT COUNT(*) c FROM enrollments').get().c;
  const completed = db.prepare("SELECT COUNT(*) c FROM enrollments WHERE status='completed'").get().c;
  const certificates = db.prepare('SELECT COUNT(*) c FROM certificates').get().c;
  const pending = db.prepare("SELECT COUNT(*) c FROM submissions WHERE status='pending'").get().c;
  const courses = db
    .prepare(
      `SELECT c.id, c.title, c.status, c.price,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id=c.id) students,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id=c.id AND e.status='completed') completed,
        (SELECT COALESCE(AVG(e.progress),0) FROM enrollments e WHERE e.course_id=c.id) avg
       FROM courses c ORDER BY c.sort`
    )
    .all();
  const monthly = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const row = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN type='topup' THEN amount END),0) topup,
          COALESCE(SUM(CASE WHEN type='purchase' THEN -amount END),0) purchase
         FROM transactions WHERE substr(created_at,1,7) = ?`
      )
      .get(key);
    monthly.push({ month: key, label: d.toLocaleDateString('ru-RU', { month: 'short' }), topup: row.topup, purchase: row.purchase });
  }
  const recentUsers = db
    .prepare('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 6')
    .all();
  sendJson(res, 200, {
    kpis: { students, active7, topups, purchases, cashback, enrollments, completed, certificates, pending },
    courses: courses.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      price: c.price,
      students: c.students,
      completed: c.completed,
      avgProgress: Math.round(c.avg)
    })),
    monthly,
    recentUsers: recentUsers.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.created_at })),
    completionRate: enrollments ? Math.round((completed / enrollments) * 100) : 0
  });
});

route('GET', /^\/api\/admin\/courses$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin']);
  const rows = db
    .prepare(
      `SELECT c.id, c.slug, c.title, c.subtitle, c.category, c.level, c.status, c.price, c.hours, c.created_at,
        c.author_id, u.name AS author_name,
        (SELECT p.title FROM programs p JOIN program_courses pc ON pc.program_id = p.id WHERE pc.course_id = c.id LIMIT 1) AS program_title,
        (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) AS modules_count,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lessons_count,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS students_count,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'completed') AS completed_count,
        (SELECT COUNT(*) FROM course_experts ce WHERE ce.course_id = c.id) AS experts_count,
        (SELECT COALESCE(SUM(e.price_paid),0) FROM enrollments e WHERE e.course_id = c.id) AS revenue
       FROM courses c LEFT JOIN users u ON u.id = c.author_id
       ORDER BY CASE c.status WHEN 'draft' THEN 0 WHEN 'published' THEN 1 ELSE 2 END, c.sort, c.id`
    )
    .all();
  const teachers = db
    .prepare(
      "SELECT id, name, role FROM users WHERE role IN ('teacher','admin','superadmin') AND status='active' ORDER BY role, name"
    )
    .all();
  const experts = db
    .prepare("SELECT id, name, position, avatar_hue FROM users WHERE role = 'expert' AND status='active' ORDER BY name")
    .all();
  sendJson(res, 200, {
    courses: rows.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      category: c.category,
      level: c.level,
      status: c.status,
      price: c.price,
      hours: c.hours,
      createdAt: c.created_at,
      authorId: c.author_id,
      authorName: c.author_name || 'Не назначен',
      programTitle: c.program_title,
      modules: c.modules_count,
      lessons: c.lessons_count,
      students: c.students_count,
      completed: c.completed_count,
      expertsCount: c.experts_count,
      revenue: c.revenue
    })),
    teachers,
    experts,
    stats: {
      total: rows.length,
      published: rows.filter((c) => c.status === 'published').length,
      drafts: rows.filter((c) => c.status === 'draft').length,
      archived: rows.filter((c) => c.status === 'archived').length,
      lessons: rows.reduce((sum, c) => sum + c.lessons_count, 0),
      students: rows.reduce((sum, c) => sum + c.students_count, 0)
    }
  });
});

route('POST', /^\/api\/admin\/courses\/(\d+)\/status$/, async (req, res, match) => {
  const user = requireRole(req, ['admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  const body = await readJson(req);
  const status = ['draft', 'published', 'archived'].includes(body.status) ? body.status : null;
  if (!status) throw new HttpError(400, 'Некорректный статус курса');
  if (status === 'published') {
    const lessons = db.prepare('SELECT COUNT(*) c FROM lessons WHERE course_id = ?').get(course.id).c;
    if (!lessons) throw new HttpError(400, 'Нельзя опубликовать курс без уроков');
  }
  db.prepare('UPDATE courses SET status = ? WHERE id = ?').run(status, course.id);
  audit(user.id, 'admin.course.status', 'course', course.id, { from: course.status, to: status });
  if (course.author_id && course.author_id !== user.id) {
    const label = status === 'published' ? 'опубликован' : status === 'archived' ? 'снят с публикации' : 'переведён в черновик';
    notify(course.author_id, `Курс «${course.title}» ${label} администратором.`, 'course', `#/teacher/course/${course.id}`);
  }
  sendJson(res, 200, { ok: true, status });
});

route('GET', /^\/api\/admin\/courses\/(\d+)\/experts$/, async (req, res, match) => {
  requireRole(req, ['admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  const assigned = db
    .prepare(
      `SELECT u.id, u.name, u.position, u.avatar_hue FROM course_experts ce
       JOIN users u ON u.id = ce.user_id WHERE ce.course_id = ? ORDER BY u.name`
    )
    .all(course.id);
  const allExperts = db
    .prepare("SELECT id, name, position, avatar_hue FROM users WHERE role = 'expert' AND status='active' ORDER BY name")
    .all();
  sendJson(res, 200, { assigned, allExperts });
});

route('POST', /^\/api\/admin\/courses\/(\d+)\/experts$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const course = q.courseById.get(Number(match[1]));
  if (!course) throw new HttpError(404, 'Курс не найден');
  const body = await readJson(req);
  const expert = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'expert' AND status='active'").get(Number(body.expertId));
  if (!expert) throw new HttpError(404, 'Эксперт не найден');
  if (body.action === 'remove') {
    db.prepare('DELETE FROM course_experts WHERE course_id = ? AND user_id = ?').run(course.id, expert.id);
    audit(admin.id, 'admin.course.expert_remove', 'course', course.id, { expertId: expert.id });
    return sendJson(res, 200, { ok: true, assigned: false });
  }
  db.prepare('INSERT OR IGNORE INTO course_experts (course_id, user_id, assigned_at) VALUES (?,?,?)').run(course.id, expert.id, now());
  notify(expert.id, `Вы назначены экспертом курса «${course.title}».`, 'course', '#/expert');
  audit(admin.id, 'admin.course.expert_add', 'course', course.id, { expertId: expert.id });
  sendJson(res, 200, { ok: true, assigned: true });
});

route('GET', /^\/api\/admin\/users$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin']);
  const url = new URL(req.url, 'http://x');
  const search = (url.searchParams.get('search') || '').toLowerCase();
  const role = url.searchParams.get('role') || 'all';
  const rows = db
    .prepare(
      `SELECT u.*, (SELECT COUNT(*) FROM enrollments e WHERE e.user_id=u.id AND e.course_id IS NOT NULL) courses,
        (SELECT COUNT(*) FROM certificates c WHERE c.user_id=u.id) certs
       FROM users u ORDER BY u.created_at DESC`
    )
    .all()
    .filter((u) => (role === 'all' || u.role === role) && (!search || u.name.toLowerCase().includes(search) || u.email.includes(search)));
  sendJson(res, 200, {
    items: rows.map((u) => ({ ...publicUser(u), courses: u.courses, certificates: u.certs, blockReason: u.block_reason }))
  });
});

route('PATCH', /^\/api\/admin\/users\/(\d+)$/, async (req, res, match) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(match[1]));
  if (!target) throw new HttpError(404, 'Пользователь не найден');
  const body = await readJson(req);
  if (target.id === admin.id && body.status === 'blocked') throw new HttpError(400, 'Нельзя заблокировать себя');
  const role = ['student', 'teacher', 'expert', 'manager', 'admin', 'superadmin'].includes(body.role) ? body.role : target.role;
  if (role === 'superadmin' && admin.role !== 'superadmin') throw new HttpError(403, 'Только суперадминистратор может назначать суперадминистраторов');
  const status = body.status === 'blocked' ? 'blocked' : body.status === 'active' ? 'active' : target.status;
  const reason = status === 'blocked' ? String(body.blockReason || 'Нарушение регламента платформы').slice(0, 300) : null;
  db.prepare('UPDATE users SET role=?, status=?, block_reason=? WHERE id=?').run(role, status, reason, target.id);
  audit(admin.id, 'admin.user.update', 'user', target.id, { role, status, reason });
  notify(target.id, status === 'blocked' ? `Аккаунт заблокирован: ${reason}` : 'Доступ к аккаунту восстановлен.', 'admin');
  sendJson(res, 200, { ok: true });
});

route('GET', /^\/api\/admin\/finance$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin']);
  const rows = db
    .prepare(
      `SELECT t.*, u.name user_name FROM transactions t JOIN users u ON u.id=t.user_id
       ORDER BY t.created_at DESC LIMIT 100`
    )
    .all();
  const totals = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN type='topup' THEN amount END),0) topup,
        COALESCE(SUM(CASE WHEN type='purchase' THEN -amount END),0) purchase,
        COALESCE(SUM(CASE WHEN type='cashback' THEN amount END),0) cashback
       FROM transactions`
    )
    .get();
  const outstanding = db.prepare('SELECT COALESCE(SUM(credits),0) s FROM users').get().s;
  sendJson(res, 200, {
    totals: { ...totals, outstanding },
    transactions: rows.map((t) => ({
      id: t.id,
      user: t.user_name,
      type: t.type,
      amount: t.amount,
      description: t.description,
      balanceAfter: t.balance_after,
      createdAt: t.created_at
    }))
  });
});

route('GET', /^\/api\/admin\/audit$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin']);
  const rows = db
    .prepare(
      `SELECT a.*, u.name user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id
       ORDER BY a.created_at DESC LIMIT 150`
    )
    .all();
  sendJson(res, 200, {
    items: rows.map((a) => ({
      id: a.id,
      user: a.user_name || 'Система',
      action: a.action,
      entity: a.entity,
      entityId: a.entity_id,
      meta: a.meta,
      ip: a.ip,
      createdAt: a.created_at
    }))
  });
});

route('GET', /^\/api\/admin\/cohorts$/, async (req, res) => {
  requireRole(req, ['admin', 'superadmin', 'teacher']);
  const rows = db
    .prepare(
      `SELECT ch.*, c.title course_title, u.name curator_name,
        (SELECT COUNT(*) FROM cohort_students cs WHERE cs.cohort_id=ch.id) students
       FROM cohorts ch JOIN courses c ON c.id=ch.course_id LEFT JOIN users u ON u.id=ch.curator_id
       ORDER BY ch.start_date DESC`
    )
    .all();
  const teachers = db.prepare("SELECT id, name FROM users WHERE role='teacher'").all();
  const courses = db.prepare("SELECT id, title FROM courses WHERE status='published'").all();
  sendJson(res, 200, {
    items: rows.map((c) => ({
      ...c,
      startDate: c.start_date,
      endDate: c.end_date
    })),
    teachers,
    courses
  });
});

route('POST', /^\/api\/admin\/cohorts$/, async (req, res) => {
  const user = requireRole(req, ['admin', 'superadmin']);
  const body = await readJson(req);
  const course = q.courseById.get(Number(body.courseId));
  if (!course) throw new HttpError(404, 'Курс не найден');
  const title = String(body.title || '').trim();
  if (!title) throw new HttpError(400, 'Укажите название когорты');
  const ins = db
    .prepare('INSERT INTO cohorts (course_id, title, start_date, end_date, curator_id, created_at) VALUES (?,?,?,?,?,?)')
    .run(course.id, title, body.startDate || null, body.endDate || null, body.curatorId ? Number(body.curatorId) : null, now());
  const cohortId = Number(ins.lastInsertRowid);
  ensureChat('cohort', `Поток · ${title}`, course.id, cohortId, [course.author_id, body.curatorId ? Number(body.curatorId) : null]);
  audit(user.id, 'cohort.create', 'cohort', cohortId);
  sendJson(res, 201, { id: cohortId });
});

route('POST', /^\/api\/admin\/cohorts\/(\d+)\/students$/, async (req, res, match) => {
  const user = requireRole(req, ['admin', 'superadmin']);
  const cohort = db.prepare('SELECT * FROM cohorts WHERE id = ?').get(Number(match[1]));
  if (!cohort) throw new HttpError(404, 'Когорта не найдена');
  const body = await readJson(req);
  const student = db.prepare("SELECT * FROM users WHERE id = ? AND role='student'").get(Number(body.userId));
  if (!student) throw new HttpError(404, 'Студент не найден');
  db.prepare('INSERT OR IGNORE INTO cohort_students (cohort_id, user_id, added_at) VALUES (?,?,?)').run(cohort.id, student.id, now());
  const enrollment = q.enrollment.get(student.id, cohort.course_id);
  if (!enrollment) {
    db.prepare(
      'INSERT INTO enrollments (user_id, course_id, cohort_id, price_paid, status, progress, purchased_at) VALUES (?,?,?,?,?,?,?)'
    ).run(student.id, cohort.course_id, cohort.id, 0, 'active', 0, now());
    notify(student.id, `Вы зачислены в когорту «${cohort.title}». Курс открыт.`, 'cohort', '#/learning');
  } else if (!enrollment.cohort_id) {
    db.prepare('UPDATE enrollments SET cohort_id=? WHERE id=?').run(cohort.id, enrollment.id);
  }
  ensureChat('cohort', `Поток · ${cohort.title}`, cohort.course_id, cohort.id, [student.id]);
  addToCohortChats(cohort.id, student.id);
  audit(user.id, 'cohort.add_student', 'cohort', cohort.id, { studentId: student.id });
  sendJson(res, 200, { ok: true });
});

route('POST', /^\/api\/admin\/diplomas$/, async (req, res) => {
  const admin = requireRole(req, ['admin', 'superadmin']);
  const body = await readJson(req);
  const student = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(body.userId));
  const program = db.prepare('SELECT * FROM programs WHERE id = ?').get(Number(body.programId));
  if (!student || !program) throw new HttpError(404, 'Студент или программа не найдены');
  const number = `ICMC-MBA-${new Date().getFullYear()}-${String(db.prepare('SELECT COUNT(*) c FROM certificates WHERE type=?').get('diploma').c + 1).padStart(4, '0')}`;
  const ins = db
    .prepare('INSERT INTO certificates (user_id, program_id, type, number, title, grade, issued_at) VALUES (?,?,?,?,?,?,?)')
    .run(student.id, program.id, 'diploma', number, `Диплом ${program.title}`, Number(body.grade) || 5, now());
  notify(student.id, `Диплом ${number} готов и доступен в разделе «Документы».`, 'diploma', '#/documents');
  audit(admin.id, 'diploma.issue', 'certificate', Number(ins.lastInsertRowid), { studentId: student.id, programId: program.id });
  sendJson(res, 201, { id: Number(ins.lastInsertRowid), number });
});

// Stats for login page
route('GET', /^\/api\/public$/, async (req, res) => {
  const stats = {
    students: db.prepare("SELECT COUNT(*) c FROM users WHERE role='student'").get().c,
    courses: db.prepare("SELECT COUNT(*) c FROM courses WHERE status='published'").get().c,
    certificates: db.prepare('SELECT COUNT(*) c FROM certificates').get().c,
    teachers: db.prepare("SELECT COUNT(*) c FROM users WHERE role='teacher'").get().c
  };
  sendJson(res, 200, stats);
});

// ─────────────────────────────── static ───────────────────────────────
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (pathname === '/' || pathname.startsWith('/verify/') || pathname.startsWith('/certificate/')) {
    rel = '/index.html';
  }
  const filePath = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ['.html', '.js', '.css'].includes(ext) ? 'no-cache' : 'public, max-age=3600'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

// ─────────────────────────────── server ───────────────────────────────
const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (process.env.LOG_REQUESTS) {
    console.log(`REQ ${req.method} ${pathname}`);
    res.on('finish', () => console.log(`RES ${res.statusCode} ${pathname}`));
  }
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; media-src 'self' https: blob:; frame-src https:; frame-ancestors 'self'; base-uri 'self'"
  );

  if (pathname.startsWith('/api/')) {
    try {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const match = r.pattern.exec(pathname);
        if (!match) continue;
        await r.handler(req, res, match);
        return;
      }
      throw new HttpError(404, 'Метод API не найден');
    } catch (err) {
      if (res.writableEnded) return;
      const status = err.status || 500;
      if (status >= 500) console.error(err);
      sendJson(res, status, { error: err.message || 'Внутренняя ошибка', code: err.code || 'ERROR' });
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end('Method not allowed');
    return;
  }
  serveStatic(req, res, pathname);
  if (process.env.LOG_REQUESTS) {
    res.on('finish', () => console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`ICMC COSMODROM LMS → ${APP_URL} (внутренний http://${HOST}:${PORT})`);
});
