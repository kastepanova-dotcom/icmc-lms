import { get, post, refreshMe, state } from './api.js';
import { avatarHtml, esc, icon, fmtMoney, openModal, qs, roleName, toast } from './ui.js';
import * as authPage from './pages/auth.js';
import * as dashboardPage from './pages/dashboard.js';
import * as catalogPage from './pages/catalog.js';
import * as coursePage from './pages/course.js';
import * as learnPage from './pages/learn.js';
import * as learningPage from './pages/learning.js';
import * as calendarPage from './pages/calendar.js';
import * as walletPage from './pages/wallet.js';
import * as achievementsPage from './pages/achievements.js';
import * as leaderboardPage from './pages/leaderboard.js';
import * as documentsPage from './pages/documents.js';
import * as chatsPage from './pages/chats.js';
import * as networkingPage from './pages/networking.js';
import * as profilePage from './pages/profile.js';
import * as teacherPage from './pages/teacher.js';
import * as expertPage from './pages/expert.js';
import * as lessonEditorPage from './pages/lesson-editor.js';
import * as adminPage from './pages/admin.js';
import * as programsPage from './pages/programs.js';
import * as onboardingPage from './pages/onboarding.js';
import * as adminOnboardingPage from './pages/onboarding-admin.js';
import * as adminDocumentsPage from './pages/admin-documents.js';
import * as managerPage from './pages/manager.js';
import * as adminCrmPage from './pages/admin-crm.js';
import * as certificatePage from './pages/certificate.js';
import * as verifyPage from './pages/verify.js';

const app = document.getElementById('app');

const STUDENT_NAV = [
  { group: 'Обучение', items: [
    { href: '#/dashboard', icon: 'grid', label: 'Обзор' },
    { href: '#/catalog', icon: 'compass', label: 'Каталог программ' },
    { href: '#/onboarding', icon: 'clipboard', label: 'Анкета поступления' },
    { href: '#/learning', icon: 'book', label: 'Мои курсы' },
    { href: '#/calendar', icon: 'calendar', label: 'Календарь' }
  ] },
  { group: 'Прогресс', items: [
    { href: '#/achievements', icon: 'trophy', label: 'Достижения' },
    { href: '#/leaderboard', icon: 'medal', label: 'Рейтинг' },
    { href: '#/documents', icon: 'certificate', label: 'Документы' }
  ] },
  { group: 'Финансы', items: [{ href: '#/wallet', icon: 'sparkles', label: 'Бонусы' }] },
  { group: 'Нетворкинг', items: [{ href: '#/networking', icon: 'users', label: 'Бизнес-карточки' }] },
  { group: 'Связь', items: [{ href: '#/chats', icon: 'chat', label: 'Чаты', badge: 'chats' }] },
  { group: 'Аккаунт', items: [{ href: '#/profile', icon: 'user', label: 'Профиль' }] }
];

const TEACHER_NAV = [
  { group: 'Преподавание', items: [
    { href: '#/teacher', icon: 'grid', label: 'Обзор' },
    { href: '#/teacher?tab=courses', icon: 'book-open', label: 'Мои курсы' },
    { href: '#/teacher?tab=review', icon: 'check-circle', label: 'Проверка работ', badge: 'pending' }
  ] },
  { group: 'Расписание', items: [{ href: '#/calendar', icon: 'calendar', label: 'Календарь' }] },
  { group: 'Нетворкинг', items: [{ href: '#/networking', icon: 'users', label: 'Бизнес-карточки' }] },
  { group: 'Связь', items: [{ href: '#/chats', icon: 'chat', label: 'Чаты', badge: 'chats' }] },
  { group: 'Аккаунт', items: [{ href: '#/profile', icon: 'user', label: 'Профиль' }] }
];

