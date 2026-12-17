import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { COURSES, PROGRAM } from './content.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME_DIR = process.env.ICMC_DATA_DIR || path.join(process.env.LOCALAPPDATA || process.env.HOME || __dirname, 'ICMC-LMS');
const reset = process.argv.includes('--reset');
if (reset) {
  for (const suffix of ['', '-wal', '-shm']) {
    const f = path.join(RUNTIME_DIR, `lms.db${suffix}`);
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
}

const { db, hashPassword, now, addXp, grantAchievement, seedAchievements, makeVerifyNumber } = await import('./db.js');

const DAY = 86400000;
const ago = (days, hour = 10) => {
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const ahead = (days, hour = 18) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

seedAchievements();

// ─────────────────────────────── пользователи ───────────────────────────────
const PASSWORD = 'demo1234';
const pwd = hashPassword(PASSWORD);

const userRows = [
  { email: 'ivan@icmc.ru', name: 'Иван Соколов', role: 'student', company: 'Урал-Металл', position: 'Собственник', city: 'Екатеринбург', hue: 268, strength: 12, bio: 'Строю металлургический холдинг: стратегия, M&A и цифровая трансформация производства. Ищу партнёров для проектов в промышленном EdTech.' },
  { email: 'maria@icmc.ru', name: 'Мария Кузнецова', role: 'student', company: 'Северный лес', position: 'Финансовый директор', city: 'Казань', hue: 190, strength: 4, bio: 'Финансы и устойчивое развитие лесопромышленного бизнеса. Помогаю основателям выстраивать юнит-экономику и готовиться к сделкам.' },
  { email: 'alexey@icmc.ru', name: 'Алексей Титов', role: 'student', company: 'ТехноПарк', position: 'Генеральный директор', city: 'Новосибирск', hue: 40, strength: 7, bio: 'Развиваю технологический парк и корпоративные акселераторы. Интересны промышленный софт, робототехника и инвестиции в deep tech.' },
  { email: 'darya@icmc.ru', name: 'Дарья Волкова', role: 'student', company: 'EdTech Lab', position: 'Основатель', city: 'Москва', hue: 325, strength: 2, bio: 'Запускаю продукты для обучения взрослых. Ищу экспертов по маркетингу, методологии и B2B-продажам в образовании.' },
  { email: 'sergey@icmc.ru', name: 'Сергей Громов', role: 'student', company: 'Юг-Логистик', position: 'Коммерческий директор', city: 'Краснодар', hue: 220, strength: 9, bio: 'Логистика на юге России: контейнерные перевозки, складские комплексы и международная торговля. Открыт к партнёрствам.' },
  { email: 'pavel@icmc.ru', name: 'Павел Орлов', role: 'student', company: 'Северсталь-Инжиниринг', position: 'Директор по развитию', city: 'Череповец', hue: 155, strength: 18, bio: 'Корпоративное развитие и инвестиционные проекты в металлургии. Обмениваюсь опытом по стратегии, Lean и управлению изменениями.' },
  { email: 'anna@icmc.ru', name: 'Анна Морозова', role: 'teacher', company: 'Бизнес-школа ICMC', position: 'Декан, куратор MBA', city: 'Москва', hue: 280, strength: 0, bio: 'Курирую программу MBA и помогаю студентам соединять стратегию с реальными бизнес-задачами. Открыта к менторским встречам.' },
  { email: 'dmitry@icmc.ru', name: 'Дмитрий Лебедев', role: 'teacher', company: 'Бизнес-школа ICMC', position: 'Профессор финансов', city: 'Санкт-Петербург', hue: 210, strength: 0, bio: 'Финансовый менеджмент, оценка бизнеса и корпоративные финансы. Люблю разбирать сложные сделки на конкретных кейсах.' },
  { email: 'olga@icmc.ru', name: 'Ольга Смирнова', role: 'teacher', company: 'Бизнес-школа ICMC', position: 'Преподаватель маркетинга', city: 'Москва', hue: 330, strength: 0, bio: 'Маркетинг и клиентский опыт в B2B. Помогаю строить исследования, ценностные предложения и стратегии выхода на новые рынки.' },
  { email: 'expert@icmc.ru', name: 'Виктор Соколов', role: 'expert', company: 'ICMC Expert Council', position: 'Эксперт по стратегии и M&A', city: 'Москва', hue: 110, strength: 0, bio: '20 лет в стратегическом консалтинге и сделках M&A. Помогаю студентам упаковывать проекты, проверять гипотезы и готовиться к инвестиционным комитетам.' },
  { email: 'manager@icmc.ru', name: 'Марина Менеджер', role: 'manager', company: 'Бизнес-школа ICMC', position: 'Менеджер по работе с клиентами', city: 'Москва', hue: 20, strength: 0, bio: 'Веду клиентов ICMC: договоры, спецификации, счета и сопровождение в чате.' },
  { email: 'admin@icmc.ru', name: 'Администратор ICMC', role: 'admin', company: 'Бизнес-школа ICMC', position: 'Методист платформы', city: 'Москва', hue: 45, strength: 0, bio: '' },
  { email: 'owner@icmc.ru', name: 'Елена Ковалёва', role: 'superadmin', company: 'Бизнес-школа ICMC', position: 'Руководитель школы', city: 'Москва', hue: 300, strength: 0, bio: '' }
];

const userIds = {};
for (const u of userRows) {
  const res = db
    .prepare(
      `INSERT INTO users (email, password_hash, name, role, company, position, city, bio, avatar_hue, credits, xp, streak, last_activity, status, email_verified, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      u.email,
      pwd,
      u.name,
      u.role,
      u.company || null,
      u.position || null,
      u.city || null,
      u.bio || (u.role === 'teacher' ? 'Преподаватель и практик Бизнес-школы ICMC.' : null),
      u.hue,
      0,
      0,
      u.strength,
      u.strength > 0 ? ago(0).slice(0, 10) : null,
      'active',
      1,
      ago(150)
    );
  userIds[u.email] = Number(res.lastInsertRowid);
}

// ─────────────────────────────── нетворкинг ───────────────────────────────
const ivanId = userIds['ivan@icmc.ru'];
const daryaId = userIds['darya@icmc.ru'];
const networkLikes = [
  [userIds['maria@icmc.ru'], ivanId],
  [userIds['pavel@icmc.ru'], ivanId],
  [daryaId, ivanId],
  [ivanId, daryaId]
];
for (const [index, [from, to]] of networkLikes.entries()) {
  db.prepare('INSERT OR IGNORE INTO networking_swipes (from_user_id, to_user_id, action, created_at) VALUES (?,?,?,?)').run(
    from,
    to,
    'like',
    ago([7, 5, 3, 2][index] || 4)
  );
}
const matchPair = [ivanId, daryaId].sort((a, b) => a - b);
const matchChat = db
  .prepare("INSERT INTO chats (type, title, created_at) VALUES ('personal', ?, ?)")
  .run('Дарья Волкова', ago(3));
const matchChatId = Number(matchChat.lastInsertRowid);
db.prepare('INSERT INTO chat_members (chat_id, user_id, last_read_at) VALUES (?,?,?)').run(matchChatId, ivanId, null);
db.prepare('INSERT INTO chat_members (chat_id, user_id, last_read_at) VALUES (?,?,?)').run(matchChatId, daryaId, ago(2));
db.prepare('INSERT INTO networking_matches (user_a_id, user_b_id, chat_id, created_at) VALUES (?,?,?,?)').run(
  matchPair[0],
  matchPair[1],
  matchChatId,
  ago(3)
);
db.prepare('INSERT INTO messages (chat_id, sender_id, text, created_at) VALUES (?,?,?,?)').run(
  matchChatId,
  daryaId,
  'Иван, привет! Мы совпали по интересам в нетворкинге. Давайте обсудим партнёрство EdTech Lab и вашего промышленного направления?',
  ago(2, 14)
);

function seedTx(userId, amount, type, description, daysAgo) {
  const u = db.prepare('SELECT credits FROM users WHERE id = ?').get(userId);
  const balance = u.credits + amount;
  db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(balance, userId);
  db.prepare(
    'INSERT INTO transactions (user_id, type, amount, description, created_at, balance_after) VALUES (?,?,?,?,?,?)'
  ).run(userId, type, amount, description, ago(daysAgo, 12), balance);
}

// ─────────────────────────────── программа и курсы ───────────────────────────────
const programRes = db
  .prepare(
    'INSERT INTO programs (slug, title, subtitle, description, price, hours, color, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  )
  .run(PROGRAM.slug, PROGRAM.title, PROGRAM.subtitle, PROGRAM.description, PROGRAM.price, PROGRAM.hours, PROGRAM.color, 'published', ago(200));
const programId = Number(programRes.lastInsertRowid);

const teacherBySlug = {
  'm01-strategy': 'anna@icmc.ru',
  'm02-finance': 'dmitry@icmc.ru',
  'm03-marketing': 'olga@icmc.ru',
  'm04-operations': 'olga@icmc.ru',
  'm05-people': 'olga@icmc.ru',
  'm06-regions': 'anna@icmc.ru',
  'm07-innovation': 'olga@icmc.ru',
  'm08-data': 'dmitry@icmc.ru',
  'm09-leadership': 'anna@icmc.ru',
  'ai-business': 'dmitry@icmc.ru',
  'remote-teams': 'olga@icmc.ru',
  'product-management': 'anna@icmc.ru'
};

const courseIds = {};
const courseLessons = {};
const moduleIds = {};

function autoTranscript(content) {
  const sentences = content
    .filter((b) => b.t === 'p')
    .flatMap((b) => b.text.split(/(?<=[.!?])\s+/))
    .filter(Boolean)
    .slice(0, 7);
  let sec = 0;
  return sentences.map((text) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    const cue = { time: `${m}:${s}`, sec, text };
    sec += 38;
    return cue;
  });
}

COURSES.forEach((course, index) => {
  const res = db
    .prepare(
      `INSERT INTO courses (slug, title, subtitle, description, category, level, price, cashback_pct, hours, color, icon, tags, author_id, status, sequential, sort, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      course.slug,
      course.title,
      course.subtitle,
      course.description,
      course.category,
      course.level,
      course.price,
      20,
      course.hours,
      course.color,
      course.icon,
      course.tags,
      userIds[teacherBySlug[course.slug]],
      'published',
      1,
      index + 1,
      ago(180 - index)
    );
  const courseId = Number(res.lastInsertRowid);
  courseIds[course.slug] = courseId;
  courseLessons[course.slug] = [];

  course.modules.forEach((mod, mi) => {
    const mres = db
      .prepare('INSERT INTO modules (course_id, title, summary, sort) VALUES (?,?,?,?)')
      .run(courseId, mod.title, mod.summary, mi + 1);
    const moduleId = Number(mres.lastInsertRowid);

    mod.lessons.forEach((lesson, li) => {
      const transcript = lesson.kind === 'video' ? autoTranscript(lesson.content) : null;
      const lres = db
        .prepare(
          `INSERT INTO lessons (course_id, module_id, title, kind, summary, duration, content, video_url, transcript, test, assignment, sort, is_free)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
        )
        .run(
          courseId,
          moduleId,
          lesson.title,
          lesson.kind,
          lesson.summary,
          lesson.duration,
          JSON.stringify(lesson.content || []),
          null,
          transcript ? JSON.stringify(transcript) : null,
          lesson.test ? JSON.stringify(lesson.test) : null,
          lesson.assignment ? JSON.stringify(lesson.assignment) : null,
          li + 1,
          0
        );
      courseLessons[course.slug].push({
        id: Number(lres.lastInsertRowid),
        kind: lesson.kind,
        title: lesson.title
      });
    });
  });

  if (!course.slug.startsWith('ai-') && !course.slug.startsWith('remote-')) {
    db.prepare('INSERT INTO program_courses (program_id, course_id, sort) VALUES (?,?,?)').run(
      programId,
      courseId,
      index + 1
    );
  }
});

// ─────────────────────────────── модули MBA Стандарт ───────────────────────────────
// 14 модулей по структуре сайта intercmc.ru/mba001.
const mbaModuleCourses = [
  {
    slug: 'm10-soft-skills',
    title: 'Личная эффективность и soft skills',
    subtitle: 'Эмоциональный интеллект, переговоры и управление собой',
    description: 'Практический модуль о личной эффективности руководителя: внимание, приоритеты, переговоры, обратная связь и эмоциональная устойчивость в VUCA-среде.',
    category: 'Soft skills',
    level: 'Базовый',
    hours: 72,
    color: '#F59E0B',
    lessons: [
      { title: 'Личная система управления вниманием', text: 'Эффективность руководителя начинается не с тайм-менеджмента, а с управления вниманием и энергией. Разберите свои роли, критерии приоритета и ритуалы восстановления.' },
      { title: 'Переговоры и сложные разговоры', text: 'Сильный переговорщик сначала исследует интересы, а потом предлагает решение. Отработайте структуру сложного разговора: факты, влияние, запрос, договорённость.' }
    ]
  },
  {
    slug: 'm11-legal',
    title: 'Правовые основы бизнеса',
    subtitle: 'Договоры, интеллектуальная собственность и комплаенс',
    description: 'Базовый правовой контур собственника и руководителя: договорная работа, защита интеллектуальной собственности, налоговые риски и комплаенс.',
    category: 'Право',
    level: 'Базовый',
    hours: 64,
    color: '#EF4444',
    lessons: [
      { title: 'Договоры, которые защищают бизнес', text: 'Разберите ключевые условия договора: предмет, ответственность, форс-мажор, порядок расторжения и подсудность. Ошибка в одном пункте может стоить дороже всей сделки.' },
      { title: 'Интеллектуальная собственность', text: 'Кто владеет продуктом, кодом, контентом и брендом? Зафиксируйте права на результаты работы сотрудников и подрядчиков до старта проекта.' }
    ]
  },
  {
    slug: 'm12-project',
    title: 'Проектное управление',
    subtitle: 'Agile, Scrum и экономика проекта',
    description: 'Как вести сложные цифровые проекты: рамки, команда, риски, MVP, Agile/Scrum, NPV/IRR и защита результата перед стейкхолдерами.',
    category: 'Проекты',
    level: 'Продвинутый',
    hours: 64,
    color: '#0EA5E9',
    lessons: [
      { title: 'Рамки проекта и MVP', text: 'Проект начинается с результата и ограничений: объём, срок, стоимость, качество. Соберите MVP-гипотезу и критерии, по которым вы остановите или масштабируете проект.' },
      { title: 'Риски и стейкхолдеры', text: 'Карта стейкхолдеров и реестр рисков — не бюрократия, а инструмент переговоров. Для каждого риска определите владельца и триггер.' }
    ]
  },
  {
    slug: 'm13-english',
    title: 'Деловой английский язык',
    subtitle: 'Переговоры, презентации и международные кейсы',
    description: 'Практический деловой английский для работы с международными партнёрами: встречи, презентации, переписка и разбор кейсов.',
    category: 'Языки',
    level: 'B1+',
    hours: 72,
    color: '#14B8A6',
    lessons: [
      { title: 'Meeting language', text: 'Структура деловой встречи на английском: opening, agenda, clarifying questions, summarizing and next steps. Отработайте фразы для уточнения и несогласия.' },
      { title: 'Pitching in English', text: 'Питч на английском должен быть короче, чем кажется. Проблема, решение, рынок, модель, команда, ask — по одному тезису на блок.' }
    ]
  },
  {
    slug: 'm14-individual',
    title: 'Индивидуальный проект',
    subtitle: 'Проект на материале вашей компании',
    description: 'Сквозной индивидуальный проект: диагностика бизнеса, гипотеза, экономический эффект и защита перед экспертами.',
    category: 'Практика',
    level: 'Продвинутый',
    hours: 68,
    color: '#8B5CF6',
    lessons: [
      { title: 'Защита индивидуального проекта', kind: 'assignment', text: 'Опишите бизнес-проблему, выбранную гипотезу, план внедрения и ожидаемый эффект. Приложите расчёты и карту рисков.', prompt: 'Подготовьте индивидуальный проект по реальной задаче вашей компании: проблема, гипотеза, решение, экономический эффект и план внедрения.', minWords: 250 }
    ]
  },
  {
    slug: 'm15-group-case',
    title: 'Групповой кейс от партнёра',
    subtitle: 'Командная работа над реальным кейсом',
    description: 'Командный кейс от компании-партнёра: исследование, гипотезы, решение и презентация заказчику.',
    category: 'Практика',
    level: 'Продвинутый',
    hours: 64,
    color: '#EC4899',
    lessons: [
      { title: 'Решение группового кейса', kind: 'assignment', text: 'Соберите команду, распределите роли и подготовьте решение кейса. Оценивается глубина анализа, реалистичность и качество презентации.', prompt: 'Предложите решение кейса партнёра: анализ ситуации, варианты, рекомендация, экономический эффект и план внедрения.', minWords: 200 }
    ]
  },
  {
    slug: 'm16-diploma',
    title: 'Дипломный проект (ВКР)',
    subtitle: 'Итоговая выпускная квалификационная работа',
    description: 'Финальная работа программы: стратегический проект, защита перед комиссией и получение диплома.',
    category: 'Практика',
    level: 'Продвинутый',
    hours: 64,
    color: '#F97316',
    lessons: [
      { title: 'Дипломный проект и защита', kind: 'assignment', text: 'Подготовьте итоговый проект: стратегия, финансовая модель, дорожная карта и презентация для комиссии.', prompt: 'Подготовьте дипломный проект (ВКР): стратегический анализ, решение, финансовая модель, дорожная карта и презентация для защиты.', minWords: 300 }
    ]
  }
];

const mbaModuleCourseIds = [];
for (const [index, course] of mbaModuleCourses.entries()) {
  const res = db
    .prepare(
      `INSERT INTO courses (slug, title, subtitle, description, category, level, price, cashback_pct, hours, color, icon, tags, author_id, status, sequential, sort, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      course.slug,
      course.title,
      course.subtitle,
      course.description,
      course.category,
      course.level,
      0,
      20,
      course.hours,
      course.color,
      'book-open',
      course.category,
      userIds['anna@icmc.ru'],
      'published',
      1,
      20 + index,
      ago(60)
    );
  const courseId = Number(res.lastInsertRowid);
  courseIds[course.slug] = courseId;
  courseLessons[course.slug] = [];
  mbaModuleCourseIds.push(courseId);
  const moduleRes = db
    .prepare('INSERT INTO modules (course_id, title, summary, sort) VALUES (?,?,?,?)')
    .run(courseId, `Модуль 1 · ${course.title}`, course.subtitle, 1);
  const moduleId = Number(moduleRes.lastInsertRowid);
  for (const [lessonIndex, lesson] of course.lessons.entries()) {
    const isAssignment = lesson.kind === 'assignment';
    const assignment = isAssignment
      ? JSON.stringify({
          prompt: lesson.prompt,
          criteria: ['Глубина анализа', 'Реалистичность решения', 'Экономический эффект', 'Качество защиты'],
          maxScore: 100,
          minWords: lesson.minWords || 200,
          deadlineDays: 14
        })
      : null;
    const lessonRes = db
      .prepare(
        `INSERT INTO lessons (course_id, module_id, title, kind, summary, duration, content, video_url, transcript, test, assignment, sort, is_free)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(
        courseId,
        moduleId,
        lesson.title,
        isAssignment ? 'assignment' : 'text',
        isAssignment ? 'Практическое задание' : 'Практический материал',
        isAssignment ? 30 : 20,
        JSON.stringify([{ t: 'p', text: lesson.text }]),
        null,
        null,
        null,
        assignment,
        lessonIndex + 1,
        0
      );
    courseLessons[course.slug].push({ id: Number(lessonRes.lastInsertRowid), kind: isAssignment ? 'assignment' : 'text' });
  }
}

// Обновляем карточку и модульный состав программы MBA под сайт.
db.prepare('UPDATE programs SET title=?, subtitle=?, description=?, price=?, hours=?, color=? WHERE id=?').run(
  PROGRAM.title,
  PROGRAM.subtitle,
  PROGRAM.description,
  PROGRAM.price,
  PROGRAM.hours,
  PROGRAM.color,
  programId
);
db.prepare('DELETE FROM program_courses WHERE program_id = ?').run(programId);
const mbaModuleSlugs = [
  'm10-soft-skills',
  'm03-marketing',
  'm01-strategy',
  'm05-people',
  'm11-legal',
  'm02-finance',
  'm07-innovation',
  'm04-operations',
  'm12-project',
  'm13-english',
  'm06-regions',
  'm14-individual',
  'm15-group-case',
  'm16-diploma'
];
mbaModuleSlugs.forEach((slug, index) => {
  db.prepare('INSERT INTO program_courses (program_id, course_id, sort) VALUES (?,?,?)').run(programId, courseIds[slug], index + 1);
});

// Названия, цены и часы модулей — как в учебном плане на сайте.
const siteModuleMeta = {
  'm10-soft-skills': { title: 'Личная эффективность и soft skills', price: 82000, hours: 72 },
  'm03-marketing': { title: 'Маркетинг и цифровые коммуникации', price: 88000, hours: 72 },
  'm01-strategy': { title: 'Стратегический менеджмент', price: 96000, hours: 72 },
  'm05-people': { title: 'Стратегическое управление персоналом', price: 89000, hours: 64 },
  'm11-legal': { title: 'Правовые основы бизнеса', price: 86000, hours: 64 },
  'm02-finance': { title: 'Практический финансовый менеджмент', price: 94000, hours: 72 },
  'm07-innovation': { title: 'Инновации и цифровая трансформация', price: 96000, hours: 72 },
  'm04-operations': { title: 'Оптимизация и автоматизация бизнес-процессов', price: 92000, hours: 64 },
  'm12-project': { title: 'Проектное управление', price: 89000, hours: 64 },
  'm13-english': { title: 'Деловой английский язык', price: 88000, hours: 72 },
  'm06-regions': { title: 'Международное и региональное управление', price: 84000, hours: 64 },
  'm14-individual': { title: 'Индивидуальный проект', price: 96000, hours: 68 },
  'm15-group-case': { title: 'Групповой кейс от партнёра', price: 82000, hours: 64 },
  'm16-diploma': { title: 'Дипломный проект (ВКР)', price: 90000, hours: 64 }
};
for (const [slug, meta] of Object.entries(siteModuleMeta)) {
  db.prepare('UPDATE courses SET title = ?, price = ?, hours = ? WHERE id = ?').run(
    meta.title,
    meta.price,
    meta.hours,
    courseIds[slug]
  );
}

// ─────────────────────────────── вторая программа ───────────────────────────────
const execProgram = db
  .prepare(
    'INSERT INTO programs (slug, title, subtitle, description, price, hours, color, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  )
  .run(
    'executive-ai-remote',
    'Executive: ИИ и удалённые команды',
    'Короткая программа для руководителей',
    'Практическая программа о внедрении ИИ в бизнес-процессы и управлении распределёнными командами. Два модуля с проектами и разбором кейсов.',
    90000,
    48,
    '#22d3ee',
    'draft',
    ago(120)
  );
const execProgramId = Number(execProgram.lastInsertRowid);
for (const [index, slug] of ['ai-business', 'remote-teams'].entries()) {
  db.prepare('INSERT INTO program_courses (program_id, course_id, sort) VALUES (?,?,?)').run(
    execProgramId,
    courseIds[slug],
    index + 1
  );
}

// ─────────────────────────────── эксперты ───────────────────────────────
const expertId = userIds['expert@icmc.ru'];
for (const slug of ['m01-strategy', 'm09-leadership']) {
  db.prepare('INSERT OR IGNORE INTO course_experts (course_id, user_id, assigned_at) VALUES (?,?,?)').run(
    courseIds[slug],
    expertId,
    ago(30)
  );
}

// ─────────────────────────────── когорты ───────────────────────────────
const cohortRes = db
  .prepare('INSERT INTO cohorts (course_id, title, start_date, end_date, curator_id, created_at) VALUES (?,?,?,?,?,?)')
  .run(courseIds['m03-marketing'], 'Поток 2026-01 · Маркетинг', ago(60).slice(0, 10), ahead(30).slice(0, 10), userIds['olga@icmc.ru'], ago(65));
const cohortMarketing = Number(cohortRes.lastInsertRowid);

const cohortRes2 = db
  .prepare('INSERT INTO cohorts (course_id, title, start_date, end_date, curator_id, created_at) VALUES (?,?,?,?,?,?)')
  .run(courseIds['m09-leadership'], 'Выпускной поток MBA-2026', ago(100).slice(0, 10), ahead(20).slice(0, 10), userIds['anna@icmc.ru'], ago(105));
const cohortMba = Number(cohortRes2.lastInsertRowid);

function addCohortStudent(cohortId, userId) {
  db.prepare('INSERT OR IGNORE INTO cohort_students (cohort_id, user_id, added_at) VALUES (?,?,?)').run(
    cohortId,
    userId,
    ago(60)
  );
}

// ─────────────────────────────── зачисления ───────────────────────────────
function enroll(userId, courseId, opts = {}) {
  const res = db
    .prepare(
      `INSERT INTO enrollments (user_id, course_id, program_id, cohort_id, price_paid, status, grade, progress, purchased_at, completed_at, cashback_paid)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      userId,
      courseId || null,
      opts.programId || null,
      opts.cohortId || null,
      opts.price || 0,
      opts.status || 'active',
      opts.grade || null,
      opts.progress || 0,
      opts.purchasedAt || ago(60),
      opts.completedAt || null,
      opts.cashback || 0
    );
  return Number(res.lastInsertRowid);
}

function completeCourse(userId, slug, grade, daysAgo, { pricePaid = 0, cashback = 0, viaProgram = false } = {}) {
  const courseId = courseIds[slug];
  const lessons = courseLessons[slug];
  lessons.forEach((lesson, i) => {
    db.prepare(
      'INSERT OR IGNORE INTO lesson_progress (user_id, course_id, lesson_id, score, completed_at) VALUES (?,?,?,?,?)'
    ).run(userId, courseId, lesson.id, lesson.kind === 'test' ? 90 : null, ago(daysAgo - i, 14));
  });
  const assignmentLesson = lessons.find((l) => l.kind === 'assignment');
  if (assignmentLesson) {
    db.prepare(
      `INSERT INTO submissions (user_id, course_id, lesson_id, text, status, grade, feedback, created_at, reviewed_at, reviewed_by)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    ).run(
      userId,
      courseId,
      assignmentLesson.id,
      'Итоговый проект подготовлен по методическим рекомендациям модуля. В приложении — описание проекта, расчёты и план внедрения.',
      'graded',
      grade,
      'Сильная работа: видна связка стратегии и экономики. Рекомендую усилить раздел рисков и добавить сценарии чувствительности.',
      ago(daysAgo - 1, 16),
      ago(daysAgo, 12),
      userIds['anna@icmc.ru']
    );
  }
  const testLesson = lessons.find((l) => l.kind === 'test');
  if (testLesson) {
    db.prepare(
      'INSERT INTO test_attempts (user_id, course_id, lesson_id, answers, score, passed, created_at) VALUES (?,?,?,?,?,?,?)'
    ).run(userId, courseId, testLesson.id, '{}', 90, 1, ago(daysAgo - 1, 15));
  }
  db.prepare(
    `UPDATE enrollments SET status='completed', grade=?, progress=100, completed_at=?, cashback_paid=?
     WHERE user_id=? AND course_id=?`
  ).run(grade, ago(daysAgo, 12), cashback, userId, courseId);
  issueCertificate(userId, courseId, null, 'certificate', `Сертификат об окончании курса «${COURSES.find((c) => c.slug === slug).title}»`, grade, daysAgo);
}

function issueCertificate(userId, courseId, program, type, title, grade, daysAgo) {
  const number = type === 'diploma' ? `ICMC-MBA-${new Date().getFullYear()}-${String(program || 1).padStart(4, '0')}` : makeVerifyNumber('ICMC');
  if (db.prepare('SELECT 1 FROM certificates WHERE number = ?').get(number)) {
    return null;
  }
  const res = db
    .prepare(
      'INSERT INTO certificates (user_id, course_id, program_id, type, number, title, grade, issued_at) VALUES (?,?,?,?,?,?,?,?)'
    )
    .run(userId, courseId, program, type, number, title, grade, ago(daysAgo, 12));
  return Number(res.lastInsertRowid);
}

// Иван: программа MBA + курс по ИИ
const ivan = userIds['ivan@icmc.ru'];
seedTx(ivan, 750000, 'topup', 'Пополнение бонусного счёта · ЮKassa (демо)', 120);
seedTx(ivan, -PROGRAM.price, 'purchase', `Покупка программы «${PROGRAM.title}»`, 118);
seedTx(ivan, -30000, 'purchase', 'Покупка курса «ИИ в бизнесе: первые шаги»', 100);
seedTx(ivan, 6000, 'cashback', 'Кэшбэк за курс «ИИ в бизнесе» (оценка 5)', 92);

enroll(ivan, null, { programId, price: PROGRAM.price, purchasedAt: ago(118) });
const mbaGrades = { 'm01-strategy': 5, 'm02-finance': 4, 'm03-marketing': 5, 'm04-operations': 5, 'm05-people': 4, 'm06-regions': 5, 'm07-innovation': 4, 'm08-data': 5 };
Object.entries(mbaGrades).forEach(([slug, grade], i) => {
  enroll(ivan, courseIds[slug], { viaProgram: true, price: 0, purchasedAt: ago(118 - i) });
  completeCourse(ivan, slug, grade, 100 - i * 10, { viaProgram: true });
});
enroll(ivan, courseIds['ai-business'], { price: 30000, status: 'completed', grade: 5, progress: 100, purchasedAt: ago(100), completedAt: ago(92), cashback: 6000 });
completeCourse(ivan, 'ai-business', 5, 92, { pricePaid: 30000, cashback: 6000 });
// m09 — в процессе
enroll(ivan, courseIds['m09-leadership'], { price: 0, cohortId: cohortMba, purchasedAt: ago(118) });
db.prepare('UPDATE enrollments SET progress=67 WHERE user_id=? AND course_id=?').run(ivan, courseIds['m09-leadership']);
courseLessons['m09-leadership'].slice(0, 2).forEach((lesson, i) => {
  db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, score, completed_at) VALUES (?,?,?,?,?)').run(
    ivan, courseIds['m09-leadership'], lesson.id, null, ago(6 - i, 18)
  );
});
const ivanProject = courseLessons['m09-leadership'].find((l) => l.kind === 'assignment');
db.prepare(
  `INSERT INTO submissions (user_id, course_id, lesson_id, text, status, created_at)
   VALUES (?,?,?,?,?,?)`
).run(
  ivan,
  courseIds['m09-leadership'],
  ivanProject.id,
  'Финальный питч проекта «Урал-Металл: сервисная платформа для металлообработки». Проблема: малые производства не могут позволить себе собственный инжиниринг. Решение: платформа подрядчиков с гарантией качества и SLA. Модель: подписка + комиссия 8% с заказа. Traction: 14 пилотов, 3 платных контракта, выручка 4,2 млн ₽ за квартал. Запрос: 25 млн ₽ на масштабирование на Урале и в Поволжье. В приложении — финмодель, план найма и карта рисков.',
  'pending',
  ago(2, 19)
);
addCohortStudent(cohortMba, ivan);

// Мария
const maria = userIds['maria@icmc.ru'];
seedTx(maria, 250000, 'topup', 'Пополнение бонусного счёта · ЮKassa (демо)', 80);
seedTx(maria, -60000, 'purchase', 'Покупка курса «Маркетинг и клиентский опыт»', 75);
seedTx(maria, 12000, 'cashback', 'Кэшбэк за курс «Маркетинг» (оценка 5)', 40);
seedTx(maria, -60000, 'purchase', 'Покупка курса «Управление людьми и командами»', 30);
seedTx(maria, -60000, 'purchase', 'Покупка курса «Лидерство и предпринимательское мышление»', 12);
enroll(maria, courseIds['m03-marketing'], { price: 60000, cohortId: cohortMarketing, purchasedAt: ago(75) });
completeCourse(maria, 'm03-marketing', 5, 40, { pricePaid: 60000, cashback: 12000 });
enroll(maria, courseIds['m05-people'], { price: 60000, purchasedAt: ago(30) });
db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)').run(
  maria, courseIds['m05-people'], courseLessons['m05-people'][0].id, ago(3, 19)
);
db.prepare('UPDATE enrollments SET progress=33 WHERE user_id=? AND course_id=?').run(maria, courseIds['m05-people']);
enroll(maria, courseIds['m09-leadership'], { price: 60000, cohortId: cohortMba, purchasedAt: ago(12) });
db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)').run(
  maria, courseIds['m09-leadership'], courseLessons['m09-leadership'][0].id, ago(5, 20)
);
db.prepare('UPDATE enrollments SET progress=33 WHERE user_id=? AND course_id=?').run(maria, courseIds['m09-leadership']);
addCohortStudent(cohortMarketing, maria);
addCohortStudent(cohortMba, maria);

// Алексей
const alexey = userIds['alexey@icmc.ru'];
seedTx(alexey, 250000, 'topup', 'Пополнение бонусного счёта · ЮKassa (демо)', 70);
seedTx(alexey, -60000, 'purchase', 'Покупка курса «Инновации и цифровая трансформация»', 62);
seedTx(alexey, 9600, 'cashback', 'Кэшбэк за курс «Инновации» (оценка 4)', 48);
seedTx(alexey, -60000, 'purchase', 'Покупка курса «Корпоративные финансы»', 35);
seedTx(alexey, -60000, 'purchase', 'Покупка курса «Лидерство и предпринимательское мышление»', 10);
enroll(alexey, courseIds['m07-innovation'], { price: 60000, purchasedAt: ago(62) });
completeCourse(alexey, 'm07-innovation', 4, 48, { pricePaid: 60000, cashback: 9600 });
enroll(alexey, courseIds['m02-finance'], { price: 60000, purchasedAt: ago(35) });
courseLessons['m02-finance'].slice(0, 2).forEach((lesson, i) => {
  db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, score, completed_at) VALUES (?,?,?,?,?)').run(
    alexey, courseIds['m02-finance'], lesson.id, null, ago(20 - i, 20)
  );
});
db.prepare('UPDATE enrollments SET progress=67 WHERE user_id=? AND course_id=?').run(alexey, courseIds['m02-finance']);
const alexeyProject = courseLessons['m07-innovation'].find((l) => l.kind === 'assignment');
db.prepare(
  `INSERT INTO submissions (user_id, course_id, lesson_id, text, status, created_at)
   VALUES (?,?,?,?,?,?)`
).run(
  alexey,
  courseIds['m07-innovation'],
  alexeyProject.id,
  'Дорожная карта цифровой трансформации ТехноПарка: от ручного диспетчеризации к единой платформе. Приоритеты: 1) цифровой двойник парка, 2) автоматизация заявок, 3) ИИ-прогноз загрузки. ROI — 18 месяцев.',
  'revision',
  ago(4, 17)
);
enroll(alexey, courseIds['m09-leadership'], { price: 60000, cohortId: cohortMba, purchasedAt: ago(10) });
db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)').run(
  alexey, courseIds['m09-leadership'], courseLessons['m09-leadership'][0].id, ago(2, 21)
);
db.prepare('UPDATE enrollments SET progress=33 WHERE user_id=? AND course_id=?').run(alexey, courseIds['m09-leadership']);
addCohortStudent(cohortMba, alexey);

// Дарья
const darya = userIds['darya@icmc.ru'];
seedTx(darya, 150000, 'topup', 'Пополнение бонусного счёта · ЮKassa (демо)', 55);
seedTx(darya, -30000, 'purchase', 'Покупка курса «ИИ в бизнесе: первые шаги»', 50);
seedTx(darya, 6000, 'cashback', 'Кэшбэк за курс «ИИ в бизнесе» (оценка 5)', 36);
seedTx(darya, -25000, 'purchase', 'Покупка курса «Управление удалёнными командами»', 20);
seedTx(darya, -60000, 'purchase', 'Покупка курса «Маркетинг и клиентский опыт»', 8);
enroll(darya, courseIds['ai-business'], { price: 30000, status: 'completed', grade: 5, progress: 100, purchasedAt: ago(50), completedAt: ago(36), cashback: 6000 });
completeCourse(darya, 'ai-business', 5, 36, { pricePaid: 30000, cashback: 6000 });
enroll(darya, courseIds['remote-teams'], { price: 25000, purchasedAt: ago(20) });
db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)').run(
  darya, courseIds['remote-teams'], courseLessons['remote-teams'][0].id, ago(6, 18)
);
db.prepare('UPDATE enrollments SET progress=50 WHERE user_id=? AND course_id=?').run(darya, courseIds['remote-teams']);
enroll(darya, courseIds['m03-marketing'], { price: 60000, cohortId: cohortMarketing, purchasedAt: ago(8) });
db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)').run(
  darya, courseIds['m03-marketing'], courseLessons['m03-marketing'][0].id, ago(1, 15)
);
db.prepare('UPDATE enrollments SET progress=33 WHERE user_id=? AND course_id=?').run(darya, courseIds['m03-marketing']);
addCohortStudent(cohortMarketing, darya);

// Сергей
const sergey = userIds['sergey@icmc.ru'];
seedTx(sergey, 150000, 'topup', 'Пополнение бонусного счёта · ЮKassa (демо)', 65);
seedTx(sergey, -60000, 'purchase', 'Покупка курса «Операционная эффективность»', 58);
seedTx(sergey, 9600, 'cashback', 'Кэшбэк за курс «Операционная эффективность» (оценка 4)', 33);
seedTx(sergey, -60000, 'purchase', 'Покупка курса «Регионы РФ и ГЧП»', 15);
enroll(sergey, courseIds['m04-operations'], { price: 60000, purchasedAt: ago(58) });
completeCourse(sergey, 'm04-operations', 4, 33, { pricePaid: 60000, cashback: 9600 });
enroll(sergey, courseIds['m06-regions'], { price: 60000, purchasedAt: ago(15) });
db.prepare('INSERT INTO lesson_progress (user_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)').run(
  sergey, courseIds['m06-regions'], courseLessons['m06-regions'][0].id, ago(2, 12)
);
db.prepare('UPDATE enrollments SET progress=33 WHERE user_id=? AND course_id=?').run(sergey, courseIds['m06-regions']);

// Павел — выпускник программы (для демонстрации верификации диплома)
const pavel = userIds['pavel@icmc.ru'];
seedTx(pavel, 700000, 'topup', 'Пополнение бонусного счёта · ЮKassa (демо)', 300);
seedTx(pavel, -PROGRAM.price, 'purchase', `Покупка программы «${PROGRAM.title}»`, 295);
enroll(pavel, null, { programId, price: PROGRAM.price, status: 'completed', grade: 5, progress: 100, purchasedAt: ago(295), completedAt: ago(15), cashback: 130000 });
for (const slug of mbaModuleSlugs) {
  enroll(pavel, courseIds[slug], { viaProgram: true, price: 0, status: 'completed', grade: 5, progress: 100, purchasedAt: ago(295), completedAt: ago(15) });
}
seedTx(pavel, 130000, 'cashback', 'Кэшбэк за завершение программы MBA (оценка 5)', 15);
issueCertificate(pavel, null, programId, 'diploma', `Диплом ${PROGRAM.title}`, 5, 15);

// Прогресс программы Ивана
db.prepare('UPDATE enrollments SET progress=50 WHERE user_id=? AND program_id=?').run(ivan, programId);

// ─────────────────────────────── документы ───────────────────────────────
function contractBody(user, type, number) {
  const typeTitle = {
    contract: 'Договор на оказание образовательных услуг',
    consent: 'Согласие на обработку персональных данных',
    agreement: 'Дополнительное соглашение к договору'
  }[type];
  const amount = type === 'contract' ? PROGRAM.price : 0;
  return `<div class="doc">
    <div class="doc-head"><div class="doc-brand">ICMC</div><div class="doc-meta">Бизнес-школа ICMC<br>Лицензия № 041234 от 12.03.2021</div></div>
    <h1>${typeTitle}</h1>
    <p class="doc-number">№ ${number} · г. Москва · ${new Date().toLocaleDateString('ru-RU')}</p>
    <p><b>Бизнес-школа ICMC</b> (ООО «Центр бизнес-компетенций»), именуемая в дальнейшем «Исполнитель», и <b>${user.name}</b>, именуемый(ая) в дальнейшем «Заказчик», заключили настоящий документ о нижеследующем.</p>
    <h2>1. Предмет</h2>
    <p>Исполнитель оказывает образовательные услуги по программе «${PROGRAM.title}», а Заказчик оплачивает их в размере <b>${amount.toLocaleString('ru-RU')} ₽</b>.</p>
    <h2>2. Порядок оказания услуг</h2>
    <p>Обучение проходит на платформе ICMC COSMODROM LMS. Доступ предоставляется на период освоения программы и 12 месяцев после завершения.</p>
    <h2>3. Подписи сторон</h2>
    <table class="doc-sign"><tr><td>Исполнитель<br><br>_______________ / Е. А. Ковалёва</td><td>Заказчик<br><br>_______________ / ${user.name}</td></tr></table>
    <p class="doc-note">Документ подписан простой электронной подписью. Код подтверждения и IP-адрес зафиксированы в журнале аудита платформы.</p>
  </div>`;
}

function createDocument(userId, type, daysAgo, status = 'signed') {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const count = db.prepare('SELECT COUNT(*) AS c FROM documents').get().c + 1;
  const prefix = { contract: 'Д', consent: 'С', agreement: 'СГ' }[type];
  const number = `${prefix}-${new Date().getFullYear()}-${String(count).padStart(4, '0')}`;
  const body = contractBody(user, type, number);
  const signedAt = status === 'signed' ? ago(daysAgo, 12) : null;
  const hash = status === 'signed' ? crypto.createHash('sha256').update(body + signedAt).digest('hex') : null;
  const res = db
    .prepare(
      `INSERT INTO documents (user_id, type, title, number, body, status, sign_code, signed_at, sign_ip, sign_hash, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      userId,
      type,
      { contract: 'Договор на оказание образовательных услуг', consent: 'Согласие на обработку персональных данных', agreement: 'Дополнительное соглашение' }[type],
      number,
      body,
      status,
      status === 'signed' ? null : '4821',
      signedAt,
      status === 'signed' ? '185.32.14.77' : null,
      hash,
      ago(daysAgo)
    );
  return Number(res.lastInsertRowid);
}

createDocument(ivan, 'contract', 118, 'signed');
createDocument(ivan, 'consent', 118, 'signed');
createDocument(maria, 'contract', 12, 'pending');
createDocument(maria, 'consent', 12, 'pending');
createDocument(pavel, 'contract', 295, 'signed');

// ─────────────────────────────── чаты ───────────────────────────────
function createChat(type, title, courseId, cohortId, members, messages) {
  const res = db
    .prepare('INSERT INTO chats (type, title, course_id, cohort_id, created_at) VALUES (?,?,?,?,?)')
    .run(type, title, courseId, cohortId, ago(40));
  const chatId = Number(res.lastInsertRowid);
  members.forEach((uid) => {
    db.prepare('INSERT INTO chat_members (chat_id, user_id, last_read_at) VALUES (?,?,?)').run(
      chatId,
      uid,
      uid === ivan ? ago(1) : ago(0)
    );
  });
  messages.forEach((m) => {
    db.prepare('INSERT INTO messages (chat_id, sender_id, text, created_at) VALUES (?,?,?,?)').run(
      chatId,
      userIds[m.from],
      m.text,
      ago(m.days, m.hour || 12)
    );
  });
  return chatId;
}

const chatCohort = createChat(
  'cohort',
  'Поток MBA-2026 · выпускной',
  courseIds['m09-leadership'],
  cohortMba,
  [ivan, maria, alexey, userIds['anna@icmc.ru']],
  [
    { from: 'anna@icmc.ru', text: 'Коллеги, добро пожаловать в выпускной поток! На этой неделе разбираем структуру финального питча. Материалы — в модуле 2.', days: 5, hour: 9 },
    { from: 'ivan@icmc.ru', text: 'Анна, добрый день! Подскажите, насколько детально нужно раскрывать финансовую модель в питче?', days: 4, hour: 14 },
    { from: 'anna@icmc.ru', text: 'Иван, достаточно трёх цифр: выручка, маржа и точка безубыточности. Остальное — в приложении к презентации.', days: 4, hour: 15 },
    { from: 'maria@icmc.ru', text: 'Коллеги, я подготовила шаблон финмодели, могу поделиться на пятничном созвоне.', days: 2, hour: 11 }
  ]
);

const chatCourse = createChat(
  'course',
  'MBA · Цифровая трансформация',
  courseIds['m09-leadership'],
  null,
  [ivan, maria, alexey, darya, userIds['anna@icmc.ru']],
  [
    { from: 'anna@icmc.ru', text: 'Напоминаю: вопросы по программе можно задавать здесь, ответ в течение рабочего дня.', days: 6, hour: 10 },
    { from: 'darya@icmc.ru', text: 'Подскажите, запись вебинара по питчу будет доступна?', days: 1, hour: 16 },
    { from: 'anna@icmc.ru', text: 'Да, запись появится в календаре в течение 24 часов после встречи.', days: 1, hour: 17 }
  ]
);
db.prepare('UPDATE chat_members SET last_read_at = ? WHERE chat_id = ? AND user_id = ?').run(ago(3), chatCourse, ivan);

const chatPersonal = createChat(
  'personal',
  'Анна Морозова',
  null,
  null,
  [ivan, userIds['anna@icmc.ru']],
  [
    { from: 'ivan@icmc.ru', text: 'Анна, отправил финальный питч на проверку. Буду признателен за обратную связь по структуре.', days: 2, hour: 19 },
    { from: 'anna@icmc.ru', text: 'Иван, приняла. Посмотрю до пятницы и дам развёрнутые комментарии.', days: 2, hour: 20 }
  ]
);

createChat(
  'teachers',
  'Преподавательская',
  null,
  null,
  [userIds['anna@icmc.ru'], userIds['dmitry@icmc.ru'], userIds['olga@icmc.ru'], userIds['admin@icmc.ru']],
  [
    { from: 'admin@icmc.ru', text: 'Коллеги, обновил шаблон диплома и добавил QR-верификацию. Проверьте, пожалуйста, до конца недели.', days: 3, hour: 10 },
    { from: 'dmitry@icmc.ru', text: 'Посмотрел, выглядит отлично. Предлагаю добавить в диплом название программы на английском.', days: 2, hour: 12 }
  ]
);

// ─────────────────────────────── события ───────────────────────────────
function addEvent(title, type, courseId, cohortId, startAt, duration, joinUrl, recordingUrl, createdBy) {
  db.prepare(
    'INSERT INTO events (title, type, course_id, cohort_id, start_at, duration, join_url, recording_url, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)'
  ).run(title, type, courseId, cohortId, startAt, duration, joinUrl, recordingUrl, createdBy, ago(5));
}
db.prepare('UPDATE chats SET title = ? WHERE id = ?').run('Поток MBA-2026 · выпускной', chatCohort);
addEvent('Финальный питч: разбор структуры и Q&A', 'webinar', courseIds['m09-leadership'], cohortMba, ahead(2, 18), 90, 'https://telemost.yandex.ru/j/icmc-mba-pitch', null, userIds['anna@icmc.ru']);
addEvent('Стратегическая сессия: конкурентный анализ', 'webinar', courseIds['m01-strategy'], null, ahead(6, 17), 120, 'https://telemost.yandex.ru/j/icmc-strategy', null, userIds['anna@icmc.ru']);
addEvent('Дедлайн: финальный питч программы', 'deadline', courseIds['m09-leadership'], cohortMba, ahead(10, 23), 0, null, null, userIds['anna@icmc.ru']);
addEvent('Вебинар «Клиентские метрики роста»', 'webinar', courseIds['m03-marketing'], cohortMarketing, ago(3, 18), 90, null, 'https://kinescope.io/icmc-marketing-recording', userIds['olga@icmc.ru']);

// ─────────────────────────────── достижения, XP ───────────────────────────────
function giveAchievements(userId, codes) {
  codes.forEach((code) => {
    db.prepare('INSERT OR IGNORE INTO user_achievements (user_id, code, unlocked_at) VALUES (?,?,?)').run(
      userId,
      code,
      ago(30, 12)
    );
  });
}

giveAchievements(ivan, ['first_lesson', 'colonizer', 'builder', 'explorer', 'investor', 'perfect', 'collector', 'streak_7']);
giveAchievements(maria, ['first_lesson', 'builder', 'perfect', 'investor', 'streak_7']);
giveAchievements(alexey, ['first_lesson', 'builder', 'investor', 'perfect', 'colonizer']);
giveAchievements(darya, ['first_lesson', 'community']);
giveAchievements(sergey, ['first_lesson', 'builder', 'investor']);

const xpByEmail = {
  'ivan@icmc.ru': 5400,
  'maria@icmc.ru': 2150,
  'alexey@icmc.ru': 1780,
  'darya@icmc.ru': 980,
  'sergey@icmc.ru': 1520,
  'pavel@icmc.ru': 6400
};
for (const [email, xp] of Object.entries(xpByEmail)) {
  db.prepare('UPDATE users SET xp = ? WHERE id = ?').run(xp, userIds[email]);
}

// ─────────────────────────────── уведомления ───────────────────────────────
function addNotification(userId, text, kind, link, days, read = 0) {
  db.prepare(
    'INSERT INTO notifications (user_id, text, kind, link, is_read, created_at) VALUES (?,?,?,?,?,?)'
  ).run(userId, text, kind, link, read, ago(days, 13));
}
addNotification(ivan, 'Работа «Финальный питч» отправлена на проверку куратору.', 'submission', '#/learning', 2);
addNotification(ivan, 'Новый вебинар: «Финальный питч: разбор структуры и Q&A» — через 2 дня.', 'webinar', '#/calendar', 1);
addNotification(ivan, 'Сертификат по курсу «Данные и кибербезопасность» готов.', 'certificate', '#/documents', 10, 1);
addNotification(ivan, 'В чате потока MBA-2026 новое сообщение.', 'chat', '#/chats', 1);
addNotification(maria, 'Документ «Договор на оказание образовательных услуг» ожидает подписи.', 'document', '#/documents', 5);
addNotification(maria, 'Курс «Маркетинг и клиентский опыт» завершён. Кэшбэк 12 000 ₡ зачислен.', 'cashback', '#/wallet', 40, 1);
addNotification(alexey, 'Работа по курсу «Инновации» возвращена на доработку.', 'submission', '#/learning', 4);
addNotification(alexey, 'Дедлайн финального питча — через 10 дней.', 'deadline', '#/calendar', 1);

// ─────────────────────────────── журналы ───────────────────────────────
function addAudit(userId, action, entity, entityId, meta, daysAgo, ip = '185.32.14.77') {
  db.prepare('INSERT INTO audit_log (user_id, action, entity, entity_id, meta, ip, created_at) VALUES (?,?,?,?,?,?,?)').run(
    userId,
    action,
    entity,
    entityId,
    meta ? JSON.stringify(meta) : null,
    ip,
    ago(daysAgo, 12)
  );
}
addAudit(ivan, 'auth.login', 'user', ivan, { method: 'password' }, 0);
addAudit(ivan, 'enrollment.purchase', 'program', programId, { amount: PROGRAM.price }, 118);
addAudit(ivan, 'lesson.complete', 'lesson', courseLessons['m09-leadership'][1].id, { course: 'm09-leadership' }, 5);
addAudit(ivan, 'submission.create', 'lesson', ivanProject.id, { course: 'm09-leadership' }, 2);
addAudit(maria, 'document.sign', 'document', 1, { method: 'SMS' }, 118);
addAudit(userIds['anna@icmc.ru'], 'submission.review', 'submission', 1, { grade: 5 }, 40);
addAudit(userIds['admin@icmc.ru'], 'course.publish', 'course', courseIds['m09-leadership'], {}, 20);

const loginRows = [
  [ivan, 'ivan@icmc.ru', '185.32.14.77', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', 0],
  [ivan, 'ivan@icmc.ru', '95.24.18.12', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Safari/604.1', 2],
  [maria, 'maria@icmc.ru', '178.45.9.31', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) Safari/605.1', 1],
  [alexey, 'alexey@icmc.ru', '46.187.22.9', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/131.0', 1]
];
for (const row of loginRows) {
  db.prepare('INSERT INTO login_log (user_id, email, ip, user_agent, created_at) VALUES (?,?,?,?,?)').run(
    row[0], row[1], row[2], row[3], ago(row[4], 9)
  );
}

console.log('Seed complete.');
console.log('Users:', db.prepare('SELECT COUNT(*) AS c FROM users').get().c);
console.log('Courses:', db.prepare('SELECT COUNT(*) AS c FROM courses').get().c);
console.log('Lessons:', db.prepare('SELECT COUNT(*) AS c FROM lessons').get().c);
console.log('Enrollments:', db.prepare('SELECT COUNT(*) AS c FROM enrollments').get().c);
console.log('Certificates:', db.prepare('SELECT COUNT(*) AS c FROM certificates').get().c);
console.log('Login: ivan@icmc.ru / demo1234 (студент), anna@icmc.ru (преподаватель), admin@icmc.ru (админ)');
