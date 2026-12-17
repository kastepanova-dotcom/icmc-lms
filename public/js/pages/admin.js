import { get, patch, post, state } from '../api.js';
import { avatarHtml, emptyState, esc, fmtDate, fmtMoney, fmtNum, icon, openModal, qs, qsa, roleName, statusChip, timeAgo, toast, plural } from '../ui.js';

const TABS = [
  { id: 'overview', label: 'Обзор', href: '#/admin' },
  { id: 'courses', label: 'Курсы и уроки', href: '#/admin/courses' },
  { id: 'users', label: 'Пользователи', href: '#/admin/users' },
  { id: 'finance', label: 'Финансы', href: '#/admin/finance' },
  { id: 'cohorts', label: 'Когорты', href: '#/admin/cohorts' },
  { id: 'audit', label: 'Аудит', href: '#/admin/audit' }
];

function tabBar(active) {
  return `<div class="tabs">${TABS.map((t) => `<a class="tab ${t.id === active ? 'active' : ''}" href="${t.href}">${t.label}</a>`).join('')}</div>`;
}

export async function render(root, ctx) {
  const tab = ctx?.params?.[0] || 'overview';
  if (tab === 'courses') return renderCourses(root, ctx);
  if (tab === 'users') return renderUsers(root, ctx);
  if (tab === 'finance') return renderFinance(root, ctx);
  if (tab === 'cohorts') return renderCohorts(root, ctx);
  if (tab === 'audit') return renderAudit(root, ctx);
  return renderOverview(root, ctx);
}