const EXPERT_NAV = [
  { group: 'Экспертиза', items: [
    { href: '#/expert', icon: 'grid', label: 'Обзор' },
    { href: '#/expert?tab=review', icon: 'check-circle', label: 'Проверка работ', badge: 'pending' }
  ] },
  { group: 'Расписание', items: [{ href: '#/calendar', icon: 'calendar', label: 'Календарь' }] },
  { group: 'Нетворкинг', items: [{ href: '#/networking', icon: 'users', label: 'Бизнес-карточки' }] },
  { group: 'Связь', items: [{ href: '#/chats', icon: 'chat', label: 'Чаты', badge: 'chats' }] },
  { group: 'Аккаунт', items: [{ href: '#/profile', icon: 'user', label: 'Профиль' }] }
];

const MANAGER_NAV = [
  { group: 'CRM', items: [
    { href: '#/manager', icon: 'users', label: 'Клиенты' },
    { href: '#/manager?tab=documents', icon: 'document', label: 'Договоры и спецификации' },
    { href: '#/manager?tab=invoices', icon: 'receipt', label: 'Счета' },
    { href: '#/manager?tab=signature', icon: 'edit', label: 'Подпись и печать' }
  ] },
  { group: 'Связь', items: [{ href: '#/chats', icon: 'chat', label: 'Чаты', badge: 'chats' }] },
  { group: 'Аккаунт', items: [{ href: '#/profile', icon: 'user', label: 'Профиль' }] }
];

const ADMIN_NAV = [
  { group: 'Управление', items: [
    { href: '#/admin', icon: 'grid', label: 'Обзор' },
    { href: '#/admin/courses', icon: 'book-open', label: 'Курсы и уроки' },
    { href: '#/admin/programs', icon: 'layers', label: 'Программы' },
    { href: '#/admin/onboarding', icon: 'clipboard', label: 'Анкеты' },
    { href: '#/admin/documents', icon: 'document', label: 'Документы' },
    { href: '#/admin/crm', icon: 'users', label: 'CRM' },
    { href: '#/admin/users', icon: 'users', label: 'Пользователи' },
    { href: '#/admin/finance', icon: 'chart', label: 'Финансы' },
    { href: '#/admin/cohorts', icon: 'layers', label: 'Когорты' },
    { href: '#/admin/audit', icon: 'shield', label: 'Аудит' }
  ] },
  { group: 'Модерация', items: [{ href: '#/teacher?tab=review', icon: 'check-circle', label: 'Проверка работ', badge: 'pending' }] },
  { group: 'Нетворкинг', items: [{ href: '#/networking', icon: 'users', label: 'Бизнес-карточки' }] },
  { group: 'Связь', items: [{ href: '#/chats', icon: 'chat', label: 'Чаты', badge: 'chats' }] },
  { group: 'Аккаунт', items: [{ href: '#/profile', icon: 'user', label: 'Профиль' }] }
];

const TITLES = {
  '/dashboard': 'Обзор',
  '/catalog': 'Каталог программ',
  '/learning': 'Мои курсы',
  '/calendar': 'Календарь',
  '/achievements': 'Достижения',
  '/leaderboard': 'Рейтинг студентов',
  '/documents': 'Мои документы',
  '/wallet': 'Бонусы',
  '/chats': 'Чаты',
  '/networking': 'Бизнес-карточки',
  '/profile': 'Профиль',
  '/teacher': 'Кабинет преподавателя',
  '/expert': 'Кабинет эксперта',
  '/admin': 'Администрирование',
  '/admin/programs': 'Программы',
  '/admin/program': 'Конструктор программы',
  '/onboarding': 'Анкета поступления',
  '/admin/onboarding': 'Анкеты слушателей',
  '/admin/documents': 'Документы',
  '/admin/crm': 'CRM',
  '/manager': 'CRM менеджера'
};

const homeFor = (role) => ({ student: '#/dashboard', teacher: '#/teacher', expert: '#/expert', manager: '#/manager', admin: '#/admin', superadmin: '#/admin' }[role] || '#/dashboard');

function navFor(user) {
  if (!user) return [];
  if (user.role === 'student') return STUDENT_NAV;
  if (user.role === 'teacher') return TEACHER_NAV;
  if (user.role === 'expert') return EXPERT_NAV;
  if (user.role === 'manager') return MANAGER_NAV;
  return ADMIN_NAV;
}

