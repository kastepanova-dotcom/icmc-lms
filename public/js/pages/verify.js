import { get } from '../api.js';
import { esc, fmtDate, icon } from '../ui.js';

export async function render(root, ctx) {
  const number = ctx?.number || ctx?.params?.[0];
  document.title = 'Верификация документа · ICMC';

  let data = null;
  let error = null;
  try {
    data = await get(`/api/verify/${encodeURIComponent(number)}`);
  } catch (err) {
    error = err;
  }

  root.innerHTML = `<div class="verify-wrap">
    <div style="width:min(560px,100%)">
      <a class="brand" href="/" style="justify-content:center;padding-bottom:24px">
        <div class="brand-mark">IC</div>
        <div class="brand-text"><div class="brand-name">ICMC</div><div class="brand-sub">COSMODROM LMS</div></div>
      </a>
      <div class="card verify-card">
        ${data ? `
          <div class="verify-status">${icon('shield', 32)}</div>
          <div class="verify-title">Документ действителен</div>
          <div class="small muted" style="margin-top:6px">Запись найдена в реестре Бизнес-школы ICMC</div>
          <div class="verify-rows">
            <div class="verify-row"><span class="l">Номер</span><span class="v">${esc(data.number)}</span></div>
            <div class="verify-row"><span class="l">Тип</span><span class="v">${data.type === 'diploma' ? 'Диплом о профессиональной переподготовке' : data.type === 'qualification' ? 'Удостоверение о повышении квалификации' : 'Сертификат'}</span></div>
            <div class="verify-row"><span class="l">Владелец</span><span class="v">${esc(data.name)}</span></div>
            <div class="verify-row"><span class="l">Программа</span><span class="v">${esc(data.title)}</span></div>
            <div class="verify-row"><span class="l">Дата выдачи</span><span class="v">${fmtDate(data.issuedAt, { year: true })}</span></div>
            <div class="verify-row"><span class="l">Оценка</span><span class="v">${data.grade || '—'} / 5</span></div>
            <div class="verify-row"><span class="l">Статус</span><span class="v green">Действителен</span></div>
          </div>
          <div class="tiny muted" style="margin-top:16px;line-height:1.6">${esc(data.issuer)}<br>Персональные данные владельца частично скрыты в соответствии с ФЗ-152.</div>
        ` : `
          <div class="verify-status" style="background:rgba(251,113,133,.1);border-color:rgba(251,113,133,.35);color:#fda4af">${icon('alert', 32)}</div>
          <div class="verify-title">Документ не найден</div>
          <div class="small muted" style="margin-top:8px">${esc(error?.message || 'Проверьте номер документа и попробуйте снова.')}</div>
          <div class="modal-foot" style="justify-content:center"><a class="btn btn-ghost" href="/">На главную</a></div>
        `}
      </div>
      <div class="center tiny muted" style="margin-top:18px">Публичная проверка документов об образовании · Бизнес-школа ICMC</div>
      <div class="center" style="margin-top:12px"><a class="btn btn-ghost btn-sm" href="/">На главную</a></div>
    </div>
  </div>`;
}