async function renderOverview(root, ctx) {
  const data = await get('/api/admin');
  const k = data.kpis;
  ctx?.setTitle('Администрирование', 'Обзор');
  const max = Math.max(1, ...data.monthly.flatMap((m) => [m.topup, m.purchase]));
  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Business School Platform</div>
        <div class="h1" style="margin-top:8px">Панель управления школой</div>
        <div class="sub">Студенты, финансы, курсы и качество обучения. Данные обновляются в реальном времени.</div>
      </div>
      ${tabBar('overview')}
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="k-icon">${icon('users', 17)}</div><div class="k-val">${k.students}</div><div class="k-lbl">студентов</div><div class="k-sub">${k.active7} активны за 7 дней</div></div>
      <div class="kpi"><div class="k-icon">${icon('coin', 17)}</div><div class="k-val">${fmtNum(k.topups)} <span style="font-size:12px;color:var(--muted)">₡</span></div><div class="k-lbl">пополнения бонусных счетов</div><div class="k-sub">${fmtNum(k.purchases)} ₡ оплачено курсов</div></div>
      <div class="kpi"><div class="k-icon">${icon('check-circle', 17)}</div><div class="k-val">${data.completionRate}%</div><div class="k-lbl">завершаемость курсов</div><div class="k-sub">${k.completed} из ${k.enrollments} зачислений</div></div>
      <div class="kpi"><div class="k-icon">${icon('certificate', 17)}</div><div class="k-val">${k.certificates}</div><div class="k-lbl">выдано документов</div><div class="k-sub">${k.pending} работ на проверке</div></div>
    </div>

    <div class="admin-grid">
      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('chart', 18)} Финансовый поток</div><div class="card-sub">Пополнения и оплаты за 6 месяцев</div></div>
            <div class="row tiny muted" style="gap:12px"><span class="row" style="gap:5px"><span style="width:8px;height:8px;border-radius:2px;background:var(--cyan)"></span>Пополнения</span><span class="row" style="gap:5px"><span style="width:8px;height:8px;border-radius:2px;background:var(--violet)"></span>Оплаты</span></div>
          </div>
          <div class="bar-chart">
            ${data.monthly.map((m) => `<div class="bar-group"><div class="bar topup" style="height:${Math.max(2, (m.topup / max) * 100)}%" title="${fmtMoney(m.topup)}"></div><div class="bar purchase" style="height:${Math.max(2, (m.purchase / max) * 100)}%" title="${fmtMoney(m.purchase)}"></div></div>`).join('')}
          </div>
          <div class="bar-labels">${data.monthly.map((m) => `<div>${esc(m.label)}</div>`).join('')}</div>
          <div class="divider"></div>
          <div class="between small"><span class="muted">Кэшбэк начислен</span><b>${fmtMoney(k.cashback)}</b></div>
        </div>

        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('book-open', 18)} Курсы и программы</div><div class="card-sub">${data.courses.length} курсов</div></div><div class="row" style="gap:6px"><a class="btn btn-sm btn-ghost" href="#/admin/courses">Все курсы</a><a class="btn btn-sm btn-primary" href="#/admin/courses">${icon('plus', 13)} Курс</a></div></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Курс</th><th>Статус</th><th>Студенты</th><th>Завершили</th><th>Прогресс</th><th></th></tr></thead>
            <tbody>${data.courses.map((c) => `<tr>
              <td><div style="font-weight:700">${esc(c.title)}</div><div class="tiny muted">${fmtMoney(c.price)}</div></td>
              <td>${statusChip(c.status)}</td>
              <td>${c.students}</td>
              <td>${c.completed}</td>
              <td><div class="row" style="gap:8px"><div class="progress" style="width:70px"><i style="width:${c.avgProgress}%"></i></div><span class="tiny muted">${c.avgProgress}%</span></div></td>
              <td><a class="btn btn-sm btn-ghost" href="#/teacher/course/${c.id}">${icon('settings', 12)} Конструктор</a></td>
            </tr>`).join('')}</tbody>
          </table></div>
        </div>
      </div>

      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('users', 18)} Новые пользователи</div></div><a class="small muted" href="#/admin/users">Все</a></div>
          ${data.recentUsers.map((u) => `<div class="leader-row">
            ${avatarHtml(u.name, 265, 'sm')}
            <div class="grow" style="min-width:0"><div class="name truncate">${esc(u.name)}</div><div class="tiny muted">${esc(u.email)}</div></div>
            <span class="tiny muted">${timeAgo(u.createdAt)}</span>
          </div>`).join('')}
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px">${icon('alert', 18)} Требует внимания</div>
          <div class="between small" style="padding:8px 0"><span class="muted">Работы на проверке</span><b class="gold">${k.pending}</b></div>
          <div class="between small" style="padding:8px 0"><span class="muted">Незавершённые зачисления</span><b>${k.enrollments - k.completed}</b></div>
          <div class="between small" style="padding:8px 0"><span class="muted">Средняя завершаемость</span><b>${data.completionRate}%</b></div>
          <a class="btn btn-primary btn-sm btn-block" style="margin-top:12px" href="#/teacher?tab=review">${icon('check-circle', 14)} Перейти к проверке</a>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px">${icon('shield', 18)} Качество и безопасность</div>
          <div class="tiny muted" style="line-height:1.65">Все действия администраторов и преподавателей фиксируются в журнале аудита. Документы подписываются ПЭП, дипломы верифицируются по номеру.</div>
          <a class="btn btn-ghost btn-sm btn-block" style="margin-top:10px" href="#/admin/audit">${icon('list', 14)} Журнал аудита</a>
        </div>
      </div>
    </div>`;
}

async function renderCourses(root, ctx) {
  const data = await get('/api/admin/courses');
  ctx?.setTitle('Курсы и уроки', 'Администрирование');
  let filter = 'all';
  let search = '';

  const filtered = () =>
    data.courses.filter(
      (c) =>
        (filter === 'all' || c.status === filter) &&
        (!search || c.title.toLowerCase().includes(search) || c.authorName.toLowerCase().includes(search))
    );

  const actionButton = (c) => {
    if (c.status === 'published') {
      return `<button class="btn btn-sm btn-ghost" data-course-status="archived" data-course-id="${c.id}">Снять</button>`;
    }
    if (c.status === 'draft') {
      return `<button class="btn btn-sm btn-ghost" data-course-status="published" data-course-id="${c.id}">Опубликовать</button>`;
    }
    return `<button class="btn btn-sm btn-ghost" data-course-status="draft" data-course-id="${c.id}">Вернуть в черновик</button>`;
  };

  const table = () => `<div class="table-wrap"><table class="table">
    <thead><tr><th>Курс</th><th>Автор</th><th>Программа</th><th>Статус</th><th>Уроки</th><th>Студенты</th><th>Цена</th><th></th></tr></thead>
    <tbody>${filtered().map((c) => `<tr>
      <td>
        <a href="#/teacher/course/${c.id}" style="font-weight:700">${esc(c.title)}</a>
        <div class="tiny muted">${esc(c.category || 'Без категории')} · ${c.modules} ${plural(c.modules, ['модуль', 'модуля', 'модулей'])} · ${esc(c.level || '')}</div>
      </td>
      <td><div class="small">${esc(c.authorName)}</div><div class="tiny muted">${c.authorId === state.user?.id ? 'вы' : 'преподаватель'}</div></td>
      <td>${c.programTitle ? `<span class="chip violet">${esc(c.programTitle)}</span>` : '<span class="tiny muted">Отдельный курс</span>'}</td>
      <td>${statusChip(c.status)}</td>
      <td><div class="small">${c.lessons} ${plural(c.lessons, ['урок', 'урока', 'уроков'])}</div><div class="tiny muted">${c.modules} мод.</div></td>
      <td><div class="small">${c.students}</div><div class="tiny muted">${c.completed} завершили</div></td>
      <td style="white-space:nowrap">${fmtMoney(c.price)}</td>
      <td>
        <div class="row" style="gap:5px;justify-content:flex-end">
          <button class="btn btn-sm btn-ghost" data-course-experts="${c.id}">${icon('sparkles', 12)} Эксперты${c.expertsCount ? ` · ${c.expertsCount}` : ''}</button>
          <a class="btn btn-sm btn-primary" href="#/teacher/course/${c.id}">${icon('settings', 12)} Конструктор</a>
          ${actionButton(c)}
        </div>
      </td>
    </tr>`).join('') || `<tr><td colspan="8">${emptyState('book', 'Курсы не найдены', 'Измените фильтр или создайте новый курс.')}</td></tr>`}</tbody>
  </table></div>`;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Администрирование · конструктор</div>
        <div class="h1" style="margin-top:8px">Курсы и уроки</div>
        <div class="sub">Управление структурой обучения: создание курсов, модулей и уроков, публикация и назначение авторов. Конструктор открывается в админ-режиме.</div>
      </div>
      <div class="row wrap">${tabBar('courses')}<a class="btn btn-ghost" href="#/admin/programs">${icon('layers', 15)} Программы</a><button class="btn btn-primary" id="create-course">${icon('plus', 15)} Новый курс</button></div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="k-icon">${icon('book-open', 17)}</div><div class="k-val">${data.stats.total}</div><div class="k-lbl">всего курсов</div><div class="k-sub">${data.stats.published} опубликовано</div></div>
      <div class="kpi"><div class="k-icon">${icon('layers', 17)}</div><div class="k-val">${data.stats.drafts}</div><div class="k-lbl">черновиков</div><div class="k-sub">${data.stats.archived} в архиве</div></div>
      <div class="kpi"><div class="k-icon">${icon('play', 17)}</div><div class="k-val">${data.stats.lessons}</div><div class="k-lbl">уроков в системе</div><div class="k-sub">включая тесты и проекты</div></div>
      <div class="kpi"><div class="k-icon">${icon('users', 17)}</div><div class="k-val">${data.stats.students}</div><div class="k-lbl">зачислений на курсы</div><div class="k-sub">по всем курсам</div></div>
    </div>

    <div class="card card-pad">
      <div class="between wrap" style="margin-bottom:16px;gap:12px">
        <div class="filters">
          ${[['all', 'Все'], ['published', 'Опубликованные'], ['draft', 'Черновики'], ['archived', 'Архив']].map(([value, label]) => `<button class="filter-btn ${value === 'all' ? 'active' : ''}" data-course-filter="${value}">${label}</button>`).join('')}
        </div>
        <div class="row"><input class="input" id="course-search" placeholder="Поиск по курсу или автору" style="width:280px"><span class="chip">${data.courses.length}</span></div>
      </div>
      <div id="courses-table">${table()}</div>
      <div class="divider"></div>
      <div class="row wrap" style="gap:12px">
        <div class="course-icon" style="--c:#8b5cf6">${icon('settings', 18)}</div>
        <div class="grow"><div class="small" style="font-weight:700">Админ-режим конструктора</div><div class="tiny muted">Внутри курса доступны модули, уроки, тесты, задания, назначение автора и публикация. Изменения сразу видны студентам после публикации.</div></div>
        <span class="chip violet">${icon('shield', 12)} права администратора</span>
      </div>
    </div>`;

  const refresh = () => {
    qs('#courses-table', root).innerHTML = table();
    bindTable();
  };
  const bindTable = () => {
    qsa('[data-course-status]', root).forEach((btn) =>
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.courseId);
        const status = btn.dataset.courseStatus;
        btn.setAttribute('aria-busy', 'true');
        try {
          await post(`/api/admin/courses/${id}/status`, { status });
          const labels = { published: 'Курс опубликован', archived: 'Курс снят с публикации', draft: 'Курс переведён в черновик' };
          toast(labels[status] || 'Статус обновлён', 'success');
          await renderCourses(root, ctx);
        } catch (err) {
          toast(err.message, 'error');
          btn.removeAttribute('aria-busy');
        }
      })
    );
    qsa('[data-course-experts]', root).forEach((btn) => {
      const course = data.courses.find((c) => c.id === Number(btn.dataset.courseExperts));
      if (course) btn.addEventListener('click', () => openExperts(course, root, ctx));
    });
  };

  qsa('[data-course-filter]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      filter = btn.dataset.courseFilter;
      qsa('[data-course-filter]', root).forEach((b) => b.classList.toggle('active', b.dataset.courseFilter === filter));
      refresh();
    })
  );
  qs('#course-search', root).addEventListener('input', (e) => {
    search = e.target.value.trim().toLowerCase();
    refresh();
  });
  qs('#create-course', root).addEventListener('click', () => openCourseCreate(root, ctx, data.teachers));
  bindTable();
}