function renderShell() {
  const user = state.user;
  app.innerHTML = `
  <div class="app">
    <aside class="sidebar" id="sidebar">
      <a class="brand" href="#/dashboard">
        <img class="brand-logo" src="/img/icmc-logo-white.png" alt="ICMC — онлайн-школа бизнеса">
      </a>
      <nav class="nav" id="main-nav"></nav>
      <div class="sidebar-user" id="sidebar-user"></div>
    </aside>
    <div class="sidebar-backdrop" data-close-menu></div>
    <div class="main">
      <header class="topbar">
        <button class="icon-btn mobile-menu" data-menu aria-label="Меню">${icon('menu', 19)}</button>
        <div class="topbar-title"><span id="page-title">Обзор</span><span class="crumb" id="page-crumb"></span></div>
        <div class="topbar-actions">
          ${user.role === 'student' ? `<span class="chip-streak" title="Серия дней обучения">${icon('flame', 15)} <span id="streak-value">${user.streak}</span></span>
          <a class="chip-credits" href="#/wallet" title="Баланс бонусов">
            <span class="coin">₡</span><span id="credits-value">${new Intl.NumberFormat('ru-RU').format(user.credits)}</span>
          </a>` : `<span class="chip">${roleName(user.role)}</span>`}
          <button class="icon-btn ${state.counts.unread ? 'dot' : ''}" id="notif-btn" aria-label="Уведомления">${icon('bell', 19)}</button>
          <a href="#/profile" aria-label="Профиль" id="top-avatar">${avatarHtml(user.name, user.avatarHue, 'sm')}</a>
        </div>
      </header>
      <main id="view" class="page"></main>
    </div>
  </div>`;
  renderNav();
  renderSidebarUser();
  bindShell();
}

