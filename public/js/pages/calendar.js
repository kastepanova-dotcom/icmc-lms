import { get, post, refreshMe } from '../api.js';
import { emptyState, esc, fmtDate, fmtDateTime, icon, openModal, qs, toast } from '../ui.js';

function dateKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function render(root, ctx) {
  const data = await get('/api/calendar');
  const items = [
    ...data.events.map((e) => ({ ...e, source: 'event' })),
    ...data.deadlines.map((d) => ({ ...d, source: 'deadline', duration: 0 }))
  ].sort((a, b) => new Date(a.startAt) - new Date(b.startAt));

  const groups = new Map();
  for (const item of items) {
    const key = dateKey(item.startAt);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const next = items.find((i) => new Date(i.startAt) >= new Date());
  ctx?.setTitle('Календарь', '');

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Расписание</div>
        <div class="h1" style="margin-top:8px">Календарь обучения</div>
        <div class="sub">Вебинары, защиты проектов и дедлайны. Все события синхронизированы с вашими курсами и потоком.</div>
      </div>
      <div class="row">
        ${data.canCreate ? `<button class="btn btn-primary" id="create-event">${icon('plus', 15)} Добавить событие</button>` : ''}
        <a class="btn btn-ghost" href="#/chats">${icon('chat', 15)} Чат</a>
      </div>
    </div>

    <div class="cal-grid">
      <div class="card card-pad">
        <div class="card-head">
          <div><div class="card-title">${icon('calendar', 18)} Ближайшие события</div><div class="card-sub">${items.length} событий и дедлайнов</div></div>
          <span class="chip">${next ? 'следующее ' + fmtDate(next.startAt, { short: true }) : 'расписание свободно'}</span>
        </div>
        ${items.length
          ? [...groups.entries()].map(([key, list]) => `<div class="cal-day">
              <div class="cal-date"><div class="d">${new Date(list[0].startAt).getDate()}</div><div class="m">${new Date(list[0].startAt).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '')}</div></div>
              <div class="cal-items">
                ${list.map((i) => `<div class="cal-item ${i.source === 'deadline' ? 'deadline' : ''}">
                  <span class="dot"></span>
                  <div class="grow"><div class="t">${esc(i.title)}</div><div class="m">${i.source === 'deadline' ? esc(i.course || 'Дедлайн задания') : fmtDateTime(i.startAt) + (i.duration ? ' · ' + i.duration + ' мин' : '')}</div></div>
                  ${i.joinUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(i.joinUrl)}" target="_blank" rel="noopener">${icon('video', 13)} Войти</a>` : ''}
                  ${i.recordingUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(i.recordingUrl)}" target="_blank" rel="noopener">${icon('play', 13)} Запись</a>` : ''}
                  ${i.source === 'deadline' && i.courseSlug ? `<a class="btn btn-sm" href="#/learn/${esc(i.courseSlug)}">Курс</a>` : ''}
                </div>`).join('')}
              </div>
            </div>`).join('')
          : emptyState('calendar', 'Событий пока нет', 'Создайте вебинар или дождитесь расписания потока.')}
      </div>

      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px">${icon('info', 18)} Как это работает</div>
          <div class="small muted" style="line-height:1.7">Вебинары проходят в Яндекс Телемост. Ссылка на встречу активна за 15 минут до начала, запись появляется в календаре в течение суток. Дедлайны заданий рассчитываются от даты открытия курса.</div>
          <div class="divider"></div>
          <div class="between small"><span class="muted">Часовой пояс</span><b>Europe/Moscow</b></div>
          <div class="between small" style="margin-top:8px"><span class="muted">Напоминания</span><b>за 24 часа и за 1 час</b></div>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px">${icon('video', 18)} Записи лекций</div>
          <div class="small muted" style="line-height:1.7">Если не успеваете на вебинар — запись и транскрипт доступны в уроке курса.</div>
          <a class="btn btn-ghost btn-sm btn-block" style="margin-top:12px" href="#/learning">${icon('play', 14)} Мои курсы</a>
        </div>
      </div>
    </div>`;

  qs('#create-event', root)?.addEventListener('click', () => openEventModal(root, ctx));
}

async function openEventModal(root, ctx) {
  let courses = [];
  try {
    const t = await get('/api/teacher');
    courses = t.courses.filter((c) => c.status === 'published');
  } catch {
    try {
      const e = await get('/api/expert');
      courses = e.courses.filter((c) => c.status === 'published');
    } catch {}
  }
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Новое событие</div><div class="modal-sub">Вебинар, защита или дедлайн</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <form id="event-form">
      <div class="form-grid">
        <div class="field span-2"><label>Название</label><input class="input" name="title" placeholder="Например, разбор финальных питчей" required></div>
        <div class="field"><label>Тип</label><select class="select" name="type"><option value="webinar">Вебинар</option><option value="deadline">Дедлайн</option><option value="meeting">Встреча</option></select></div>
        <div class="field"><label>Длительность, мин</label><input class="input" type="number" name="duration" value="90" min="0" max="480"></div>
        <div class="field span-2"><label>Дата и время</label><input class="input" type="datetime-local" name="startAt" required></div>
        <div class="field span-2"><label>Ссылка на трансляцию</label><input class="input" name="joinUrl" placeholder="https://telemost.yandex.ru/j/…"></div>
        ${courses.length ? `<div class="field span-2"><label>Курс</label><select class="select" name="courseId"><option value="">Все студенты</option>${courses.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select></div>` : ''}
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Создать событие</button></div>
    </form>`);
  el.querySelector('#event-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const fd = new FormData(f);
    const startAt = fd.get('startAt');
    if (!startAt) return toast('Укажите дату и время', 'error');
    try {
      await post('/api/events', {
        title: String(fd.get('title')),
        type: String(fd.get('type')),
        startAt: new Date(startAt).toISOString(),
        duration: Number(fd.get('duration')) || 60,
        joinUrl: String(fd.get('joinUrl') || ''),
        courseId: fd.get('courseId') ? Number(fd.get('courseId')) : null
      });
      close();
      toast('Событие добавлено в календарь', 'success');
      await refreshMe();
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}