async function openExperts(course, root, ctx) {
  let data = await get(`/api/admin/courses/${course.id}/experts`);
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Эксперты курса</div><div class="modal-sub">${esc(course.title)}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div><div id="experts-body"></div>`);
  const draw = () => {
    const assignedIds = new Set(data.assigned.map((e) => e.id));
    const available = data.allExperts.filter((e) => !assignedIds.has(e.id));
    el.querySelector('#experts-body').innerHTML = `
      <div class="small muted" style="line-height:1.6;margin-bottom:12px">Эксперт получает доступ к курсу и очереди проверки работ. Он не может менять структуру курса.</div>
      ${data.assigned.length
        ? data.assigned.map((e) => `<div class="expert-course-row"><div class="expert-course-icon">${icon('sparkles', 16)}</div><div class="grow"><b>${esc(e.name)}</b><div class="tiny muted">${esc(e.position || 'Эксперт')}</div></div><button class="btn btn-sm btn-ghost" data-remove-expert="${e.id}">Убрать</button></div>`).join('')
        : '<div class="small muted" style="margin-bottom:10px">Эксперты пока не назначены.</div>'}
      ${available.length ? `<div class="divider"></div><div class="row" style="gap:8px"><select class="select" id="expert-pick" style="flex:1">${available.map((e) => `<option value="${e.id}">${esc(e.name)} — ${esc(e.position || 'эксперт')}</option>`).join('')}</select><button class="btn btn-primary" id="expert-add">${icon('plus', 13)} Назначить</button></div>` : data.allExperts.length ? '<div class="divider"></div><div class="tiny muted">Все эксперты уже назначены.</div>' : '<div class="divider"></div><div class="tiny muted">В системе нет пользователей с ролью «Эксперт». Назначьте роль в разделе «Пользователи». </div>'}
      <div class="modal-foot"><button class="btn btn-ghost" data-close>Закрыть</button><button class="btn btn-primary" id="experts-done">Готово</button></div>`;
    el.querySelector('#experts-done')?.addEventListener('click', async () => { close(); await renderCourses(root, ctx); });
    el.querySelector('#expert-add')?.addEventListener('click', async () => {
      try {
        await post(`/api/admin/courses/${course.id}/experts`, { expertId: Number(el.querySelector('#expert-pick').value) });
        data = await get(`/api/admin/courses/${course.id}/experts`);
        draw();
        toast('Эксперт назначен', 'success');
      } catch (err) { toast(err.message, 'error'); }
    });
    el.querySelectorAll('[data-remove-expert]').forEach((btn) => btn.addEventListener('click', async () => {
      try {
        await post(`/api/admin/courses/${course.id}/experts`, { expertId: Number(btn.dataset.removeExpert), action: 'remove' });
        data = await get(`/api/admin/courses/${course.id}/experts`);
        draw();
        toast('Эксперт снят с курса', 'success');
      } catch (err) { toast(err.message, 'error'); }
    }));
  };
  draw();
}

function openCourseCreate(root, ctx, teachers) {  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Новый курс</div><div class="modal-sub">Создание из админ-панели · черновик</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <form id="admin-course-form">
      <div class="form-grid">
        <div class="field span-2"><label>Название курса</label><input class="input" name="title" placeholder="Например, Управление изменениями" required></div>
        <div class="field span-2"><label>Короткое описание</label><input class="input" name="subtitle" placeholder="О чём курс и для кого"></div>
        <div class="field span-2"><label>Полное описание</label><textarea class="textarea" name="description" rows="3" placeholder="Цели, результаты, структура"></textarea></div>
        <div class="field"><label>Категория</label><input class="input" name="category" value="Бизнес"></div>
        <div class="field"><label>Уровень</label><select class="select" name="level"><option>Базовый</option><option>Продвинутый</option></select></div>
        <div class="field"><label>Цена, ₡</label><input class="input" type="number" name="price" value="30000" min="0" step="1000"></div>
        <div class="field"><label>Часы</label><input class="input" type="number" name="hours" value="24" min="1"></div>
        <div class="field span-2"><label>Автор курса</label><select class="select" name="authorId">${teachers.map((t) => `<option value="${t.id}" ${t.id === state.user?.id ? 'selected' : ''}>${esc(t.name)} — ${esc(roleName(t.role))}</option>`).join('')}</select></div>
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Создать и открыть конструктор</button></div>
    </form>`, { wide: true });
  el.querySelector('#admin-course-form').addEventListener('submit', async (e) => {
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
        hours: Number(fd.get('hours')),
        authorId: Number(fd.get('authorId'))
      });
      close();
      toast('Курс создан. Добавьте модули и уроки.', 'success');
      location.hash = `#/teacher/course/${res.id}`;
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function renderUsers(root, ctx) {
  const data = await get('/api/admin/users');
  ctx?.setTitle('Пользователи', 'Администрирование');
  let filter = 'all';
  let search = '';

  const rows = () => data.items.filter((u) => (filter === 'all' || u.role === filter) && (!search || u.name.toLowerCase().includes(search) || u.email.includes(search)));

  const table = () => `<div class="table-wrap"><table class="table">
    <thead><tr><th>Пользователь</th><th>Роль</th><th>Статус</th><th>Курсы</th><th>Документы</th><th>Регистрация</th><th></th></tr></thead>
    <tbody>${rows().map((u) => `<tr>
      <td><div class="row" style="gap:10px">${avatarHtml(u.name, u.avatarHue, 'sm')}<div><div style="font-weight:700">${esc(u.name)}</div><div class="tiny muted">${esc(u.email)}</div></div></div></td>
      <td><span class="chip ${u.role === 'student' ? '' : 'violet'}">${esc(roleName(u.role))}</span></td>
      <td>${u.status === 'blocked' ? `<span class="chip red">заблокирован</span>` : `<span class="chip green">активен</span>`}</td>
      <td>${u.courses}</td>
      <td>${u.certificates}</td>
      <td><span class="tiny muted">${fmtDate(u.createdAt, { year: true })}</span></td>
      <td><button class="btn btn-sm btn-ghost" data-user="${u.id}">Изменить</button></td>
    </tr>`).join('') || `<tr><td colspan="7">${emptyState('users', 'Никого не найдено', 'Измените поиск или фильтр.')}</td></tr>`}</tbody>
  </table></div>`;

  root.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Администрирование</div><div class="h1" style="margin-top:8px">Пользователи</div><div class="sub">Роли, блокировки и доступы. Самостоятельная регистрация создаёт только роль студента.</div></div>
      ${tabBar('users')}
    </div>
    <div class="card card-pad">
      <div class="between wrap" style="margin-bottom:16px;gap:10px">
        <div class="filters" id="role-filter">
          ${[['all', 'Все'], ['student', 'Студенты'], ['teacher', 'Преподаватели'], ['expert', 'Эксперты'], ['manager', 'Менеджеры'], ['admin', 'Администраторы'], ['superadmin', 'Суперадмины']].map(([v, l]) => `<button class="filter-btn ${v === 'all' ? 'active' : ''}" data-role="${v}">${l}</button>`).join('')}
        </div>
        <div class="row"><input class="input" id="user-search" placeholder="Поиск по имени или email" style="width:260px"><span class="chip">${data.items.length}</span></div>
      </div>
      <div id="users-table">${table()}</div>
    </div>`;

  const refresh = () => {
    qs('#users-table', root).innerHTML = table();
    bindRows();
  };
  const bindRows = () => {
    qsa('[data-user]', root).forEach((btn) =>
      btn.addEventListener('click', () => {
        const u = data.items.find((x) => x.id === Number(btn.dataset.user));
        openUserModal(u, root, ctx);
      })
    );
  };
  qsa('[data-role]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      filter = btn.dataset.role;
      qsa('[data-role]', root).forEach((b) => b.classList.toggle('active', b.dataset.role === filter));
      refresh();
    })
  );
  qs('#user-search', root).addEventListener('input', (e) => {
    search = e.target.value.trim().toLowerCase();
    refresh();
  });
  bindRows();
}

function openUserModal(u, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">${esc(u.name)}</div><div class="modal-sub">${esc(u.email)} · регистрация ${fmtDate(u.createdAt)}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="form-grid">
      <div class="field"><label>Роль</label><select class="select" id="user-role">
        ${['student', 'teacher', 'expert', 'manager', 'admin', 'superadmin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${roleName(r)}</option>`).join('')}
      </select></div>
      <div class="field"><label>Статус</label><select class="select" id="user-status"><option value="active" ${u.status !== 'blocked' ? 'selected' : ''}>Активен</option><option value="blocked" ${u.status === 'blocked' ? 'selected' : ''}>Заблокирован</option></select></div>
      <div class="field span-2"><label>Причина блокировки</label><input class="input" id="block-reason" value="${esc(u.blockReason || '')}" placeholder="Указывается при блокировке"></div>
    </div>
    <div class="lesson-note" style="margin-top:14px"><div class="t">Данные пользователя</div><div class="x">Курсов: ${u.courses} · документов: ${u.certificates} · XP: ${u.xp} · звание: ${esc(u.level.name)}</div></div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="save-user">Сохранить</button></div>`);
  el.querySelector('#save-user').addEventListener('click', async () => {
    const status = el.querySelector('#user-status').value;
    try {
      await patch(`/api/admin/users/${u.id}`, {
        role: el.querySelector('#user-role').value,
        status,
        blockReason: el.querySelector('#block-reason').value
      });
      close();
      toast('Данные пользователя обновлены', 'success');
      await renderUsers(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function renderFinance(root, ctx) {
  const data = await get('/api/admin/finance');
  ctx?.setTitle('Финансы', 'Администрирование');
  root.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Администрирование</div><div class="h1" style="margin-top:8px">Финансы</div><div class="sub">Движение средств по бонусным счетам, оплаты обучения и кэшбэк.</div></div>
      ${tabBar('finance')}
    </div>
    <div class="kpi-grid">
      <div class="kpi"><div class="k-icon">${icon('download', 17)}</div><div class="k-val">${fmtNum(data.totals.topup)} <span style="font-size:12px;color:var(--muted)">₡</span></div><div class="k-lbl">пополнения</div></div>
      <div class="kpi"><div class="k-icon">${icon('book-open', 17)}</div><div class="k-val">${fmtNum(data.totals.purchase)} <span style="font-size:12px;color:var(--muted)">₡</span></div><div class="k-lbl">оплачено обучения</div></div>
      <div class="kpi"><div class="k-icon">${icon('coin', 17)}</div><div class="k-val">${fmtNum(data.totals.cashback)} <span style="font-size:12px;color:var(--muted)">₡</span></div><div class="k-lbl">кэшбэк</div></div>
      <div class="kpi"><div class="k-icon">${icon('wallet', 17)}</div><div class="k-val">${fmtNum(data.totals.outstanding)} <span style="font-size:12px;color:var(--muted)">₡</span></div><div class="k-lbl">остатки на бонусных счетах</div></div>
    </div>
    <div class="card card-pad">
      <div class="card-head"><div><div class="card-title">${icon('receipt', 18)} Последние операции</div><div class="card-sub">${data.transactions.length} записей</div></div><span class="chip">1 ₡ = 1 ₽</span></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Дата</th><th>Пользователь</th><th>Операция</th><th>Сумма</th><th>Баланс после</th></tr></thead>
        <tbody>${data.transactions.map((t) => `<tr>
          <td><span class="tiny muted">${fmtDate(t.createdAt)} ${new Date(t.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span></td>
          <td>${esc(t.user)}</td>
          <td><div style="font-weight:600">${esc(t.description)}</div><div class="tiny muted">${t.type}</div></td>
          <td><b class="${t.amount > 0 ? 'green' : 'red'}">${t.amount > 0 ? '+' : ''}${fmtNum(t.amount)} ₡</b></td>
          <td>${fmtNum(t.balanceAfter)} ₡</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
}

async function renderCohorts(root, ctx) {
  const data = await get('/api/admin/cohorts');
  const users = await get('/api/admin/users?role=student');
  ctx?.setTitle('Когорты', 'Администрирование');
  root.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Администрирование</div><div class="h1" style="margin-top:8px">Когорты и расписание</div><div class="sub">Группы студентов, кураторы и даты потоков.</div></div>
      <div class="row">${tabBar('cohorts')}<button class="btn btn-primary" id="new-cohort">${icon('plus', 15)} Новая когорта</button></div>
    </div>
    <div class="card card-pad">
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Когорта</th><th>Курс</th><th>Куратор</th><th>Период</th><th>Студентов</th><th></th></tr></thead>
        <tbody>${data.items.map((c) => `<tr>
          <td><div style="font-weight:700">${esc(c.title)}</div></td>
          <td>${esc(c.course_title)}</td>
          <td>${esc(c.curator_name || '—')}</td>
          <td><span class="tiny muted">${c.startDate ? fmtDate(c.startDate, { year: true }) : '—'} — ${c.endDate ? fmtDate(c.endDate, { year: true }) : '—'}</span></td>
          <td><span class="chip">${c.students}</span></td>
          <td><button class="btn btn-sm btn-ghost" data-add-student="${c.id}">${icon('plus', 12)} Студента</button></td>
        </tr>`).join('') || `<tr><td colspan="6">${emptyState('layers', 'Когорт пока нет', 'Создайте когорту и добавьте студентов.')}</td></tr>`}</tbody>
      </table></div>
    </div>`;

  qs('#new-cohort', root)?.addEventListener('click', () => openCohortModal(data, root, ctx));
  qsa('[data-add-student]', root).forEach((btn) =>
    btn.addEventListener('click', () => openAddStudent(Number(btn.dataset.addStudent), users.items, data, root, ctx))
  );
}

function openCohortModal(data, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">Новая когорта</div><div class="modal-sub">Группа студентов с общим расписанием</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <form id="cohort-form"><div class="form-grid">
      <div class="field span-2"><label>Название</label><input class="input" name="title" placeholder="Поток 2026-02" required></div>
      <div class="field span-2"><label>Курс</label><select class="select" name="courseId">${data.courses.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select></div>
      <div class="field"><label>Начало</label><input class="input" type="date" name="startDate"></div>
      <div class="field"><label>Окончание</label><input class="input" type="date" name="endDate"></div>
      <div class="field span-2"><label>Куратор</label><select class="select" name="curatorId"><option value="">Не назначен</option>${data.teachers.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Создать</button></div></form>`);
  el.querySelector('#cohort-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await post('/api/admin/cohorts', {
        title: fd.get('title'),
        courseId: Number(fd.get('courseId')),
        startDate: fd.get('startDate') || null,
        endDate: fd.get('endDate') || null,
        curatorId: fd.get('curatorId') ? Number(fd.get('curatorId')) : null
      });
      close();
      toast('Когорта создана', 'success');
      await renderCohorts(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function openAddStudent(cohortId, students, data, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">Добавить студента</div><div class="modal-sub">Зачисление в когорту и курс</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <div class="demo-list">${students.map((s) => `<button class="demo-account" data-student="${s.id}">${avatarHtml(s.name, s.avatarHue, 'sm')}<span><b style="display:block">${esc(s.name)}</b><span class="tiny muted">${esc(s.email)}</span></span><span class="role">${icon('plus', 14)}</span></button>`).join('')}</div>`);
  el.querySelectorAll('[data-student]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await post(`/api/admin/cohorts/${cohortId}/students`, { userId: Number(btn.dataset.student) });
        close();
        toast('Студент добавлен в когорту', 'success');
        await renderCohorts(root, ctx);
      } catch (err) {
        toast(err.message, 'error');
      }
    })
  );
}

