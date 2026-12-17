import { get, post, refreshMe, state } from '../api.js';
import { avatarHtml, esc, icon, openModal, qs, toast } from '../ui.js';

const DEMO = [
  { email: 'newbie@icmc.ru', name: 'Пётр Новиков', role: 'Студент-новичок', hue: 195 },
  { email: 'graduate@icmc.ru', name: 'Елена Выпускница', role: 'Студент-выпускник', hue: 300 },
  { email: 'ivan@icmc.ru', name: 'Иван Соколов', role: 'Студент MBA', hue: 268 },
  { email: 'anna@icmc.ru', name: 'Анна Морозова', role: 'Преподаватель', hue: 280 },
  { email: 'expert@icmc.ru', name: 'Виктор Соколов', role: 'Эксперт', hue: 110 },
  { email: 'manager@icmc.ru', name: 'Марина Менеджер', role: 'Менеджер', hue: 20 },
  { email: 'admin@icmc.ru', name: 'Администратор', role: 'Админ-панель', hue: 45 }
];

export async function render(root, { onSuccess } = {}) {
  if (!state.publicStats) {
    try {
      state.publicStats = await get('/api/public');
    } catch {
      state.publicStats = { students: 6, courses: 11, certificates: 14, teachers: 3 };
    }
  }
  const s = state.publicStats;
  let mode = 'login';

  root.innerHTML = `
  <div class="auth-wrap">
    <section class="auth-hero">
      <div class="brand">
        <img class="brand-logo" src="/img/icmc-logo-white.png" alt="ICMC — онлайн-школа бизнеса">
      </div>
      <div>
        <div class="eyebrow" style="color:#22D3EE">ICMC · Онлайн-школа бизнеса</div>
        <h1>Инвестируй в себя.<br><span class="grad">Получай дивиденды знаниями.</span></h1>
        <p class="lead">Единая платформа бизнес-школы: программы MBA, модули и вебинары, проверка заданий, электронные документы и диплом с онлайн-верификацией.</p>
        <div class="auth-stats">
          <div class="auth-stat"><div class="n">${s.students}</div><div class="l">студентов</div></div>
          <div class="auth-stat"><div class="n">${s.courses}</div><div class="l">курсов и модулей</div></div>
          <div class="auth-stat"><div class="n">${s.certificates}</div><div class="l">документов</div></div>
          <div class="auth-stat"><div class="n">${s.teachers}</div><div class="l">преподавателя</div></div>
        </div>
      </div>
      <div class="tiny" style="color:#746c92">© ${new Date().getFullYear()} Бизнес-школа ICMC · ООО «Центр бизнес-компетенций»</div>
      <div class="orbit-art" aria-hidden="true">
        <div class="orbit-ring"></div><div class="orbit-ring r2"></div><div class="orbit-ring r3"></div>
        <div class="orbit-planet"></div>
        <div class="orbit-dot" style="top:8%;left:46%"></div>
        <div class="orbit-dot d2" style="top:74%;left:18%"></div>
        <div class="orbit-dot d2" style="top:62%;left:83%"></div>
      </div>
    </section>

    <section class="auth-panel">
      <div class="auth-card">
        <div class="eyebrow">Личный кабинет</div>
        <div class="h1" style="margin-top:10px" id="auth-title">Вход в платформу</div>
        <div class="muted small" style="margin-top:8px" id="auth-sub">Продолжите обучение с того места, где остановились.</div>

        <div class="auth-tabs">
          <button data-mode="login" class="active">Войти</button>
          <button data-mode="register">Регистрация</button>
        </div>

        <form id="auth-form" novalidate>
          <div class="field hidden" data-register-only style="margin-bottom:14px">
            <label for="auth-name">Имя и фамилия</label>
            <input class="input" id="auth-name" name="name" autocomplete="name" placeholder="Как к вам обращаться" />
          </div>
          <div class="field" style="margin-bottom:14px">
            <label for="auth-email">Email</label>
            <input class="input" id="auth-email" name="email" type="email" autocomplete="email" placeholder="you@company.ru" required />
          </div>
          <div class="field">
            <label for="auth-password">Пароль</label>
            <input class="input" id="auth-password" name="password" type="password" autocomplete="current-password" placeholder="Минимум 8 символов" required />
          </div>
          <div class="between" style="margin:16px 0 4px">
            <label class="row small muted" style="cursor:pointer;gap:8px">
              <input type="checkbox" name="remember" checked style="accent-color:var(--violet)"> Запомнить меня
            </label>
            <button type="button" class="small" id="forgot" style="background:none;border:0;color:var(--cyan)">Забыли пароль?</button>
          </div>
          <div id="auth-error" class="error-text" style="margin-top:12px;display:none"></div>
          <button class="btn btn-primary btn-lg btn-block" id="auth-submit" style="margin-top:14px">Войти</button>
        </form>

        <div id="twofa-step" class="hidden">
          <div class="lesson-note" style="margin-top:4px">
            <div class="t">Двухфакторная аутентификация</div>
            <div class="x">Введите 6-значный код из приложения-аутентификатора или резервный код.</div>
          </div>
          <form id="twofa-form" style="margin-top:14px">
            <div class="field"><label for="twofa-code">Код подтверждения</label>
              <input class="input" id="twofa-code" name="code" inputmode="numeric" autocomplete="one-time-code" placeholder="000000" maxlength="14" required />
            </div>
            <div id="twofa-error" class="error-text" style="margin-top:10px;display:none"></div>
            <button class="btn btn-primary btn-lg btn-block" style="margin-top:14px" type="submit">Подтвердить вход</button>
            <button class="btn btn-ghost btn-block" style="margin-top:8px" type="button" id="twofa-back">Вернуться к входу</button>
          </form>
        </div>

        <div class="demo-accounts">
          <div class="between">
            <div class="eyebrow">Демо-доступ</div>
            <span class="tiny muted">пароль demo1234</span>
          </div>
          <div class="demo-list">
            ${DEMO.map(
              (d) => `<button class="demo-account" data-demo="${d.email}">
                ${avatarHtml(d.name, d.hue, 'sm')}
                <span><span style="display:block;font-weight:700">${esc(d.name)}</span><span class="tiny muted">${esc(d.email)}</span></span>
                <span class="role">${esc(d.role)}</span>
              </button>`
            ).join('')}
          </div>
          <div class="auth-note">Демо-стенд платформы. Платежи, SMS-подпись и видеоконференции работают в режиме имитации. Не используйте реальные персональные данные.</div>
        </div>
      </div>
    </section>
  </div>`;

  const form = qs('#auth-form', root);
  const title = qs('#auth-title', root);
  const sub = qs('#auth-sub', root);
  const errorBox = qs('#auth-error', root);
  const submit = qs('#auth-submit', root);
  const nameField = qs('[data-register-only]', root);

  const setMode = (next) => {
    mode = next;
    root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    nameField.classList.toggle('hidden', mode !== 'register');
    title.textContent = mode === 'login' ? 'Вход в платформу' : 'Создать аккаунт';
    sub.textContent = mode === 'login' ? 'Продолжите обучение с того места, где остановились.' : 'Регистрация открывает роль студента и приветственный бонус 30 000 ₡.';
    submit.textContent = mode === 'login' ? 'Войти' : 'Зарегистрироваться';
    qs('#auth-password', root).autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    errorBox.style.display = 'none';
  };

  root.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  const showError = (message) => {
    errorBox.textContent = message;
    errorBox.style.display = 'block';
  };

  const doLogin = async (email, password) => {
    submit.setAttribute('aria-busy', 'true');
    errorBox.style.display = 'none';
    try {
      const result = await post('/api/auth/login', { email, password });
      if (result?.twoFactorRequired) {
        showTwoFactor(result);
        return;
      }
      await refreshMe();
      onSuccess?.();
    } catch (err) {
      showError(err.message);
    } finally {
      submit.removeAttribute('aria-busy');
    }
  };

  let twoFactorChallenge = null;
  const showTwoFactor = (payload) => {
    twoFactorChallenge = payload.challenge;
    form.classList.add('hidden');
    root.querySelector('.auth-tabs')?.classList.add('hidden');
    root.querySelector('.demo-accounts')?.classList.add('hidden');
    qs('#twofa-step', root).classList.remove('hidden');
    title.textContent = 'Подтвердите вход';
    sub.textContent = `Введите код из приложения-аутентификатора для ${payload.user?.email || 'аккаунта'}.`;
    qs('#twofa-code', root).focus();
  };

  qs('#twofa-form', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') || '').trim();
    const error = qs('#twofa-error', root);
    error.style.display = 'none';
    if (!code) return;
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    btn.setAttribute('aria-busy', 'true');
    try {
      await post('/api/auth/2fa', { challenge: twoFactorChallenge, code });
      await refreshMe();
      onSuccess?.();
    } catch (err) {
      error.textContent = err.message;
      error.style.display = 'block';
      btn.removeAttribute('aria-busy');
    }
  });
  qs('#twofa-back', root)?.addEventListener('click', () => location.reload());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim();
    const password = String(data.get('password') || '');
    if (!email || !password) return showError('Заполните email и пароль');
    if (mode === 'login') return doLogin(email, password);
    const name = String(data.get('name') || '').trim();
    if (name.length < 2) return showError('Укажите имя и фамилию');
    if (password.length < 8) return showError('Пароль должен быть не короче 8 символов');
    submit.setAttribute('aria-busy', 'true');
    try {
      await post('/api/auth/register', { name, email, password });
      await refreshMe();
      toast('Аккаунт создан. Добро пожаловать в ICMC!', 'success');
      onSuccess?.();
    } catch (err) {
      showError(err.message);
    } finally {
      submit.removeAttribute('aria-busy');
    }
  });

  root.querySelectorAll('[data-demo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setMode('login');
      form.email.value = btn.dataset.demo;
      form.password.value = 'demo1234';
      doLogin(btn.dataset.demo, 'demo1234');
    });
  });

  qs('#forgot', root).addEventListener('click', () => {
    openModal(`<div class="modal-head">
        <div><div class="modal-title">Восстановление пароля</div><div class="modal-sub">Демо-режим платформы</div></div>
        <button class="icon-btn" data-close>${icon('close', 18)}</button>
      </div>
      <p class="small muted" style="line-height:1.7">В production-версии здесь отправляется письмо со ссылкой сброса пароля. На демо-стенде используйте пароль <b style="color:#fff">demo1234</b> для любого демо-аккаунта.</p>
      <div class="modal-foot"><button class="btn btn-primary" data-close>Понятно</button></div>`);
  });

  setMode('login');
  qs('#auth-email', root).focus();

  // Быстрый вход для демо-стенда и скриншотов: /?demo=ivan@icmc.ru
  const demoEmail = new URLSearchParams(location.search).get('demo');
  if (demoEmail && /@icmc\.ru$/.test(demoEmail)) {
    form.email.value = demoEmail;
    form.password.value = 'demo1234';
    doLogin(demoEmail, 'demo1234');
  }
}
