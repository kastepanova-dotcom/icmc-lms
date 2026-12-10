import { get, patch, post, del, refreshMe, state } from '../api.js';
import { avatarHtml, emptyState, esc, fmtDate, fmtDateTime, fmtMoney, icon, openModal, qs, qsa, statusChip, timeAgo, toast, plural } from '../ui.js';

function tabs(active) {
  return `<div class="tabs">
    <a class="tab ${active === 'overview' ? 'active' : ''}" href="#/teacher">Обзор</a>
    <a class="tab ${active === 'courses' ? 'active' : ''}" href="#/teacher?tab=courses">Мои курсы</a>
    <a class="tab ${active === 'review' ? 'active' : ''}" href="#/teacher?tab=review">Проверка работ</a>
  </div>`;
}

export async function render(root, ctx) {
  if (ctx.action === 'builder') return renderBuilder(root, ctx);
  if (ctx.action === 'gradebook') return renderGradebook(root, ctx);
  return renderOverview(root, ctx);
}

async function renderOverview(root, ctx) {
  const tab = ctx.query.get('tab') || 'overview';
  const data = await get('/api/teacher');
  ctx?.setTitle('Кабинет преподавателя', tab === 'review' ? 'Проверка работ' : '');
  let submissions = [];
  if (tab === 'review') {
    const res = await get('/api/teacher/submissions');
    submissions = res.items;
  }
  const s = data.stats;

  const coursesTable = `<div class="table-wrap"><table class="table">
    <thead><tr><th>Курс</th><th>Статус</th><th>Студентов</th><th>Прогресс</th><th>Цена</th><th></th></tr></thead>
    <tbody>${data.courses.map((c) => `<tr>
      <td><div style="font-weight:700">${esc(c.title)}</div><div class="tiny muted">${c.lessons} уроков</div></td>
      <td>${statusChip(c.status)}</td>
      <td>${c.students}</td>
      <td><div class="row" style="gap:8px"><div class="progress" style="width:80px"><i style="width:${c.avgProgress}%"></i></div><span class="tiny muted">${c.avgProgress}%</span></div></td>
      <td style="white-space:nowrap">${fmtMoney(c.price)}</td>
      <td><div class="row" style="gap:6px;justify-content:flex-end"><a class="btn btn-sm btn-ghost" href="#/teacher/gradebook/${c.id}">Журнал</a><a class="btn btn-sm" href="#/teacher/course/${c.id}">Редактировать</a></div></td>
    </tr>`).join('') || `<tr><td colspan="6">${emptyState('book', 'Курсов пока нет', 'Создайте первый курс и добавьте уроки.')}</td></tr>`}</tbody>
  </table></div>`;

  const reviewList = `<div class="stack">${submissions.map((sub) => `<div class="card" style="padding:18px">
    <div class="between" style="align-items:flex-start;gap:12px">
      <div class="row" style="align-items:flex-start">
        ${avatarHtml(sub.student, 265, 'md')}
        <div><div class="h3">${esc(sub.student)}</div><div class="tiny muted">${esc(sub.course)} · ${esc(sub.lesson)} · ${timeAgo(sub.createdAt)}</div></div>
      </div>
      ${statusChip(sub.status)}
    </div>
    <div class="work-text clamp-3" style="margin-top:12px;max-height:90px">${esc(sub.text)}</div>
    <div class="between" style="margin-top:12px;flex-wrap:wrap;gap:10px">
      <span class="tiny muted">Работа №${sub.id} · ${fmtDate(sub.createdAt)}</span>
      <div class="row">
        ${sub.status === 'pending' ? `<button class="btn btn-sm btn-ghost" data-revision="${sub.id}">На доработку</button>` : ''}
        <button class="btn btn-sm ${sub.canReview ? 'btn-primary' : 'btn-ghost'}" data-review="${sub.id}" ${sub.canReview ? '' : 'disabled'}>${sub.status === 'graded' ? 'Оценка ' + sub.grade + '/5' : 'Проверить'}</button>
      </div>
    </div>
  </div>`).join('') || emptyState('check-circle', 'Очередь пуста', 'Новые работы появятся здесь после отправки студентами.')}</div>`;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Преподавательский кабинет</div>
        <div class="h1" style="margin-top:8px">Управление обучением</div>
        <div class="sub">Курсы, студенты, проверка работ и расписание — в одном рабочем пространстве.</div>
      </div>
      <div class="row wrap">${tabs(tab)}<button class="btn btn-primary" id="create-course">${icon('plus', 15)} Новый курс</button></div>
    </div>

    ${tab === 'overview' ? `
      <div class="kpi-grid">
        <div class="kpi"><div class="k-icon">${icon('book-open', 17)}</div><div class="k-val">${s.courses}</div><div class="k-lbl">${plural(s.courses, ['активный курс', 'активных курса', 'активных курсов'])}</div></div>
        <div class="kpi"><div class="k-icon">${icon('users', 17)}</div><div class="k-val">${s.students}</div><div class="k-lbl">студентов на курсах</div></div>
        <div class="kpi"><div class="k-icon">${icon('clock', 17)}</div><div class="k-val">${s.pending}</div><div class="k-lbl">работ на проверке</div></div>
        <div class="kpi"><div class="k-icon">${icon('star', 17)}</div><div class="k-val">${s.avgGrade || '—'}</div><div class="k-lbl">средняя оценка</div></div>
      </div>
      <div class="teacher-grid">
        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('book-open', 18)} Мои курсы</div><div class="card-sub">Студенты и прогресс</div></div><button class="btn btn-sm" data-create-course>${icon('plus', 13)} Курс</button></div>
          ${coursesTable}
        </div>
        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-head"><div><div class="card-title">${icon('check-circle', 18)} На проверку</div><div class="card-sub">${data.pending.length} работ</div></div><a class="small muted" href="#/teacher?tab=review">Все</a></div>
            ${data.pending.length ? data.pending.slice(0, 3).map((p) => `<div style="padding:11px 0;border-bottom:1px solid rgba(255,255,255,.05)">
              <div class="between" style="align-items:flex-start;gap:10px">
                <div style="min-width:0"><div class="t" style="font-size:13px;font-weight:700">${esc(p.student)}</div><div class="m" style="font-size:11.5px;color:var(--muted);margin-top:3px">${esc(p.lesson)}</div><div class="tiny muted" style="margin-top:2px">${timeAgo(p.createdAt)}</div></div>
                <button class="btn btn-sm btn-ghost" data-review="${p.id}">Проверить</button>
              </div>
            </div>`).join('') : `<div class="empty" style="padding:22px">${icon('check', 22)}<div class="small" style="margin-top:8px">Очередь пуста</div></div>`}
          </div>
          <div class="card card-pad">
            <div class="card-head"><div><div class="card-title">${icon('calendar', 18)} Расписание</div><div class="card-sub">Ближайшие события</div></div></div>
            ${data.upcoming.length ? data.upcoming.map((e) => `<div class="between small" style="padding:8px 0"><span><b>${esc(e.title)}</b><br><span class="tiny muted">${fmtDateTime(e.startAt)}</span></span><span class="chip">${e.type === 'webinar' ? 'вебинар' : e.type === 'deadline' ? 'дедлайн' : e.type}</span></div>`).join('') : '<div class="tiny muted">Событий нет</div>'}
          </div>
        </div>
      </div>
    ` : tab === 'courses' ? `
      <div class="card card-pad">
        <div class="card-head"><div><div class="card-title">${icon('book', 18)} Все курсы</div><div class="card-sub">Черновики и опубликованные</div></div><button class="btn btn-primary btn-sm" data-create-course>${icon('plus', 14)} Создать курс</button></div>
        ${coursesTable}
      </div>
    ` : `
      <div class="card card-pad">
        <div class="card-head"><div><div class="card-title">${icon('check-circle', 18)} Работы студентов</div><div class="card-sub">${submissions.length} в списке</div></div><span class="chip gold">${submissions.filter((x) => x.status === 'pending').length} ${plural(submissions.filter((x) => x.status === 'pending').length, ['ждёт', 'ждут', 'ждут'])}</span></div>
        ${reviewList}
      </div>
    `}`;

  qsa('[data-create-course], #create-course', root).forEach((btn) => btn.addEventListener('click', () => openCourseCreate(root, ctx)));
  qsa('[data-review]', root).forEach((btn) => btn.addEventListener('click', () => openReview(Number(btn.dataset.review), root, ctx)));
  qsa('[data-revision]', root).forEach((btn) => btn.addEventListener('click', () => requestRevision(Number(btn.dataset.revision), root, ctx)));
}

function openCourseCreate(root, ctx) {
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Новый курс</div><div class="modal-sub">Черновик можно доработать в конструкторе</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <form id="course-form">
      <div class="form-grid">
        <div class="field span-2"><label>Название курса</label><input class="input" name="title" placeholder="Например, Управление изменениями" required></div>
        <div class="field span-2"><label>Короткое описание</label><input class="input" name="subtitle" placeholder="О чём курс и для кого"></div>
        <div class="field span-2"><label>Полное описание</label><textarea class="textarea" name="description" rows="3" placeholder="Цели, результаты, структура"></textarea></div>
        <div class="field"><label>Категория</label><input class="input" name="category" value="Бизнес"></div>
        <div class="field"><label>Уровень</label><select class="select" name="level"><option>Базовый</option><option>Продвинутый</option></select></div>
        <div class="field"><label>Цена, ₡</label><input class="input" type="number" name="price" value="30000" min="0" step="1000"></div>
        <div class="field"><label>Часы</label><input class="input" type="number" name="hours" value="24" min="1"></div>
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Создать черновик</button></div>
    </form>`);
  el.querySelector('#course-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const res = await post('/api/teacher/courses', {
        title: fd.get('title'),
        subtitle: fd.get('subtitle'),
        description: fd.get('description'),
        category: fd.get('category'),
        level: fd.get('level'),
        price: Number(fd.get('price')),
        hours: Number(fd.get('hours'))
      });
      close();
      toast('Курс создан. Добавьте уроки и опубликуйте.', 'success');
      location.hash = `#/teacher/course/${res.id}`;
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function openReview(id, root, ctx) {
  let data;
  try {
    data = await get('/api/teacher/submissions?status=all');
  } catch (err) {
    return toast(err.message, 'error');
  }
  const sub = data.items.find((x) => x.id === id);
  if (!sub) return toast('Работа не найдена', 'error');
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Проверка работы</div><div class="modal-sub">${esc(sub.student)} · ${esc(sub.course)}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="small muted" style="margin-bottom:8px">${esc(sub.lesson)} · ${fmtDateTime(sub.createdAt)}</div>
    <div class="work-text">${esc(sub.text)}</div>
    ${(sub.files || []).length ? `<div class="lesson-attachments" style="margin-top:12px"><div class="tiny muted" style="margin-bottom:6px">Файлы работы</div>${sub.files.map((f) => `<a class="file-row" href="${esc(f.url)}" target="_blank" rel="noopener"><span class="file-icon">${icon('document', 16)}</span><span class="grow"><span class="file-name">${esc(f.name)}</span><span class="file-meta">${Math.max(1, Math.round(f.size / 1024))} КБ</span></span>${icon('download', 15)}</a>`).join('')}</div>` : ''}
    ${sub.feedback ? `<div class="lesson-note" style="margin-top:12px"><div class="t">Ваш предыдущий комментарий</div><div class="x">${esc(sub.feedback)}</div></div>` : ''}
    <div class="divider"></div>
    <div class="field"><label>Оценка</label><div class="grade-picker" id="grade-picker">${[2, 3, 4, 5].map((g) => `<button type="button" class="grade-btn" data-grade="${g}">${g}</button>`).join('')}</div></div>
    <div class="field" style="margin-top:14px"><label>Комментарий студенту</label><textarea class="textarea" id="review-feedback" rows="3" placeholder="Что получилось, что усилить…">${esc(sub.feedback || '')}</textarea></div>
    <div class="modal-foot">
      ${sub.status !== 'graded' ? `<button class="btn btn-ghost" id="revision-btn">Вернуть на доработку</button>` : ''}
      <button class="btn btn-primary" id="grade-btn">Выставить оценку</button>
    </div>`, { wide: true });
  let grade = sub.grade || 5;
  const pick = (g) => {
    grade = g;
    el.querySelectorAll('[data-grade]').forEach((b) => b.classList.toggle('active', Number(b.dataset.grade) === g));
  };
  pick(grade);
  el.querySelectorAll('[data-grade]').forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.grade))));
  el.querySelector('#grade-btn').addEventListener('click', async () => {
    try {
      await post(`/api/teacher/submissions/${id}/review`, { grade, feedback: el.querySelector('#review-feedback').value, action: 'grade' });
      close();
      await refreshMe();
      toast('Оценка выставлена, студент получил уведомление', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  el.querySelector('#revision-btn')?.addEventListener('click', async () => {
    try {
      await post(`/api/teacher/submissions/${id}/review`, { feedback: el.querySelector('#review-feedback').value, action: 'revision' });
      close();
      toast('Работа возвращена на доработку', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function requestRevision(id, root, ctx) {
  try {
    await post(`/api/teacher/submissions/${id}/review`, { action: 'revision', feedback: 'Требуется доработка: добавьте расчёты и выводы.' });
    toast('Работа возвращена на доработку', 'success');
    await render(root, ctx);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function renderBuilder(root, ctx) {
  const courseId = Number(ctx.params[0]);
  const data = await get(`/api/teacher/courses/${courseId}`);
  const { course, modules, students } = data;
  const adminMode = state.user && ['admin', 'superadmin'].includes(state.user.role);
  const authors = data.authors || [];
  ctx?.setTitle(course.title, 'Конструктор');
  const lessonsCount = modules.reduce((s, m) => s + m.lessons.length, 0);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <a class="row small muted" href="${adminMode ? '#/admin/courses' : '#/teacher?tab=courses'}" style="margin-bottom:8px">${icon('arrow-left', 14)} ${adminMode ? 'Курсы и уроки' : 'Мои курсы'}</a>
        <div class="row wrap" style="gap:10px"><div class="h1">${esc(course.title)}</div>${adminMode ? '<span class="chip gold">Админ-режим</span>' : ''}</div>
        <div class="sub">${lessonsCount} ${plural(lessonsCount, ['урок', 'урока', 'уроков'])} · ${students.length} ${plural(students.length, ['студент', 'студента', 'студентов'])} · ${statusChip(course.status)}${adminMode && course.author_id ? ` · автор ${esc(authors.find((a) => a.id === course.author_id)?.name || 'не назначен')}` : ''}</div>
      </div>
      <div class="row wrap">
        <a class="btn btn-ghost" href="#/teacher/gradebook/${course.id}">${icon('list', 15)} Журнал</a>
        ${course.status !== 'published' ? `<button class="btn btn-primary" id="publish">${icon('check', 15)} Опубликовать</button>` : `<a class="btn btn-ghost" href="#/course/${course.slug}">${icon('eye', 15)} На сайте</a>`}
      </div>
    </div>

    <div class="builder-layout">
      <aside class="card builder-tree">
        <div class="card-head" style="margin-bottom:12px"><div class="card-title" style="font-size:14px">${icon('layers', 16)} Структура</div><span class="chip">${modules.length} мод.</span></div>
        ${modules.map((m) => `<div class="tree-module">
          <div class="tree-module-head">${icon('chevron-down', 13)} <span class="grow truncate">${esc(m.title)}</span><span class="tiny muted">${m.lessons.length}</span></div>
          ${m.lessons.map((l) => `<div class="tree-lesson">
            ${icon(l.kind === 'video' ? 'play' : l.kind === 'assignment' ? 'edit' : 'book-open', 13)}
            <span class="grow truncate">${esc(l.title)}</span>
            <button class="icon-btn" style="width:26px;height:26px" data-edit-lesson="${l.id}" title="Редактировать">${icon('edit', 12)}</button>
          </div>`).join('')}
          <button class="btn btn-ghost btn-sm btn-block" style="border-radius:0" data-add-lesson="${m.id}">${icon('plus', 12)} Урок</button>
        </div>`).join('')}
        <button class="btn btn-ghost btn-block" id="add-module" style="margin-top:10px">${icon('plus', 14)} Добавить модуль</button>
      </aside>

      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('settings', 18)} Настройки курса</div><div class="card-sub">Название, описание и стоимость</div></div></div>
          <form id="course-settings">
            <div class="form-grid">
              <div class="field span-2"><label>Название</label><input class="input" name="title" value="${esc(course.title)}" required></div>
              <div class="field span-2"><label>Подзаголовок</label><input class="input" name="subtitle" value="${esc(course.subtitle || '')}"></div>
              <div class="field span-2"><label>Описание</label><textarea class="textarea" name="description" rows="3">${esc(course.description || '')}</textarea></div>
              <div class="field"><label>Цена, ₡</label><input class="input" type="number" name="price" value="${course.price}" min="0" step="1000"></div>
              <div class="field"><label>Часы</label><input class="input" type="number" name="hours" value="${course.hours}" min="1"></div>
              <div class="field"><label>Категория</label><input class="input" name="category" value="${esc(course.category || '')}"></div>
              <div class="field"><label>Уровень</label><input class="input" name="level" value="${esc(course.level || '')}"></div>
              ${adminMode ? `<div class="field span-2"><label>Автор курса</label><select class="select" name="authorId">${authors.map((a) => `<option value="${a.id}" ${a.id === course.author_id ? 'selected' : ''}>${esc(a.name)} — ${a.role === 'teacher' ? 'преподаватель' : 'администратор'}</option>`).join('')}</select></div>` : ''}
            </div>
            <div class="between" style="margin-top:16px"><label class="row small muted" style="cursor:pointer"><input type="checkbox" name="sequential" ${course.sequential ? 'checked' : ''} style="accent-color:var(--violet)"> Последовательное прохождение</label><button class="btn btn-primary" type="submit">Сохранить</button></div>
          </form>
        </div>

        ${adminMode ? `<div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('shield', 18)} Публикация и доступ</div><div class="card-sub">Административное управление курсом</div></div>${statusChip(course.status)}</div>
          <div class="small muted" style="line-height:1.65">Публикация открывает курс в каталоге. Снятие с публикации скрывает его от студентов, но сохраняет прогресс, документы и историю зачислений.</div>
          <div class="row wrap" style="margin-top:14px">
            ${course.status !== 'published' ? `<button class="btn btn-primary btn-sm" data-builder-status="published">${icon('check', 14)} Опубликовать</button>` : ''}
            ${course.status === 'published' ? `<button class="btn btn-ghost btn-sm" data-builder-status="archived">${icon('lock', 14)} Снять с публикации</button>` : ''}
            ${course.status === 'archived' ? `<button class="btn btn-ghost btn-sm" data-builder-status="draft">${icon('refresh', 14)} Вернуть в черновик</button>` : ''}
          </div>
        </div>` : ''}

        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('users', 18)} Студенты</div><div class="card-sub">${students.length} записаны</div></div><a class="btn btn-sm btn-ghost" href="#/teacher/gradebook/${course.id}">Журнал оценок</a></div>
          ${students.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Студент</th><th>Прогресс</th><th>Статус</th><th>Оценка</th></tr></thead><tbody>
            ${students.map((s) => `<tr><td><div style="font-weight:600">${esc(s.name)}</div><div class="tiny muted">${esc(s.email)}</div></td><td>${s.progress}%</td><td>${statusChip(s.status)}</td><td>${s.grade || '—'}</td></tr>`).join('')}
          </tbody></table></div>` : emptyState('users', 'Студентов пока нет', 'Они появятся после покупки курса.')}
        </div>
      </div>
    </div>`;

  qs('#publish', root)?.addEventListener('click', async () => {
    try {
      await post(`/api/teacher/courses/${course.id}/publish`, {});
      toast('Курс опубликован', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  qsa('[data-builder-status]', root).forEach((btn) =>
    btn.addEventListener('click', async () => {
      const status = btn.dataset.builderStatus;
      btn.setAttribute('aria-busy', 'true');
      try {
        await post(`/api/admin/courses/${course.id}/status`, { status });
        toast(status === 'published' ? 'Курс опубликован' : status === 'archived' ? 'Курс снят с публикации' : 'Курс переведён в черновик', 'success');
        await render(root, ctx);
      } catch (err) {
        toast(err.message, 'error');
        btn.removeAttribute('aria-busy');
      }
    })
  );
  qs('#course-settings', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await patch(`/api/teacher/courses/${course.id}`, {
        title: fd.get('title'),
        subtitle: fd.get('subtitle'),
        description: fd.get('description'),
        price: Number(fd.get('price')),
        hours: Number(fd.get('hours')),
        category: fd.get('category'),
        level: fd.get('level'),
        sequential: !!fd.get('sequential'),
        authorId: adminMode ? Number(fd.get('authorId')) : undefined
      });
      await refreshMe();
      toast('Настройки сохранены', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  qs('#add-module', root)?.addEventListener('click', () => addModule(course.id, root, ctx));
  qsa('[data-add-lesson]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      location.hash = `#/teacher/lesson/new?course=${course.id}&module=${btn.dataset.addLesson}`;
    })
  );
  qsa('[data-edit-lesson]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      location.hash = `#/teacher/lesson/${btn.dataset.editLesson}`;
    })
  );
}

