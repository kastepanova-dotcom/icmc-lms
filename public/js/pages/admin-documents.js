import { get, post } from '../api.js';
import { emptyState, esc, fmtDate, icon, openModal, qs, toast } from '../ui.js';

function statusChip(status) {
  if (status === 'signed' || status === 'issued') return `<span class="chip green">${status === 'signed' ? 'подписан' : 'выдан'}</span>`;
  if (status === 'verified') return `<span class="chip cyan">проверен</span>`;
  if (status === 'uploaded') return `<span class="chip gold">загружен</span>`;
  if (status === 'pending') return `<span class="chip gold">ожидает</span>`;
  return `<span class="chip">${esc(status || '—')}</span>`;
}

function docFileLink(url, label = 'PDF') {
  return url ? `<a class="btn btn-sm btn-ghost" href="${esc(url)}" target="_blank" rel="noopener">${icon('download', 13)} ${label}</a>` : '<span class="tiny muted">нет файла</span>';
}

export async function render(root, ctx) {
  const data = await get('/api/admin/documents');
  ctx?.setTitle('Документы', 'Администрирование');
  root.innerHTML = `<div class="page-head">
      <div>
        <div class="eyebrow">${icon('document', 13)} Документооборот</div>
        <div class="h1">Документы</div>
        <div class="sub">Проверка загруженных документов, подпись и загрузка выпускных документов: сертификатов, удостоверений и дипломов.</div>
      </div>
      <div class="row wrap"><button class="btn btn-primary" data-upload-final>${icon('upload', 15)} Загрузить выпускной документ</button></div>
    </div>
    <div class="kpi-grid" style="margin-bottom:18px">
      <div class="kpi"><div class="k-icon">${icon('upload', 17)}</div><div class="k-val">${data.stats.uploadedWithFile}</div><div class="k-lbl">загружено документов</div></div>
      <div class="kpi"><div class="k-icon">${icon('clipboard', 17)}</div><div class="k-val">${data.stats.admissionTotal}</div><div class="k-lbl">документов абитуриентов</div></div>
      <div class="kpi"><div class="k-icon">${icon('check-circle', 17)}</div><div class="k-val">${data.stats.admissionPending}</div><div class="k-lbl">ждут подписи школы</div></div>
      <div class="kpi"><div class="k-icon">${icon('certificate', 17)}</div><div class="k-val">${data.stats.finalTotal}</div><div class="k-lbl">выпускных документов</div></div>
      <div class="kpi"><div class="k-icon">${icon('shield', 17)}</div><div class="k-val">${data.stats.finalPending}</div><div class="k-lbl">ждут проверки/подписи</div></div>
    </div>

    <div class="card card-pad" style="margin-bottom:18px">
      <div class="card-head"><div><div class="card-title">${icon('clipboard', 18)} Документы абитуриентов</div><div class="card-sub">Паспорт, СНИЛС, диплом и иные документы об образовании из анкеты поступления</div></div><span class="chip">${data.stats.admissionTotal}</span></div>
      ${data.admissionDocuments?.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Слушатель</th><th>Документ</th><th>Файл</th><th>Проверка школы</th><th>Подпись школы</th><th></th></tr></thead>
        <tbody>${data.admissionDocuments.map((doc) => `<tr>
          <td><div style="font-weight:700">${esc(doc.userName)}</div><div class="tiny muted">${esc(doc.userEmail)}</div></td>
          <td><div style="font-weight:600">${esc(doc.kindLabel)}</div><div class="tiny muted">${fmtDate(doc.uploadedAt)}</div></td>
          <td>${docFileLink(doc.fileUrl, 'Открыть')}</td>
          <td>${doc.adminCheckedAt ? `<span class="chip green">проверен</span><div class="tiny muted">${fmtDate(doc.adminCheckedAt)}</div>` : '<span class="chip gold">ожидает</span>'}</td>
          <td>${doc.adminSignedAt ? `<span class="chip green">подписан</span><div class="tiny muted">${fmtDate(doc.adminSignedAt)}</div>` : '<span class="chip gold">ожидает</span>'}</td>
          <td><div class="row wrap">${!doc.adminCheckedAt ? `<button class="btn btn-sm btn-ghost" data-admission-check="${doc.id}">${icon('check', 13)} Проверить</button>` : ''}${!doc.adminSignedAt ? `<button class="btn btn-sm btn-primary" data-admission-sign="${doc.id}">${icon('edit', 13)} Подписать</button>` : ''}</div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('clipboard', 'Документы абитуриентов не загружены', 'Они появятся после заполнения анкеты поступления.')}
    </div>

    <div class="card card-pad" style="margin-bottom:18px">
      <div class="card-head"><div><div class="card-title">${icon('upload', 18)} Загруженные документы</div><div class="card-sub">Договоры, согласия и другие документы, загруженные слушателями</div></div><span class="chip">${data.uploaded.length}</span></div>
      ${data.uploaded.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Слушатель</th><th>Документ</th><th>Подпись студента</th><th>Проверка школы</th><th>Подпись школы</th><th></th></tr></thead>
        <tbody>${data.uploaded.map((doc) => `<tr>
          <td><div style="font-weight:700">${esc(doc.userName)}</div><div class="tiny muted">${esc(doc.userEmail)}</div></td>
          <td><div style="font-weight:600">${esc(doc.title)}</div><div class="tiny muted">${esc(doc.number || '')}</div></td>
          <td>${statusChip(doc.status)}${doc.signedAt ? `<div class="tiny muted">${fmtDate(doc.signedAt)}</div>` : ''}</td>
          <td>${doc.adminCheckedAt ? `<span class="chip green">проверен</span><div class="tiny muted">${fmtDate(doc.adminCheckedAt)}</div>` : '<span class="chip gold">ожидает</span>'}</td>
          <td>${doc.adminSignedAt ? `<span class="chip green">подписан</span><div class="tiny muted">${fmtDate(doc.adminSignedAt)}</div>` : '<span class="chip gold">ожидает</span>'}</td>
          <td><div class="row wrap">${docFileLink(doc.signedFileUrl)}${!doc.adminCheckedAt ? `<button class="btn btn-sm btn-ghost" data-doc-check="${doc.id}">${icon('check', 13)} Проверить</button>` : ''}${!doc.adminSignedAt ? `<button class="btn btn-sm btn-primary" data-doc-sign="${doc.id}">${icon('edit', 13)} Подписать</button>` : ''}</div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('document', 'Загруженных документов пока нет', 'Слушатели загружают подписанные документы в личном кабинете.')}
    </div>

    <div class="card card-pad">
      <div class="card-head"><div><div class="card-title">${icon('certificate', 18)} Выпускные документы</div><div class="card-sub">Сертификаты, удостоверения о повышении квалификации и дипломы</div></div><span class="chip">${data.stats.finalTotal}</span></div>
      ${data.finalDocuments.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Слушатель</th><th>Документ</th><th>Статус</th><th>Файл</th><th></th></tr></thead>
        <tbody>${data.finalDocuments.map((doc) => `<tr>
          <td><div style="font-weight:700">${esc(doc.userName)}</div><div class="tiny muted">${esc(doc.userEmail)}</div></td>
          <td><div style="font-weight:600">${esc(doc.typeLabel)}</div><div class="small">${esc(doc.title)}</div><div class="tiny muted">№ ${esc(doc.number)}${doc.programTitle ? ` · ${esc(doc.programTitle)}` : ''}</div></td>
          <td>${statusChip(doc.status)}${doc.comment ? `<div class="tiny muted" style="max-width:220px;margin-top:4px">${esc(doc.comment)}</div>` : ''}</td>
          <td>${docFileLink(doc.fileUrl, 'Открыть PDF')}</td>
          <td><div class="row wrap">${doc.status === 'uploaded' ? `<button class="btn btn-sm btn-ghost" data-final-check="${doc.id}">${icon('check', 13)} Проверить</button>` : ''}${['uploaded', 'verified'].includes(doc.status) ? `<button class="btn btn-sm btn-primary" data-final-sign="${doc.id}">${icon('edit', 13)} Подписать</button>` : ''}</div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('certificate', 'Выпускных документов пока нет', 'Загрузите первый сертификат, удостоверение или диплом.')}
    </div>`;

  root.querySelector('[data-upload-final]')?.addEventListener('click', () => uploadFinalModal(data, root, ctx));
  root.querySelectorAll('[data-admission-check]').forEach((btn) => btn.addEventListener('click', () => runAction(`/api/admin/admission-documents/${btn.dataset.admissionCheck}/check`, 'Документ абитуриента проверен', root, ctx)));
  root.querySelectorAll('[data-admission-sign]').forEach((btn) => btn.addEventListener('click', () => runAction(`/api/admin/admission-documents/${btn.dataset.admissionSign}/sign`, 'Документ абитуриента подписан', root, ctx)));
  root.querySelectorAll('[data-doc-check]').forEach((btn) => btn.addEventListener('click', () => runAction(`/api/admin/documents/${btn.dataset.docCheck}/check`, 'Документ проверен', root, ctx)));
  root.querySelectorAll('[data-doc-sign]').forEach((btn) => btn.addEventListener('click', () => runAction(`/api/admin/documents/${btn.dataset.docSign}/sign`, 'Документ подписан школой', root, ctx)));
  root.querySelectorAll('[data-final-check]').forEach((btn) => btn.addEventListener('click', () => runAction(`/api/admin/documents/final/${btn.dataset.finalCheck}/check`, 'Выпускной документ проверен', root, ctx)));
  root.querySelectorAll('[data-final-sign]').forEach((btn) => btn.addEventListener('click', () => runAction(`/api/admin/documents/final/${btn.dataset.finalSign}/sign`, 'Выпускной документ подписан', root, ctx)));
}

async function runAction(url, message, root, ctx) {
  try {
    await post(url, {});
    toast(message, 'success');
    await render(root, ctx);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function uploadFinalModal(data, root, ctx) {
  const typeOptions = Object.entries(data.types || {}).map(([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`).join('');
  const studentOptions = (data.students || []).map((s) => `<option value="${s.id}">${esc(s.name)} · ${esc(s.email)}</option>`).join('');
  const programOptions = (data.programs || []).map((p) => `<option value="${p.id}">${esc(p.title)}</option>`).join('');
  const courseOptions = (data.courses || []).map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('');
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Загрузить выпускной документ</div><div class="modal-sub">PDF · сертификат, удостоверение или диплом</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="form-grid">
      <div class="field"><label>Слушатель *</label><select class="select" id="final-user">${studentOptions}</select></div>
      <div class="field"><label>Тип документа *</label><select class="select" id="final-type">${typeOptions}</select></div>
      <div class="field"><label>Программа</label><select class="select" id="final-program"><option value="">Не указана</option>${programOptions}</select></div>
      <div class="field"><label>Курс</label><select class="select" id="final-course"><option value="">Не указан</option>${courseOptions}</select></div>
      <div class="field"><label>Номер документа</label><input class="input" id="final-number" placeholder="Сгенерируется автоматически" /></div>
      <div class="field"><label>Оценка</label><select class="select" id="final-grade"><option value="5">5</option><option value="4">4</option><option value="3">3</option><option value="2">2</option></select></div>
      <div class="field span-2"><label>Название документа</label><input class="input" id="final-title" placeholder="Можно оставить пустым — сформируется по типу" /></div>
      <div class="field span-2"><label>Комментарий</label><textarea class="textarea" id="final-comment" rows="2" placeholder="Необязательно"></textarea></div>
      <div class="field span-2"><label>PDF-файл *</label><input class="input" type="file" id="final-file" accept="application/pdf,.pdf" /></div>
    </div>
    <div class="tiny muted" style="margin-top:10px">После загрузки документ получит статус «Загружен». Проверьте и подпишите его — только после подписи он появится у слушателя.</div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="final-upload-btn">${icon('upload', 14)} Загрузить</button></div>`, { wide: true });

  el.querySelector('#final-upload-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const file = el.querySelector('#final-file').files?.[0];
    if (!file) return toast('Выберите PDF-файл', 'error');
    if (file.size > 20 * 1024 * 1024) return toast('Файл больше 20 МБ', 'error');
    btn.setAttribute('aria-busy', 'true');
    try {
      const params = new URLSearchParams({
        userId: el.querySelector('#final-user').value,
        type: el.querySelector('#final-type').value,
        programId: el.querySelector('#final-program').value,
        courseId: el.querySelector('#final-course').value,
        number: el.querySelector('#final-number').value.trim(),
        grade: el.querySelector('#final-grade').value,
        title: el.querySelector('#final-title').value.trim(),
        comment: el.querySelector('#final-comment').value.trim()
      });
      const res = await fetch(`/api/admin/documents/final?${params.toString()}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': 'application/pdf' },
        body: file
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || 'Не удалось загрузить документ');
      close();
      toast('Выпускной документ загружен', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
}
