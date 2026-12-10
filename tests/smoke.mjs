const BASE = process.env.BASE_URL || 'http://127.0.0.1:4310';
let cookie = '';

function setCookie(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (raw.length) cookie = raw[0].split(';')[0];
}

async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  setCookie(res);
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

let failed = 0;
function check(name, result, predicate) {
  const ok = result.status === 200 && (!predicate || predicate(result.data));
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` — HTTP ${result.status} ${JSON.stringify(result.data).slice(0, 200)}`}`);
  if (!ok) failed++;
}

async function login(email) {
  cookie = '';
  return call('/api/auth/login', { method: 'POST', body: { email, password: 'demo1234' } });
}

console.log(`\nICMC LMS smoke test · ${BASE}\n`);

check('публичная статистика', await call('/api/public'), (d) => d.students >= 6 && d.courses >= 10);
check('публичная верификация диплома', await call('/api/verify/ICMC-MBA-2026-0001'), (d) => d.valid === true);

check('вход студента', await login('ivan@icmc.ru'), (d) => d.user.role === 'student');
check('дашборд студента', await call('/api/dashboard'), (d) => d.user.email === 'ivan@icmc.ru' && d.activity.length === 7);
check('каталог', await call('/api/catalog'), (d) => d.programs.length >= 1 && d.standalone.length >= 1);
check('курс и уроки', await call('/api/learn/m09-leadership'), (d) => d.modules.length === 2);
check('урок', await call('/api/lessons/26'), (d) => d.lesson && d.lesson.test);
check('кошелёк', await call('/api/wallet'), (d) => typeof d.balance === 'number');
check('документы', await call('/api/documents'), (d) => d.certificates.length >= 1);
check('чаты', await call('/api/chats'), (d) => d.items.length >= 1 && d.contacts.length >= 1);
check('бизнес-карточки', await call('/api/networking'), (d) => d.cards.length > 0 && d.matches.length >= 1);
check('достижения', await call('/api/achievements'), (d) => d.items.length === 10 && d.unlocked >= 1);

check('вход преподавателя', await login('anna@icmc.ru'), (d) => d.user.role === 'teacher');
check('кабинет преподавателя', await call('/api/teacher'), (d) => d.courses.length >= 3);
check('очередь проверки', await call('/api/teacher/submissions'), (d) => Array.isArray(d.items));
check('конструктор урока', await call('/api/teacher/lessons/2'), (d) => d.lesson.test && d.lesson.content.length > 0);
check('журнал оценок', await call('/api/teacher/gradebook/1'), (d) => d.lessons.length === 3);

check('вход эксперта', await login('expert@icmc.ru'), (d) => d.user.role === 'expert');
check('кабинет эксперта', await call('/api/expert'), (d) => d.courses.length >= 2 && d.pending.length >= 1);
check('очередь эксперта', await call('/api/teacher/submissions'), (d) => d.items.length >= 1);

check('вход администратора', await login('admin@icmc.ru'), (d) => d.user.role === 'admin');
check('админ-обзор', await call('/api/admin'), (d) => d.kpis.students >= 6);
check('админ: курсы и уроки', await call('/api/admin/courses'), (d) => d.courses.length >= 11 && d.stats.lessons >= 31);
check('админ: программы', await call('/api/admin/programs'), (d) => d.programs.length >= 2 && d.programs.some((p) => p.courses >= 2));
check('админ: конструктор курса', await call('/api/teacher/courses/1'), (d) => d.authors.length >= 1 && d.course.author_id);
check('пользователи', await call('/api/admin/users'), (d) => d.items.length >= 10);
check('финансы', await call('/api/admin/finance'), (d) => d.totals.topup > 0);
check('когорты', await call('/api/admin/cohorts'), (d) => d.items.length >= 2);
check('аудит', await call('/api/admin/audit'), (d) => d.items.length >= 5);

console.log(failed ? `\nПровалено проверок: ${failed}\n` : '\nВсе проверки пройдены.\n');
process.exitCode = failed ? 1 : 0;