function addModule(courseId, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">Новый модуль</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <form id="module-form"><div class="field"><label>Название модуля</label><input class="input" name="title" placeholder="Модуль 2 · Практика" required></div>
    <div class="field" style="margin-top:12px"><label>Короткое описание</label><input class="input" name="summary"></div>
    <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Добавить</button></div></form>`);
  el.querySelector('#module-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await post(`/api/teacher/courses/${courseId}/modules`, { title: fd.get('title'), summary: fd.get('summary') });
      close();
      toast('Модуль добавлен', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function addLesson(courseId, moduleId, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">Новый урок</div><div class="modal-sub">Контент, тест или задание</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <form id="lesson-form">
      <div class="form-grid">
        <div class="field span-2"><label>Название</label><input class="input" name="title" placeholder="Например, Анализ стейкхолдеров" required></div>
        <div class="field"><label>Тип</label><select class="select" name="kind"><option value="video">Видеолекция</option><option value="text">Текст</option><option value="assignment">Задание</option><option value="test">Тест</option></select></div>
        <div class="field"><label>Длительность, мин</label><input class="input" type="number" name="duration" value="15"></div>
        <div class="field span-2"><label>Краткое описание</label><input class="input" name="summary"></div>
        <div class="field span-2"><label>Текст урока</label><textarea class="textarea" name="contentText" rows="6" placeholder="Абзацы разделяйте пустой строкой"></textarea></div>
        <div class="field span-2"><label>Вопросы теста (JSON, необязательно)</label><textarea class="textarea" name="test" rows="5" placeholder='{"passScore":70,"attempts":3,"questions":[{"id":"q1","type":"single","q":"Вопрос?","options":["A","B"],"answer":0}]}'></textarea></div>
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Добавить урок</button></div>
    </form>`, { wide: true });
  el.querySelector('#lesson-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    let test;
    if (String(fd.get('test') || '').trim()) {
      try {
        test = JSON.parse(String(fd.get('test')));
      } catch {
        return toast('JSON теста содержит ошибку', 'error');
      }
    }
    try {
      await post(`/api/teacher/modules/${moduleId}/lessons`, {
        title: fd.get('title'),
        kind: fd.get('kind'),
        duration: Number(fd.get('duration')),
        summary: fd.get('summary'),
        contentText: fd.get('contentText'),
        test
      });
      close();
      toast('Урок добавлен', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function openLessonEditor(courseId, lesson, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">${esc(lesson.title)}</div><div class="modal-sub">Редактирование урока</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <form id="edit-lesson">
      <div class="form-grid">
        <div class="field span-2"><label>Название</label><input class="input" name="title" value="${esc(lesson.title)}" required></div>
        <div class="field"><label>Длительность, мин</label><input class="input" type="number" name="duration" value="${lesson.duration}"></div>
        <div class="field"><label>Краткое описание</label><input class="input" name="summary" value="${esc(lesson.summary || '')}"></div>
        <div class="field span-2"><label>Текст урока</label><textarea class="textarea" name="contentText" rows="8">${esc(lesson.contentText || '')}</textarea></div>
      </div>
      <div class="modal-foot"><button class="btn btn-danger" type="button" id="delete-lesson">${icon('trash', 14)} Удалить</button><button class="btn btn-primary" type="submit">Сохранить</button></div>
    </form>`);
  el.querySelector('#edit-lesson').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await patch(`/api/teacher/lessons/${lesson.id}`, {
        title: fd.get('title'),
        duration: Number(fd.get('duration')),
        summary: fd.get('summary'),
        contentText: fd.get('contentText')
      });
      close();
      toast('Урок обновлён', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  el.querySelector('#delete-lesson').addEventListener('click', async () => {
    try {
      await del(`/api/teacher/lessons/${lesson.id}`);
      close();
      toast('Урок удалён', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function renderGradebook(root, ctx) {
  const courseId = Number(ctx.params[0]);
  const data = await get(`/api/teacher/gradebook/${courseId}`);
  ctx?.setTitle(`Журнал · ${data.course.title}`, 'Оценки');
  root.innerHTML = `
    <div class="page-head">
      <div>
        <a class="row small muted" href="#/teacher?tab=courses" style="margin-bottom:8px">${icon('arrow-left', 14)} Мои курсы</a>
        <div class="h1">Журнал оценок</div>
        <div class="sub">${esc(data.course.title)} · ${data.students.length} студентов · ${data.lessons.length} уроков</div>
      </div>
      <div class="row">
        <a class="btn btn-ghost" href="/api/teacher/gradebook/${courseId}/export">${icon('download', 15)} Экспорт CSV</a>
        <a class="btn btn-primary" href="#/teacher/course/${courseId}">${icon('settings', 15)} Конструктор</a>
      </div>
    </div>
    <div class="card card-pad">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Студент</th>${data.lessons.map((l, i) => `<th title="${esc(l.title)}">${i + 1}. ${esc(l.title.length > 18 ? l.title.slice(0, 18) + '…' : l.title)}</th>`).join('')}<th>Прогресс</th><th>Итог</th></tr></thead>
          <tbody>
            ${data.students.map((s) => `<tr>
              <td><div style="font-weight:700">${esc(s.name)}</div><div class="tiny muted">${esc(s.email)}</div></td>
              ${data.lessons.map((l) => `<td class="mono">${s.marks[l.id] ?? '—'}</td>`).join('')}
              <td><div class="row" style="gap:6px"><div class="progress" style="width:64px"><i style="width:${s.progress}%"></i></div><span class="tiny muted">${s.progress}%</span></div></td>
              <td><b>${s.final ?? '—'}</b></td>
            </tr>`).join('') || `<tr><td colspan="${data.lessons.length + 3}">${emptyState('users', 'Нет студентов', '')}</td></tr>`}
          </tbody>
        </table>
      </div>
      <div class="tiny muted" style="margin-top:12px">Оценки выставляются по 5-балльной шкале. Итоговая оценка — среднее по проверенным работам.</div>
    </div>`;
}
