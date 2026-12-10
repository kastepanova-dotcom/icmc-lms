const BASE = 'http://127.0.0.1:4310';
let cookie = '';
function setCookies(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (raw.length) cookie = raw[0].split(';')[0];
}
async function req(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  setCookies(res);
  const data = await res.json().catch(() => null);
  console.log(res.status, method, path, res.ok ? '' : JSON.stringify(data));
  if (!res.ok) throw new Error(`${method} ${path}`);
  return data;
}

await req('POST', '/api/auth/login', { email: 'anna@icmc.ru', password: 'demo1234' });
const course = await req('GET', '/api/teacher/courses/1');
const moduleId = course.modules[0].id;

const created = await req('POST', `/api/teacher/modules/${moduleId}/lessons`, {
  title: 'Тест конструктора урока',
  kind: 'video',
  duration: 25,
  summary: 'Проверка всех полей конструктора',
  isFree: true,
  content: [
    { t: 'h', text: 'Введение' },
    { t: 'p', text: 'Полноценный текст урока с **разметкой** и абзацами.' },
    { t: 'list', items: ['Первый тезис', 'Второй тезис', 'Третий тезис'] },
    { t: 'quote', text: 'Стратегия — это выбор.', author: 'Майкл Портер' },
    { t: 'note', title: 'Важно', text: 'Не забудьте про домашнее задание.' },
    { t: 'link', title: 'Шаблон финмодели', url: 'https://example.com/template.xlsx', text: 'Скачать шаблон' }
  ],
  videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  test: {
    passScore: 80,
    attempts: 2,
    timeLimit: 15,
    showAnswers: true,
    questions: [
      { id: 'q1', type: 'single', q: 'Выберите правильный ответ', options: ['Неверно', 'Верно'], answer: 1, explanation: 'Верный вариант — второй.', points: 1 },
      { id: 'q2', type: 'multiple', q: 'Выберите все верные', options: ['A', 'B', 'C', 'D'], answer: [0, 2], explanation: 'A и C.', points: 2 },
      { id: 'q3', type: 'text', q: 'Опишите вывод', answer: '', explanation: 'Проверяется вручную.' }
    ]
  },
  assignment: {
    prompt: 'Подготовьте мини-проект по теме урока.',
    criteria: ['Структура', 'Расчёты', 'Выводы'],
    maxScore: 100,
    minWords: 150,
    deadlineDays: 10
  }
});
console.log('created lesson', created.id);

const full = await req('GET', `/api/teacher/lessons/${created.id}`);
const l = full.lesson;
if (l.content.length !== 6) throw new Error('content blocks lost');
if (l.videoUrl.indexOf('youtube.com') === -1) throw new Error('video lost');
if (l.test.questions.length !== 3) throw new Error('test questions lost');
if (l.test.questions[1].answer.length !== 2) throw new Error('multiple answers lost');
if (l.assignment.criteria.length !== 3) throw new Error('criteria lost');
if (!l.isFree) throw new Error('isFree lost');

await req('PATCH', `/api/teacher/lessons/${created.id}`, {
  title: 'Тест конструктора — обновлён',
  content: [
    { t: 'p', text: 'Обновлённый текст.' },
    { t: 'link', title: 'Материал', url: 'https://example.com/material', text: '' }
  ],
  videoUrl: 'https://vk.com/video-123_456',
  test: {
    passScore: 60,
    attempts: 3,
    timeLimit: 0,
    showAnswers: false,
    questions: [{ id: 'q1', type: 'single', q: 'Новый вопрос?', options: ['Да', 'Нет'], answer: 0 }]
  },
  assignment: {
    prompt: 'Новое задание',
    criteria: ['Критерий 1'],
    maxScore: 50,
    minWords: 100,
    deadlineDays: 7
  },
  isFree: false
});

const updated = await req('GET', `/api/teacher/lessons/${created.id}`);
if (updated.lesson.content.length !== 2) throw new Error('patch content failed');
if (updated.lesson.test.questions.length !== 1) throw new Error('patch test failed');
if (!updated.lesson.assignment.prompt.includes('Новое')) throw new Error('patch assignment failed');

cookie = '';
await req('POST', '/api/auth/login', { email: 'ivan@icmc.ru', password: 'demo1234' });
const student = await req('GET', `/api/lessons/${created.id}`);
if (student.lesson.test.questions[0].answer !== undefined) throw new Error('answers leaked to student');
if (!student.lesson.content.some((b) => b.t === 'link')) throw new Error('link missing for student');
if (!student.lesson.videoUrl) throw new Error('video missing for student');

cookie = '';
await req('POST', '/api/auth/login', { email: 'anna@icmc.ru', password: 'demo1234' });
await req('DELETE', `/api/teacher/lessons/${created.id}`);
console.log('CONSTRUCTOR API TEST OK');
