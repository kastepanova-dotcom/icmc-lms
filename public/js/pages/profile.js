import { get, patch, post, refreshMe, state } from '../api.js';
import { avatarHtml, esc, fmtDate, icon, openModal, qs, roleName, toast } from '../ui.js';

export async function render(root, ctx) {
  const me = await get('/api/me');
  const twofa = await get('/api/2fa');
  const u = me.user;
  ctx?.setTitle('Профиль', '');

  root.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Личный кабинет</div><div class="h1" style="margin-top:8px">Профиль</div><div class="sub">Данные профиля, безопасность и настройки уведомлений.</div></div>
      <span class="chip ${u.role === 'student' ? 'violet' : 'gold'}">${esc(roleName(u.role))}</span>
    </div>

    <div class="dash-grid" style="grid-template-columns:1.25fr 1fr">
      <div class="dash-col">
        <div class="card card-pad">
          <div class="row" style="gap:18px;align-items:flex-start;flex-wrap:wrap">
            ${avatarHtml(u.name, u.avatarHue, 'xl')}
            <div class="grow">
              <div class="h1" style="font-size:26px">${esc(u.name)}</div>
              <div class="small muted" style="margin-top:5px">${esc(u.position || 'Слушатель')}${u.company ? ' · ' + esc(u.company) : ''}</div>
              <div class="row wrap" style="margin-top:10px;gap:8px">
                <span class="chip" style="border-color:${u.level.color}55;color:${u.level.color}">${esc(u.level.name)} · ${u.xp} XP</span>
                <span class="chip">${icon('flame', 12)} серия ${u.streak}</span>
                <span class="chip green">${icon('check-circle', 12)} email подтверждён</span>
              </div>
            </div>
          </div>
          <div class="divider"></div>
          <form id="profile-form">
            <div class="form-grid">
              <div class="field"><label>Имя и фамилия</label><input class="input" name="name" value="${esc(u.name)}" required></div>
              <div class="field"><label>Телефон</label><input class="input" name="phone" value="${esc(u.phone || '')}" placeholder="+7 900 000-00-00"></div>
              <div class="field"><label>Компания</label><input class="input" name="company" value="${esc(u.company || '')}" placeholder="Название компании"></div>
              <div class="field"><label>Должность</label><input class="input" name="position" value="${esc(u.position || '')}" placeholder="Например, CEO"></div>
              <div class="field"><label>Город</label><input class="input" name="city" value="${esc(u.city || '')}" placeholder="Москва"></div>
              <div class="field"><label>Email</label><input class="input" value="${esc(u.email)}" disabled></div>
              <div class="field span-2"><label>О себе</label><textarea class="textarea" name="bio" rows="3" placeholder="Опыт, интересы, задачи обучения">${esc(u.bio || '')}</textarea></div>
            </div>
            <div class="between" style="margin-top:16px;flex-wrap:wrap;gap:12px">
              <label class="row small muted" style="cursor:pointer"><input type="checkbox" name="hideLeaderboard" ${u.hideLeaderboard ? 'checked' : ''} style="accent-color:var(--violet)"> Скрывать меня в публичном рейтинге</label>
              <button class="btn btn-primary" type="submit">Сохранить изменения</button>
            </div>
          </form>
        </div>

        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:14px">${icon('bell', 18)} Уведомления</div>
          <div class="stack" style="gap:12px">
            ${[
              ['Уведомления о проверке работ', true],
              ['Напоминания о вебинарах и дедлайнах', true],
              ['Дайджест новостей школы', false],
              ['Сообщения в чатах (email)', false]
            ].map(([label, checked]) => `<label class="between small" style="cursor:pointer"><span class="muted">${label}</span><input type="checkbox" ${checked ? 'checked' : ''} style="accent-color:var(--violet)"></label>`).join('')}
          </div>
          <div class="tiny muted" style="margin-top:12px">Настройки сохраняются локально в демо-режиме. В production — в профиле пользователя.</div>
        </div>
      </div>

      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:14px">${icon('chart', 18)} Учебная статистика</div>
          <div class="between" style="padding:8px 0"><span class="small muted">Сертификаты и дипломы</span><b>${me.counts.certificates}</b></div>
          <div class="between" style="padding:8px 0"><span class="small muted">Документы на подпись</span><b>${me.counts.documents}</b></div>
          <div class="between" style="padding:8px 0"><span class="small muted">Непрочитанные уведомления</span><b>${me.counts.unread}</b></div>
          <div class="between" style="padding:8px 0"><span class="small muted">Дата регистрации</span><b>${fmtDate(u.createdAt, { year: true })}</b></div>
          <div class="progress" style="margin-top:14px"><i style="width:${u.level.progress}%"></i></div>
          <div class="tiny muted" style="margin-top:6px">${u.level.next ? `До звания «${u.level.next}» — ${u.level.nextAt - u.xp} XP` : 'Максимальное звание'}</div>
        </div>

        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px">${icon('shield', 18)} Безопасность</div>
          <div class="between small" style="padding:7px 0"><span class="muted">Пароль</span><span>изменён давно</span></div>
          <div class="between small" style="padding:7px 0"><span class="muted">Двухфакторная аутентификация</span><span class="chip ${twofa.enabled ? 'green' : 'gold'}">${twofa.enabled ? 'включена' : 'не включена'}</span></div>
          <div class="between small" style="padding:7px 0"><span class="muted">Резервные коды</span><span>${twofa.enabled ? twofa.recoveryCount + ' шт.' : '—'}</span></div>
          <div class="between small" style="padding:7px 0"><span class="muted">Журнал входов</span><span>ведётся</span></div>
          <button class="btn btn-ghost btn-sm btn-block" style="margin-top:12px" id="security-btn">${icon('lock', 14)} ${twofa.enabled ? 'Управлять 2FA' : 'Включить 2FA'}</button>
          <div class="tiny muted" style="margin-top:10px;line-height:1.6">${twofa.required ? 'Для вашей роли 2FA обязательна.' : 'Для преподавателей и администраторов 2FA рекомендуется.'} Приложение: Google Authenticator, 1Password, Authy.</div>
        </div>

        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px">${icon('logout', 18)} Сессия</div>
          <div class="small muted" style="line-height:1.6">Выйдите из аккаунта на этом устройстве. Остальные сессии сохранятся.</div>
          <button class="btn btn-danger btn-sm btn-block" style="margin-top:12px" id="logout-profile">${icon('logout', 14)} Выйти из аккаунта</button>
        </div>
      </div>
    </div>`;

  qs('#profile-form', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await patch('/api/me', {
        name: String(fd.get('name')),
        phone: String(fd.get('phone') || ''),
        company: String(fd.get('company') || ''),
        position: String(fd.get('position') || ''),
        city: String(fd.get('city') || ''),
        bio: String(fd.get('bio') || ''),
        hideLeaderboard: !!fd.get('hideLeaderboard')
      });
      await refreshMe();
      toast('Профиль сохранён', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  qs('#security-btn', root)?.addEventListener('click', () => open2faModal(twofa, root, ctx));
  qs('#logout-profile', root)?.addEventListener('click', async () => {
    await post('/api/auth/logout').catch(() => {});
    state.user = null;
    location.hash = '';
    location.reload();
  });
}

async function open2faModal(twofa, root, ctx) {
  if (!twofa.enabled) {
    let setup;
    try {
      setup = await post('/api/2fa/setup', {});
    } catch (err) {
      return toast(err.message, 'error');
    }
    const { el, close } = openModal(`<div class="modal-head">
        <div><div class="modal-title">Включение 2FA</div><div class="modal-sub">Шаг 1 из 2 · добавьте аккаунт в приложение</div></div>
        <button class="icon-btn" data-close>${icon('close', 18)}</button>
      </div>
      <div class="row" style="gap:18px;align-items:flex-start;flex-wrap:wrap">
        <div id="twofa-qr" class="twofa-qr"></div>
        <div class="grow" style="min-width:210px">
          <div class="small muted" style="line-height:1.65">Отсканируйте QR-код или введите секрет вручную. Затем введите 6-значный код из приложения.</div>
          <div class="field" style="margin-top:12px"><label>Секрет</label><input class="input" readonly value="${esc(setup.secret)}" /></div>
        </div>
      </div>
      <form id="enable-2fa" style="margin-top:16px">
        <div class="field"><label>Код из приложения</label><input class="input" id="enable-code" inputmode="numeric" maxlength="6" placeholder="000000" required /></div>
        <div id="enable-error" class="error-text" style="margin-top:8px;display:none"></div>
        <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Включить 2FA</button></div>
      </form>`);
    const qrHost = el.querySelector('#twofa-qr');
    try {
      if (typeof qrcode === 'function') {
        const qr = qrcode(0, 'M');
        qr.addData(setup.otpauth);
        qr.make();
        qrHost.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
      } else {
        qrHost.textContent = setup.secret;
      }
    } catch {
      qrHost.textContent = setup.secret;
    }
    el.querySelector('#enable-2fa').addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = el.querySelector('#enable-code').value.trim();
      try {
        const result = await post('/api/2fa/enable', { code });
        showRecoveryCodes(el, result.recoveryCodes, async () => {
          close();
          await render(root, ctx);
        });
      } catch (err) {
        const box = el.querySelector('#enable-error');
        box.textContent = err.message;
        box.style.display = 'block';
      }
    });
    return;
  }

  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Двухфакторная аутентификация</div><div class="modal-sub">Включена · резервных кодов: ${twofa.recoveryCount}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="lesson-note" style="margin-bottom:16px"><div class="t">Защита аккаунта</div><div class="x">При входе потребуется код из приложения-аутентификатора. Резервные коды можно использовать вместо кода.</div></div>
    <div class="field"><label>Код из приложения</label><input class="input" id="twofa-current" inputmode="numeric" maxlength="14" placeholder="000000" /></div>
    <div class="field" style="margin-top:10px"><label>Пароль (для отключения)</label><input class="input" id="twofa-password" type="password" autocomplete="current-password" /></div>
    <div id="twofa-manage-error" class="error-text" style="margin-top:8px;display:none"></div>
    <div class="modal-foot">
      <button class="btn btn-ghost" id="regen-recovery">Новые резервные коды</button>
      <button class="btn btn-danger" id="disable-2fa">Отключить 2FA</button>
    </div>`);
  const error = (msg) => {
    const box = el.querySelector('#twofa-manage-error');
    box.textContent = msg;
    box.style.display = 'block';
  };
  el.querySelector('#regen-recovery').addEventListener('click', async () => {
    const code = el.querySelector('#twofa-current').value.trim();
    if (!code) return error('Введите код из приложения');
    try {
      const result = await post('/api/2fa/recovery', { code });
      showRecoveryCodes(el, result.recoveryCodes, async () => {
        close();
        await render(root, ctx);
      });
    } catch (err) {
      error(err.message);
    }
  });
  el.querySelector('#disable-2fa').addEventListener('click', async () => {
    const password = el.querySelector('#twofa-password').value;
    const code = el.querySelector('#twofa-current').value.trim();
    if (!password || !code) return error('Введите пароль и код');
    try {
      await post('/api/2fa/disable', { password, code });
      close();
      toast('2FA отключена', 'success');
      await render(root, ctx);
    } catch (err) {
      error(err.message);
    }
  });
}

function showRecoveryCodes(el, codes, done) {
  el.innerHTML = `<div class="modal-head">
      <div><div class="modal-title">Резервные коды</div><div class="modal-sub">Сохраните их в надёжном месте · каждый код одноразовый</div></div>
    </div>
    <div class="lesson-note" style="margin-bottom:14px"><div class="t">Важно</div><div class="x">Коды показываются один раз. Используйте их, если потеряете доступ к приложению.</div></div>
    <div class="twofa-codes">${codes.map((code) => `<code>${esc(code)}</code>`).join('')}</div>
    <div class="modal-foot"><button class="btn btn-primary" id="twofa-done">Я сохранил коды</button></div>`;
  el.querySelector('#twofa-done').addEventListener('click', done);
}
