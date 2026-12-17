import { post, refreshMe, state } from './api.js';
import { esc, fmtMoney, icon, openModal, toast } from './ui.js';

function insufficient(balance, price) {
  return balance < price;
}

function modalShell({ title, subtitle, body, footer }) {
  return openModal(`<div class="modal-head">
      <div><div class="modal-title">${esc(title)}</div><div class="modal-sub">${esc(subtitle)}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    ${body}
    <div class="modal-foot">${footer}</div>`);
}

export function purchaseCourse(course, { onSuccess } = {}) {
  const balance = state.user?.credits || 0;
  const enough = !insufficient(balance, course.price);
  const cashback = Math.round((course.price * (course.cashbackPct ?? 20)) / 100);
  const { el, close } = modalShell({
    title: 'Оформление доступа',
    subtitle: course.title,
    body: `<div class="card" style="padding:18px;background:rgba(255,255,255,.03)">
        <div class="between"><span class="muted small">Стоимость курса</span><b style="font-size:18px">${fmtMoney(course.price)}</b></div>
        <div class="between" style="margin-top:9px"><span class="muted small">Баланс бонусов</span><b style="color:${enough ? 'var(--green)' : 'var(--red)'}">${fmtMoney(balance)}</b></div>
        <div class="divider"></div>
        <div class="between"><span class="muted small">Кэшбэк за завершение</span><b class="gold">+${fmtMoney(cashback)}</b></div>
      </div>
      <div class="small muted" style="margin-top:14px;line-height:1.65">Оплата проходит с бонусного счёта платформы (демо-режим ЮKassa). После оплаты откроется доступ к урокам, чату курса и электронным документам.</div>
      ${enough ? '' : `<div class="lesson-note" style="margin-top:14px"><div class="t">Недостаточно бонусов</div><div class="x">Пополните бонусный счёт на ${fmtMoney(course.price - balance)} или выберите другой курс.</div></div>`}
      <div id="purchase-error" class="error-text" style="margin-top:10px;display:none"></div>`,
    footer: enough
      ? `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="pay-btn">Оплатить ${fmtMoney(course.price)}</button>`
      : `<button class="btn btn-ghost" data-close>Отмена</button><a class="btn btn-gold" href="#/wallet" data-close>Пополнить бонусный счёт</a>`
  });

  el.querySelector('#pay-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.setAttribute('aria-busy', 'true');
    try {
      await post(`/api/courses/${course.id}/purchase`, {});
      await refreshMe();
      close();
      toast(`Курс «${course.title}» открыт. Заполните анкету поступления — школа определит ваш сегмент и подберёт модули.`, 'success');
      if (onSuccess) onSuccess();
      else location.hash = `#/onboarding?course=${course.id}`;
    } catch (err) {
      btn.removeAttribute('aria-busy');
      const box = el.querySelector('#purchase-error');
      box.textContent = err.message;
      box.style.display = 'block';
      if (err.code === 'INSUFFICIENT_CREDITS') setTimeout(() => { location.hash = '#/wallet'; }, 900);
    }
  });
}

export function purchaseProgram(program, { onSuccess } = {}) {
  const balance = state.user?.credits || 0;
  const enough = !insufficient(balance, program.price);
  const cashback = Math.round(program.price * 0.2);
  const { el, close } = modalShell({
    title: 'Оформление программы',
    subtitle: program.title,
    body: `<div class="card" style="padding:18px;background:rgba(255,255,255,.03)">
        <div class="between"><span class="muted small">Стоимость программы</span><b style="font-size:18px">${fmtMoney(program.price)}</b></div>
        <div class="between" style="margin-top:9px"><span class="muted small">Модулей в программе</span><b>${program.coursesCount || 9}</b></div>
        <div class="between" style="margin-top:9px"><span class="muted small">Баланс бонусов</span><b style="color:${enough ? 'var(--green)' : 'var(--red)'}">${fmtMoney(balance)}</b></div>
        <div class="divider"></div>
        <div class="between"><span class="muted small">Кэшбэк за завершение</span><b class="gold">+${fmtMoney(cashback)}</b></div>
      </div>
      <div class="small muted" style="margin-top:14px;line-height:1.65">Доступ ко всем девяти модулям, чатам потоков, электронному договору и диплому с онлайн-верификацией по завершении программы.</div>
      ${enough ? '' : `<div class="lesson-note" style="margin-top:14px"><div class="t">Недостаточно бонусов</div><div class="x">Для покупки программы пополните бонусный счёт на ${fmtMoney(program.price - balance)}.</div></div>`}
      <div id="purchase-error" class="error-text" style="margin-top:10px;display:none"></div>`,
    footer: enough
      ? `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="pay-btn">Оплатить ${fmtMoney(program.price)}</button>`
      : `<button class="btn btn-ghost" data-close>Отмена</button><a class="btn btn-gold" href="#/wallet" data-close>Пополнить бонусный счёт</a>`
  });

  el.querySelector('#pay-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.setAttribute('aria-busy', 'true');
    try {
      await post(`/api/programs/${program.id}/purchase`, {});
      await refreshMe();
      close();
      toast('Программа открыта. Заполните анкету поступления — школа определит ваш сегмент и подберёт модули.', 'success');
      if (onSuccess) onSuccess();
      else location.hash = `#/onboarding?program=${program.id}`;
    } catch (err) {
      btn.removeAttribute('aria-busy');
      const box = el.querySelector('#purchase-error');
      box.textContent = err.message;
      box.style.display = 'block';
    }
  });
}
