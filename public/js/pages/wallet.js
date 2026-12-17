import { get, post, refreshMe } from '../api.js';
import { emptyState, esc, fmtDate, fmtMoney, fmtNum, icon, qs, timeAgo, toast } from '../ui.js';

export async function render(root, ctx) {
  const data = await get('/api/wallet');
  ctx?.setTitle('Бонусы', '');
  if (ctx?.query?.get('paid') === '1') toast('Оплата принята. Баланс обновится после подтверждения Robokassa.', 'success');
  if (ctx?.query?.get('failed') === '1') toast('Платёж не завершён. Вы можете попробовать снова.', 'error');
  const txIcon = { topup: 'download', purchase: 'book-open', cashback: 'coin', bonus: 'sparkles', refund: 'refresh' };
  const typeLabel = { topup: 'Пополнение', purchase: 'Оплата обучения', cashback: 'Кэшбэк', bonus: 'Бонус', refund: 'Возврат' };

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Бонусная программа</div>
        <div class="h1" style="margin-top:8px">Бонусы</div>
        <div class="sub">1 бонус = 1 рубль. Оплачивайте обучение бонусами и возвращайте до 20% за успешное завершение курсов.</div>
      </div>
      <a class="btn btn-ghost" href="#/documents">${icon('receipt', 15)} Документы</a>
    </div>

    <div class="wallet-grid">
      <div class="dash-col">
        <div class="balance-card">
          <div class="between">
            <div class="eyebrow" style="color:#f8dfa3">Доступно бонусов</div>
            <span class="chip gold">${icon('shield', 12)} защищён</span>
          </div>
          <div class="amount">${fmtNum(data.balance)} <small>₡</small></div>
          <div class="rate">1 бонус = 1 ₽ · бонусы зачисляются мгновенно</div>
          <div class="topup-grid">
            ${[10000, 30000, 50000, 100000].map((a) => `<button class="topup-amount" data-topup="${a}">+${fmtNum(a)}</button>`).join('')}
          </div>
          <div class="row" style="gap:8px">
            <input class="input" id="custom-topup" type="number" min="1000" max="1000000" step="1000" placeholder="Своя сумма, ₽" style="flex:1" />
            <button class="btn btn-gold" id="topup-btn">Начислить</button>
          </div>
          <div class="tiny muted" style="margin-top:10px">${icon('info', 12)} Демо-начисление: мгновенно, без реального списания.</div>
          <div class="divider"></div>
          <div class="between">
            <div class="eyebrow">Оплата картой</div>
            <span class="chip ${data.robokassa?.enabled ? (data.robokassa.test ? 'gold' : 'green') : ''}">Robokassa${data.robokassa?.enabled && data.robokassa.test ? ' · тест' : ''}</span>
          </div>
          ${data.robokassa?.enabled
            ? `<div class="row" style="gap:8px;margin-top:10px">
                <input class="input" id="robo-amount" type="number" min="1000" max="1000000" step="100" placeholder="Сумма, ₽" value="10000" style="flex:1" />
                <button class="btn btn-primary" id="robo-pay">${icon('credit-card', 15)} Оплатить</button>
              </div>
              <div class="tiny muted" style="margin-top:8px">Переход на защищённую страницу Robokassa. Бонусный счёт пополнится после подтверждения платежа.</div>`
            : `<div class="tiny muted" style="margin-top:8px;line-height:1.6">Для реальных платежей добавьте <b>ROBOKASSA_MERCHANT_LOGIN</b>, <b>ROBOKASSA_PASSWORD1</b> и <b>ROBOKASSA_PASSWORD2</b> в <code>.env</code> и перезапустите сервер.</div>`}
        </div>

        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('receipt', 18)} История операций</div><div class="card-sub">${data.transactions.length} операций</div></div></div>
          ${data.transactions.length
            ? data.transactions.map((t) => `<div class="tx-row">
                <div class="tx-icon ${t.amount > 0 ? 'in' : 'out'}">${icon(txIcon[t.type] || 'receipt', 16)}</div>
                <div class="grow" style="min-width:0"><div class="desc truncate">${esc(t.description || typeLabel[t.type] || 'Операция')}</div><div class="date">${fmtDate(t.createdAt)}</div></div>
                <div class="tx-amount ${t.amount > 0 ? 'plus' : 'minus'}">${t.amount > 0 ? '+' : ''}${fmtNum(t.amount)} ₡</div>
              </div>`).join('')
            : emptyState('receipt', 'Операций пока нет', 'Пополните бонусный счёт или откройте первый курс.')}
        </div>
      </div>

      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:14px">${icon('chart', 18)} Ваша экономика</div>
          <div class="between" style="padding:9px 0"><span class="small muted">Всего начислено</span><b>${fmtMoney(data.totals.topup)}</b></div>
          <div class="between" style="padding:9px 0"><span class="small muted">Потрачено на обучение</span><b>${fmtMoney(data.totals.spent)}</b></div>
          <div class="between" style="padding:9px 0"><span class="small muted">Возвращено кэшбэком</span><b class="gold">${fmtMoney(data.totals.cashback)}</b></div>
          <div class="divider"></div>
          <div class="between"><span class="small muted">Эффективная стоимость</span><b class="green">${data.totals.spent ? Math.round((1 - data.totals.cashback / data.totals.spent) * 100) : 0}% от прайса</b></div>
        </div>

        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px">${icon('sparkles', 18)} Как работает кэшбэк</div>
          <div class="stack" style="gap:12px">
            <div class="row" style="align-items:flex-start"><span class="chip gold">1</span><div class="small muted" style="line-height:1.6">Оплачиваете курс или программу с бонусного счёта.</div></div>
            <div class="row" style="align-items:flex-start"><span class="chip gold">2</span><div class="small muted" style="line-height:1.6">Проходите все уроки и защищаете итоговый проект.</div></div>
            <div class="row" style="align-items:flex-start"><span class="chip gold">3</span><div class="small muted" style="line-height:1.6">Кэшбэк 20% возвращается на баланс в зависимости от оценки: 5 — 100%, 4 — 80%, 3 — 50%.</div></div>
          </div>
          <div class="divider"></div>
          <div class="tiny muted" style="line-height:1.6">Накопленные бонусы можно направить на следующий модуль или полную программу MBA.</div>
        </div>

        <div class="card card-pad" style="text-align:center">
          <div style="color:var(--gold);margin-bottom:8px">${icon('help', 24)}</div>
          <div class="h3">Вопрос по оплате?</div>
          <div class="small muted" style="margin:6px 0 12px">Куратор поможет с рассрочкой и закрывающими документами.</div>
          <a class="btn btn-ghost btn-sm" href="#/chats">${icon('chat', 14)} Написать куратору</a>
        </div>
      </div>
    </div>`;

  const doTopup = async (amount) => {
    const value = Math.round(Number(amount));
    if (!Number.isFinite(value) || value < 1000) return toast('Минимальная сумма — 1 000 ₡', 'error');
    try {
      await post('/api/wallet/topup', { amount: value });
      await refreshMe();
      toast(`Бонусы начислены: ${fmtMoney(value)}`, 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  root.querySelectorAll('[data-topup]').forEach((btn) =>
    btn.addEventListener('click', () => doTopup(Number(btn.dataset.topup)))
  );
  qs('#topup-btn', root)?.addEventListener('click', () => doTopup(qs('#custom-topup', root).value));
  qs('#custom-topup', root)?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doTopup(e.currentTarget.value);
  });
  qs('#robo-pay', root)?.addEventListener('click', async (e) => {
    const value = Math.round(Number(qs('#robo-amount', root).value));
    if (!Number.isFinite(value) || value < 1000) return toast('Минимальная сумма — 1 000 ₽', 'error');
    const btn = e.currentTarget;
    btn.setAttribute('aria-busy', 'true');
    try {
      const payment = await post('/api/payments/robokassa', { amount: value });
      location.href = payment.paymentUrl;
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
}