function renderNav() {
  const nav = qs('#main-nav');
  if (!nav) return;
  const user = state.user;
  const current = location.hash.replace(/^#/, '') || '/dashboard';
  const [path, query] = current.split('?');
  const params = new URLSearchParams(query || '');
  const pendingCount = ['teacher', 'expert', 'admin', 'superadmin'].includes(user.role) ? state.counts.pending || 0 : 0;
  const badgeValue = (badge) => {
    if (badge === 'chats') return state.counts.chats || 0;
    if (badge === 'pending') return pendingCount;
    return 0;
  };
  nav.innerHTML = navFor(user)
    .map(
      (group) => `<div class="nav-group">${esc(group.group)}</div>${group.items
        .map((item) => {
          const [itemPath, itemQuery] = item.href.replace(/^#/, '').split('?');
          const itemParams = new URLSearchParams(itemQuery || '');
          let active = path === itemPath || (path.startsWith(itemPath + '/') && !itemParams.has('tab'));
          if (active && itemParams.has('tab')) active = path === itemPath && params.get('tab') === itemParams.get('tab');
          if (itemPath === '/teacher') {
            if (itemParams.has('tab')) active = path === '/teacher' ? params.get('tab') === itemParams.get('tab') : itemParams.get('tab') === 'courses' && path.startsWith('/teacher/');
            else active = path === '/teacher' && !params.get('tab');
          }
          if (itemPath === '/manager' && !itemParams.has('tab')) active = path === '/manager' && !params.get('tab');
          if (itemPath === '/admin' && !itemParams.has('tab')) active = path === '/admin' && !params.get('tab');
          if (itemPath === '/admin/programs' && path.startsWith('/admin/program/')) active = true;
          const count = badgeValue(item.badge);
          return `<a class="nav-item ${active ? 'active' : ''}" href="${item.href}">
            ${icon(item.icon, 19)}<span>${esc(item.label)}</span>
            ${count ? `<span class="nav-badge">${count}</span>` : ''}
          </a>`;
        })
        .join('')}`
    )
    .join('');
}

function renderSidebarUser() {
  const el = qs('#sidebar-user');
  if (!el || !state.user) return;
  const u = state.user;
  el.innerHTML = `
    ${avatarHtml(u.name, u.avatarHue, 'md')}
    <div class="grow" style="min-width:0">
      <div class="name truncate">${esc(u.name)}</div>
      <div class="role truncate">${u.role === 'student' ? `${esc(u.level?.name || 'Курсант')} · ${u.xp} XP` : esc(roleName(u.role))}</div>
    </div>
    <button class="icon-btn" id="logout-btn" title="Выйти" aria-label="Выйти">${icon('logout', 17)}</button>`;
  qs('#logout-btn').addEventListener('click', logout);
}

function updateShellMeta() {
  const user = state.user;
  if (!user) return;
  const credits = qs('#credits-value');
  if (credits) credits.textContent = new Intl.NumberFormat('ru-RU').format(user.credits);
  const streak = qs('#streak-value');
  if (streak) streak.textContent = user.streak;
  const avatar = qs('#top-avatar');
  if (avatar) avatar.innerHTML = avatarHtml(user.name, user.avatarHue, 'sm');
  const bell = qs('#notif-btn');
  if (bell) bell.classList.toggle('dot', !!state.counts.unread);
  renderSidebarUser();
  renderNav();
}

function bindShell() {
  qs('[data-menu]')?.addEventListener('click', () => document.body.classList.add('menu-open'));
  qs('[data-close-menu]')?.addEventListener('click', () => document.body.classList.remove('menu-open'));
  qs('#notif-btn')?.addEventListener('click', openNotifications);
  document.body.classList.remove('menu-open');
}

async function openNotifications() {
  let data = { items: [], unread: 0 };
  try {
    data = await get('/api/notifications');
  } catch (e) {
    toast(e.message, 'error');
    return;
  }
  const items = data.items.length
    ? data.items
        .map(
          (n) => `<button class="demo-account" style="width:100%;text-align:left;align-items:flex-start;${n.read ? 'opacity:.62' : ''}" data-notif-link="${n.link ? esc(n.link) : ''}" data-notif-id="${n.id}">
            <span style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:rgba(139,92,246,.14);color:#c4b5fd;flex:0 0 auto">${icon(n.kind === 'grade' ? 'check-circle' : n.kind === 'chat' ? 'chat' : n.kind === 'webinar' ? 'video' : n.kind === 'achievement' ? 'trophy' : 'bell', 15)}</span>
            <span style="min-width:0"><span style="display:block;font-weight:600;line-height:1.4">${esc(n.text)}</span><span class="tiny muted">${new Date(n.createdAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></span>
          </button>`
        )
        .join('')
    : '<div class="empty">Новых уведомлений нет</div>';
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Уведомления</div><div class="modal-sub">${data.unread ? `Непрочитанных: ${data.unread}` : 'Все прочитано'}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="demo-list" style="gap:6px">${items}</div>
    <div class="modal-foot">
      <button class="btn btn-ghost" id="read-all">Прочитать все</button>
      <button class="btn btn-primary" data-close>Закрыть</button>
    </div>`);
  el.querySelectorAll('[data-notif-link]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await post('/api/notifications/read', { id: Number(btn.dataset.notifId) });
        await refreshMe();
      } catch {}
      close();
      if (btn.dataset.notifLink) location.hash = btn.dataset.notifLink;
      else renderNav();
    });
  });
  el.querySelector('#read-all')?.addEventListener('click', async () => {
    await post('/api/notifications/read', {});
    await refreshMe();
    close();
    toast('Все уведомления прочитаны', 'success');
  });
}

async function logout() {
  try {
    await post('/api/auth/logout', {});
  } catch {}
  state.user = null;
  state.counts = {};
  showAuth();
}

function showAuth() {
  closeMobile();
  document.title = 'ICMC COSMODROM LMS — вход';
  authPage.render(app, {
    onSuccess: async () => {
      renderShell();
      if (!location.hash || location.hash === '#/login') location.hash = '#/dashboard';
      await route();
    }
  });
}

function closeMobile() {
  document.body.classList.remove('menu-open');
}

function parseRoute() {
  let hash = location.hash.replace(/^#/, '');
  if (!hash) hash = '/dashboard';
  const [path, queryString] = hash.split('?');
  return { path, query: new URLSearchParams(queryString || '') };
}

const ROUTES = [
  { re: /^\/dashboard$/, page: dashboardPage, title: 'Обзор', roles: ['student'] },
  { re: /^\/catalog$/, page: catalogPage, title: 'Каталог программ', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'] },
  { re: /^\/onboarding$/, page: onboardingPage, title: 'Анкета поступления', roles: ['student'] },
  { re: /^\/admin\/onboarding$/, page: adminOnboardingPage, title: 'Анкеты слушателей', roles: ['admin', 'superadmin'] },
  { re: /^\/admin\/documents$/, page: adminDocumentsPage, title: 'Документы', roles: ['admin', 'superadmin'] },
  { re: /^\/admin\/crm$/, page: adminCrmPage, title: 'CRM', roles: ['admin', 'superadmin'] },
  { re: /^\/course\/([a-z0-9-]+)$/, page: coursePage, title: 'Курс', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'] },
  { re: /^\/program\/([a-z0-9-]+)$/, page: catalogPage, title: 'Программа', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'], param: 'program' },
  { re: /^\/learn\/([a-z0-9-]+)$/, page: learnPage, title: 'Обучение', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'] },
  { re: /^\/lesson\/(\d+)$/, page: learnPage, title: 'Урок', action: 'lesson', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'] },
  { re: /^\/learning$/, page: learningPage, title: 'Мои курсы', roles: ['student'] },
  { re: /^\/calendar$/, page: calendarPage, title: 'Календарь', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'] },
  { re: /^\/wallet$/, page: walletPage, title: 'Бонусы', roles: ['student'] },
  { re: /^\/achievements$/, page: achievementsPage, title: 'Достижения', roles: ['student'] },
  { re: /^\/leaderboard$/, page: leaderboardPage, title: 'Рейтинг студентов', roles: ['student'] },
  { re: /^\/documents$/, page: documentsPage, title: 'Мои документы', roles: ['student'] },
  { re: /^\/chats(?:\/(\d+))?$/, page: chatsPage, title: 'Чаты', roles: ['student', 'teacher', 'expert', 'manager', 'admin', 'superadmin'] },
  { re: /^\/manager$/, page: managerPage, title: 'CRM менеджера', roles: ['manager'] },
  { re: /^\/networking$/, page: networkingPage, title: 'Бизнес-карточки', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'] },
  { re: /^\/profile$/, page: profilePage, title: 'Профиль', roles: ['student', 'teacher', 'expert', 'manager', 'admin', 'superadmin'] },
  { re: /^\/teacher$/, page: teacherPage, title: 'Кабинет преподавателя', roles: ['teacher', 'admin', 'superadmin'] },
  { re: /^\/expert$/, page: expertPage, title: 'Кабинет эксперта', roles: ['expert'] },
  { re: /^\/teacher\/course\/(\d+)$/, page: teacherPage, action: 'builder', title: 'Конструктор курса', roles: ['teacher', 'admin', 'superadmin'] },
  { re: /^\/teacher\/lesson\/new$/, page: lessonEditorPage, action: 'lesson-new', title: 'Новый урок', roles: ['teacher', 'admin', 'superadmin'] },
  { re: /^\/teacher\/lesson\/(\d+)\/preview$/, page: learnPage, action: 'preview', title: 'Предпросмотр урока', roles: ['teacher', 'admin', 'superadmin'] },
  { re: /^\/teacher\/lesson\/(\d+)$/, page: lessonEditorPage, action: 'lesson-edit', title: 'Конструктор урока', roles: ['teacher', 'admin', 'superadmin'] },
  { re: /^\/teacher\/gradebook\/(\d+)$/, page: teacherPage, action: 'gradebook', title: 'Журнал оценок', roles: ['teacher', 'admin', 'superadmin'] },
  { re: /^\/admin$/, page: adminPage, title: 'Администрирование', roles: ['admin', 'superadmin'] },
  { re: /^\/admin\/(courses|users|finance|cohorts|audit)$/, page: adminPage, title: 'Администрирование', roles: ['admin', 'superadmin'] },
  { re: /^\/admin\/programs$/, page: programsPage, title: 'Программы', roles: ['admin', 'superadmin'] },
  { re: /^\/admin\/program\/(\d+)$/, page: programsPage, action: 'program-builder', title: 'Конструктор программы', roles: ['admin', 'superadmin'] },
  { re: /^\/certificate\/(\d+)$/, page: certificatePage, title: 'Документ', roles: ['student', 'teacher', 'expert', 'admin', 'superadmin'] },
  { re: /^\/verify\/([A-Za-z0-9-]+)$/, page: verifyPage, title: 'Верификация', public: true }
];

async function route() {
  closeMobile();
  const { path, query } = parseRoute();

  if (path.startsWith('/verify/')) {
    const number = path.split('/')[2];
    app.innerHTML = '';
    await verifyPage.render(app, { number });
    return;
  }

  if (!state.user) {
    showAuth();
    return;
  }

  if (path === '/login' || path === '/') {
    location.hash = homeFor(state.user.role);
    return;
  }

  const match = ROUTES.find((r) => r.re.test(path));
  if (!match) {
    location.hash = homeFor(state.user.role);
    return;
  }

  if (match.roles && !match.roles.includes(state.user.role)) {
    location.hash = homeFor(state.user.role);
    return;
  }

  const params = path.match(match.re).slice(1);
  const view = qs('#view');
  const titleEl = qs('#page-title');
  const crumbEl = qs('#page-crumb');
  if (titleEl) titleEl.textContent = match.title;
  if (crumbEl) crumbEl.textContent = '';
  document.title = `${match.title} · ICMC COSMODROM LMS`;
  view.innerHTML = '<div class="loading"><div class="spinner"></div><div class="small">Загружаем…</div></div>';
  view.scrollTop = 0;

  const ctx = {
    params,
    query,
    action: match.action,
    setTitle(title, crumb = '') {
      if (titleEl) titleEl.textContent = title;
      if (crumbEl) crumbEl.textContent = crumb;
      document.title = `${title}${crumb ? ' · ' + crumb : ''} · ICMC`;
    },
    refreshShell: updateShellMeta,
    navigate(to) {
      location.hash = to;
    }
  };

  try {
    await match.page.render(view, ctx);
  } catch (err) {
    if (err.status === 401) return;
    console.error(err);
    view.innerHTML = `<div class="card card-pad" style="max-width:560px;margin:60px auto;text-align:center">
      <div style="color:var(--red);margin-bottom:12px">${icon('alert', 34)}</div>
      <div class="h2">Не удалось загрузить раздел</div>
      <p class="muted small" style="margin:10px 0 20px">${esc(err.message)}</p>
      <button class="btn btn-primary" data-reload>Обновить страницу</button>
    </div>`;
    view.querySelector('[data-reload]')?.addEventListener('click', () => location.reload());
  }
  renderNav();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function boot() {
  if (location.pathname.startsWith('/verify/')) {
    const number = decodeURIComponent(location.pathname.split('/')[2] || '');
    history.replaceState(null, '', `/#/verify/${number}`);
    await verifyPage.render(app, { number });
    window.addEventListener('hashchange', route);
    return;
  }
  try {
    state.publicStats = await get('/api/public');
  } catch {}
  try {
    const me = await get('/api/me');
    state.user = me.user;
    state.counts = me.counts;
    if (!location.hash || location.hash === '#/login') {
      location.hash = homeFor(state.user.role);
    }
  } catch {
    state.user = null;
  }

  if (!state.user) {
    showAuth();
  } else {
    renderShell();
    await route();
  }

  window.addEventListener('hashchange', route);
  window.addEventListener('lms:me', (e) => {
    state.user = e.detail.user;
    state.counts = e.detail.counts;
    updateShellMeta();
  });
  window.addEventListener('lms:unauthorized', () => {
    if (!state.user) return;
    state.user = null;
    showAuth();
  });
}

boot();