async function renderAudit(root, ctx) {
  const data = await get('/api/admin/audit');
  ctx?.setTitle('Аудит', 'Администрирование');
  const labels = {
    'auth.login': 'Вход в систему',
    'auth.register': 'Регистрация',
    'course.purchase': 'Покупка курса',
    'program.purchase': 'Покупка программы',
    'course.complete': 'Завершение курса',
    'program.complete': 'Завершение программы',
    'lesson.complete': 'Завершение урока',
    'test.pass': 'Сдача теста',
    'submission.create': 'Отправка работы',
    'submission.review': 'Проверка работы',
    'document.sign': 'Подписание документа',
    'course.create': 'Создание курса',
    'course.update': 'Изменение курса',
    'course.publish': 'Публикация курса',
    'lesson.create': 'Создание урока',
    'lesson.delete': 'Удаление урока',
    'profile.update': 'Обновление профиля',
    'wallet.topup': 'Пополнение бонусного счёта',
    'admin.user.update': 'Изменение пользователя',
    'cohort.create': 'Создание когорты',
    'cohort.add_student': 'Добавление в когорту',
    'diploma.issue': 'Выдача диплома',
    'event.create': 'Создание события'
  };
  root.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Администрирование</div><div class="h1" style="margin-top:8px">Журнал аудита</div><div class="sub">Действия пользователей и администраторов. Хранение — 1 год.</div></div>
      ${tabBar('audit')}
    </div>
    <div class="card card-pad">
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Время</th><th>Пользователь</th><th>Действие</th><th>Объект</th><th>IP</th></tr></thead>
        <tbody>${data.items.map((a) => `<tr>
          <td><span class="tiny muted">${fmtDate(a.createdAt, { year: true })} ${new Date(a.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span></td>
          <td>${esc(a.user)}</td>
          <td><div style="font-weight:600">${esc(labels[a.action] || a.action)}</div><div class="tiny muted">${esc(a.action)}</div></td>
          <td><span class="tiny muted">${esc(a.entity || '—')}${a.entityId ? ' #' + esc(a.entityId) : ''}</span></td>
          <td><span class="tiny muted">${esc(a.ip || '—')}</span></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
}
