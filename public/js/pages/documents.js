import { get, post, refreshMe } from '../api.js';
import { emptyState, esc, fmtDate, fmtMoney, icon, openModal, qs, toast } from '../ui.js';

export async function render(root, ctx) {
  const data = await get('/api/documents');
  ctx?.setTitle('Мои документы', '');
  const diplomas = data.certificates.filter((c) => c.type === 'diploma');
  const certs = data.certificates.filter((c) => ['certificate', 'qualification'].includes(c.type));
  const pending = data.documents.filter((d) => d.status === 'pending');

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Документы об обучении</div>
        <div class="h1" style="margin-top:8px">Мои документы</div>
        <div class="sub">Сертификаты, диплом и договоры. Каждый документ имеет уникальный номер и доступен для онлайн-проверки.</div>
      </div>
      <div class="row wrap">
        ${pending.length ? `<span class="chip gold">${icon('alert', 13)} ${pending.length} ждёт подписи</span>` : '<span class="chip green">Все документы подписаны</span>'}
        <a class="btn btn-ghost" href="#/achievements">${icon('trophy', 15)} Достижения</a>
      </div>
    </div>

    ${pending.length ? `<div class="lesson-note" style="margin-bottom:22px;border-color:rgba(245,196,81,.35)">
      <div class="between wrap" style="gap:12px">
        <div><div class="t">Требуется подпись</div><div class="x">${pending.map((d) => esc(d.title)).join(' · ')}</div></div>
        <button class="btn btn-gold btn-sm" data-sign="${pending[0].id}" data-code="${esc(pending[0].signCode || '4821')}">Подписать сейчас</button>
      </div>
    </div>` : ''}

    <div class="dash-grid" style="grid-template-columns:1.4fr 1fr">
      <div class="dash-col">
        ${diplomas.length ? `<div class="card card-pad" style="border-color:rgba(245,196,81,.3);background:linear-gradient(160deg,rgba(245,196,81,.08),rgba(255,255,255,.02))">
          <div class="card-head"><div><div class="card-title">${icon('cap', 19)} Диплом MBA</div><div class="card-sub">Программа профессиональной переподготовки</div></div></div>
          ${diplomas.map((d) => `<div class="doc-card" style="border:0;background:transparent;padding:0">
            <div class="doc-icon" style="color:var(--gold);border-color:rgba(245,196,81,.4);background:linear-gradient(160deg,rgba(245,196,81,.2),rgba(245,196,81,.04))">${icon('cap', 24)}</div>
            <div class="grow"><div class="t">${esc(d.title)}</div><div class="m">№ ${esc(d.number)} · выдан ${fmtDate(d.issuedAt, { year: true })} · оценка ${d.grade || '—'}/5</div>
              <div class="doc-actions"><a class="btn btn-sm btn-gold" href="#/certificate/${d.id}">${icon('eye', 13)} Открыть диплом</a>${d.fileUrl ? `<a class="btn btn-sm btn-primary" href="${esc(d.fileUrl)}" target="_blank" rel="noopener">${icon('download', 13)} PDF</a>` : ''}<a class="btn btn-sm btn-ghost" href="/verify/${esc(d.number)}" target="_blank" rel="noopener">${icon('shield', 13)} Верификация</a></div></div>
          </div>`).join('')}
        </div>` : ''}

        <div class="card card-pad">
          <div class="card-head"><div><div class="card-title">${icon('certificate', 18)} Сертификаты</div><div class="card-sub">${certs.length} документов</div></div></div>
          ${certs.length ? `<div class="stack" style="gap:10px">${certs.map((c) => `<div class="doc-card">
            <div class="doc-icon">${icon('certificate', 21)}</div>
            <div class="grow" style="min-width:0"><div class="t">${esc(c.title)}</div><div class="m">${c.type === 'qualification' ? 'удостоверение' : 'сертификат'} · № ${esc(c.number)} · ${fmtDate(c.issuedAt)} · оценка ${c.grade || '—'}/5</div>
              <div class="doc-actions"><a class="btn btn-sm btn-primary" href="#/certificate/${c.id}">${icon('eye', 13)} Открыть</a>${c.fileUrl ? `<a class="btn btn-sm btn-gold" href="${esc(c.fileUrl)}" target="_blank" rel="noopener">${icon('download', 13)} PDF</a>` : ''}<a class="btn btn-sm btn-ghost" href="/verify/${esc(c.number)}" target="_blank" rel="noopener">${icon('shield', 13)} Проверить</a></div></div>
          </div>`).join('')}</div>` : emptyState('certificate', 'Сертификатов пока нет', 'Завершите первый курс, чтобы получить документ.')}
        </div>
      </div>

      <div class="card card-pad">
        <div class="card-head"><div><div class="card-title">${icon('document', 18)} Договоры и согласия</div><div class="card-sub">${data.documents.length} документов</div></div></div>
        ${data.documents.length ? `<div class="stack" style="gap:10px">${data.documents.map((d) => `<div style="border:1px solid var(--line);border-radius:14px;padding:13px;background:rgba(255,255,255,.02)">
          <div class="between" style="gap:8px;align-items:flex-start"><div style="min-width:0"><div class="small" style="font-weight:700;line-height:1.35">${esc(d.title)}</div><div class="tiny muted" style="margin-top:3px">№ ${esc(d.number)} · ${fmtDate(d.createdAt)}</div></div><span class="chip ${d.status === 'signed' ? 'green' : 'gold'}">${d.status === 'signed' ? 'подписан' : 'ожидает'}</span></div>
          <div class="doc-actions">
            <button class="btn btn-sm btn-ghost" data-view-doc="${d.id}">${icon('eye', 12)} Просмотр</button>
            ${d.status === 'pending' ? `<button class="btn btn-sm btn-gold" data-sign="${d.id}" data-code="${esc(d.signCode || '4821')}">${icon('edit', 12)} Подписать</button>` : `<span class="tiny muted">${d.signedAt ? 'подписан ' + fmtDate(d.signedAt) : ''}</span>`}
            ${data.edo?.enabled && d.status === 'pending' ? `<button class="btn btn-sm btn-ghost" data-edo="${d.id}">${icon('external', 12)} В ЭДО</button>` : ''}
            ${d.signedFile ? `<a class="btn btn-sm btn-ghost" href="${esc(d.signedFile.url)}" target="_blank" rel="noopener">${icon('download', 12)} PDF</a>` : ''}
          </div>
        </div>`).join('')}</div>` : emptyState('document', 'Документов нет', 'Они появятся после оплаты курса или программы.')}
        <div class="divider"></div>
        <div class="tiny muted" style="line-height:1.6">${icon('shield', 13)} Документы подписываются простой электронной подписью. Код, IP и хеш документа фиксируются в журнале аудита.</div>
      </div>
    </div>`;

  root.querySelectorAll('[data-view-doc]').forEach((btn) => {
    btn.addEventListener('click', () => viewDocument(Number(btn.dataset.viewDoc), root, ctx));
  });
  root.querySelectorAll('[data-sign]').forEach((btn) => {
    btn.addEventListener('click', () => openSignModal(Number(btn.dataset.sign), btn.dataset.code, root, ctx));
  });
  root.querySelectorAll('[data-edo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.setAttribute('aria-busy', 'true');
      try {
        const res = await post(`/api/documents/${btn.dataset.edo}/edo`, {});
        toast('Документ отправлен в ЭДО', 'success');
        if (res.signingUrl) window.open(res.signingUrl, '_blank', 'noopener');
        await render(root, ctx);
      } catch (err) {
        toast(err.message, 'error');
        btn.removeAttribute('aria-busy');
      }
    });
  });
}

async function viewDocument(id, root, ctx) {
  try {
    const data = await get(`/api/documents/${id}`);
    const d = data.document;
    const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">${esc(d.title)}</div><div class="modal-sub">№ ${esc(d.number)} · ${d.status === 'signed' ? 'подписан ' + fmtDate(d.signed_at) : 'ожидает подписи'}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="doc-view">${d.body}</div>
    ${d.status === 'signed' ? `<div class="tiny muted" style="margin-top:12px;word-break:break-all">Хеш: ${esc(d.sign_hash || '')} · IP: ${esc(d.sign_ip || '')}</div>` : ''}
    <div class="modal-foot">
      <label class="btn btn-ghost" style="cursor:pointer">${icon('upload', 14)} Подписанный PDF
        <input type="file" id="signed-file-upload" hidden accept="application/pdf,.pdf" />
      </label>
      <button class="btn btn-ghost" data-close>Закрыть</button><button class="btn" id="print-doc">${icon('printer', 14)} Печать</button>
    </div>`, { wide: true });
    el.querySelector('#print-doc').addEventListener('click', () => window.print());
    el.querySelector('#signed-file-upload').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) return toast('Файл больше 20 МБ', 'error');
      try {
        const res = await fetch(`/api/documents/${d.id}/signed-file`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': 'application/pdf' },
          body: file
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok) throw new Error(payload?.error || 'Не удалось загрузить документ');
        close();
        toast('Подписанный документ загружен', 'success');
        await render(root, ctx);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openSignModal(id, demoCode, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Подписание документа</div><div class="modal-sub">Простая электронная подпись (демо)</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <p class="small muted" style="line-height:1.7">На ваш телефон отправлен SMS-код подтверждения. В демо-режиме используйте код <b style="color:var(--gold)">${esc(demoCode || '4821')}</b>.</p>
    <div class="field" style="margin-top:14px"><label>Код из SMS</label><input class="input" id="sign-code" inputmode="numeric" maxlength="6" placeholder="••••" autocomplete="one-time-code" /></div>
    <div class="tiny muted" style="margin-top:10px">Подписывая документ, вы соглашаетесь с условиями оказания образовательных услуг и обработкой персональных данных.</div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="sign-btn">Подписать</button></div>`);
  el.querySelector('#sign-btn').addEventListener('click', async () => {
    const code = el.querySelector('#sign-code').value.trim();
    if (!code) return toast('Введите код', 'error');
    try {
      await post(`/api/documents/${id}/sign`, { code });
      close();
      await refreshMe();
      toast('Документ подписан. Копия сохранена в разделе «Документы».', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  el.querySelector('#sign-code').focus();
}
