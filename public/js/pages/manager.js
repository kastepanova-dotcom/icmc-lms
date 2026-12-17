import { del, get, patch, post } from '../api.js';
import { avatarHtml, businessAnalysisHtml, businessTaskHtml, emptyState, esc, fmtDate, fmtMoney, icon, openModal, qs, qsa, toast } from '../ui.js';

const TABS = [
  ['clients', 'Клиенты', 'users'],
  ['documents', 'Договоры и спецификации', 'document'],
  ['invoices', 'Счета', 'receipt'],
  ['signature', 'Подпись и печать', 'edit']
];

const CLIENT_STATUS = {
  lead: ['gold', 'Лид'],
  negotiation: ['cyan', 'Переговоры'],
  client: ['green', 'Клиент'],
  archived: ['', 'Архив']
};

const DOC_STATUS = {
  uploaded: ['gold', 'Загружен'],
  issued: ['gold', 'Выставлен'],
  signed: ['green', 'Подписан'],
  paid: ['green', 'Оплачен']
};

function chip(map, status) {
  const [cls, label] = map[status] || ['', status || '—'];
  return `<span class="chip ${cls}">${esc(label)}</span>`;
}

function fileLink(url, label = 'Открыть файл') {
  return url ? `<a class="btn btn-sm btn-ghost" href="${esc(url)}" target="_blank" rel="noopener">${icon('download', 13)} ${label}</a>` : '<span class="tiny muted">нет файла</span>';
}

export async function render(root, ctx) {
  const data = await get('/api/manager');
  const base = ctx?.crmBase || '/manager';
  const requestedTab = ctx?.query?.get('tab');
  const tab = TABS.some(([key]) => key === requestedTab) ? requestedTab : 'clients';
  const adminView = !!data.isAdmin || !!ctx?.crmAdmin;
  ctx?.setTitle(adminView ? 'CRM' : 'CRM менеджера', '');

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon('briefcase', 13)} ${adminView ? 'CRM администратора' : 'Кабинет менеджера'}</div>
        <div class="h1">${adminView ? 'CRM' : 'CRM и документы'}</div>
        <div class="sub">${adminView ? 'Все клиенты, договоры, спецификации и счета менеджеров школы. Можно проверять документы и общаться с клиентами в чате.' : 'Клиенты, договоры и спецификации, счета, подпись руководителя и печать, связь с клиентами в чате.'}</div>
      </div>
      <div class="row wrap">${tab === 'clients' ? `<span class="chip">${icon('users', 13)} CRM</span>` : tab === 'documents' ? `<span class="chip">${icon('document', 13)} Документы</span>` : tab === 'invoices' ? `<span class="chip">${icon('receipt', 13)} Счета</span>` : `<span class="chip">${icon('edit', 13)} Подпись и печать</span>`}</div>
    </div>

    <div class="kpi-grid" style="margin-bottom:18px">
      <div class="kpi"><div class="k-icon">${icon('users', 17)}</div><div class="k-val">${data.stats.clients}</div><div class="k-lbl">клиентов в CRM</div></div>
      <div class="kpi"><div class="k-icon">${icon('document', 17)}</div><div class="k-val">${data.stats.contracts}</div><div class="k-lbl">договоров</div></div>
      <div class="kpi"><div class="k-icon">${icon('layers', 17)}</div><div class="k-val">${data.stats.specifications}</div><div class="k-lbl">спецификаций</div></div>
      <div class="kpi"><div class="k-icon">${icon('receipt', 17)}</div><div class="k-val">${data.stats.invoices}</div><div class="k-lbl">счетов</div></div>
      <div class="kpi"><div class="k-icon">${icon('check-circle', 17)}</div><div class="k-val">${data.stats.needsSignature}</div><div class="k-lbl">ждут подписи</div></div>
    </div>

    <div class="filters" style="margin-bottom:18px">
      ${TABS.map(([key, label, ico]) => `<a class="filter-btn ${tab === key ? 'active' : ''}" href="#${base}?tab=${key}">${icon(ico, 14)} ${label}</a>`).join('')}
    </div>

    ${tab === 'clients' ? clientsTab(data) : tab === 'documents' ? documentsTab(data) : tab === 'invoices' ? invoicesTab(data) : signatureTab(data)}`;

  if (tab === 'clients') bindClients(root, ctx, data);
  if (tab === 'documents') bindDocuments(root, ctx, data);
  if (tab === 'invoices') bindInvoices(root, ctx, data);
  if (tab === 'signature') bindSignature(root, ctx, data);
}

function clientsTab(data) {
  return `<div class="card card-pad">
    <div class="card-head"><div><div class="card-title">${icon('users', 18)} Клиенты</div><div class="card-sub">${data.clients.length} записей · простая CRM</div></div><button class="btn btn-sm btn-primary" data-add-client>${icon('plus', 13)} Новый клиент</button></div>
    ${data.clients.length ? `<div class="table-wrap"><table class="table">
      <thead><tr><th>Клиент</th><th>Контакты</th>${data.isAdmin ? '<th>Менеджер</th>' : ''}<th>Программа</th><th>Оплата</th><th>Статус</th><th>Источник</th><th></th></tr></thead>
      <tbody>${data.clients.map((client) => `<tr>
        <td><div class="row" style="gap:10px">${avatarHtml(client.name, 265, 'sm')}<div><div style="font-weight:700">${esc(client.name)}</div><div class="tiny muted">${esc(client.company || '—')}</div></div></div></td>
        <td><div class="small">${esc(client.email || '—')}</div><div class="tiny muted">${esc(client.phone || '')}</div></td>
        ${data.isAdmin ? `<td><span class="small">${esc(client.managerName || '—')}</span></td>` : ''}
        <td><span class="small">${client.programTitle ? esc(client.programTitle) : '<span class="muted">не выбрана</span>'}</span></td>
        <td>${client.userId ? `${client.bonusPaid ? `<span class="chip green">бонусами</span><div class="tiny muted" style="margin-top:4px">${fmtMoney(client.bonusPaid)}</div>` : '<span class="chip gold">не оплачено</span>'}<div class="tiny muted" style="margin-top:4px">баланс ${fmtMoney(client.bonusBalance)}</div>` : '<span class="tiny muted">—</span>'}</td>
        <td>${chip(CLIENT_STATUS, client.status)}</td>
        <td><span class="small muted">${esc(client.source || '—')}</span></td>
        <td><div class="row wrap">${client.userId && client.hasSurvey ? `<button class="btn btn-sm btn-ghost" data-curator-client="${client.id}">${icon('clipboard', 13)} Куратор</button>` : ''}${client.userId ? `<button class="btn btn-sm btn-primary" data-chat-client="${client.userId}">${icon('chat', 13)} Написать</button>` : '<span class="tiny muted">нет аккаунта</span>'}<button class="btn btn-sm btn-ghost" data-edit-client="${client.id}">${icon('edit', 13)} Изменить</button></div></td>
      </tr>`).join('')}</tbody>
    </table></div>` : emptyState('users', 'Клиентов пока нет', 'Добавьте первого клиента или выберите существующего студента.')}
  </div>`;
}

function documentsTab(data) {
  const docs = data.documents.filter((doc) => doc.type !== 'invoice');
  return `<div class="card card-pad">
    <div class="card-head"><div><div class="card-title">${icon('document', 18)} Договоры и спецификации</div><div class="card-sub">Загрузка PDF/DOC/DOCX и подпись руководителя с печатью</div></div><div class="row wrap"><button class="btn btn-sm btn-primary" data-upload-doc="contract">${icon('upload', 13)} Договор</button><button class="btn btn-sm btn-ghost" data-upload-doc="specification">${icon('upload', 13)} Спецификация</button></div></div>
    ${docs.length ? `<div class="table-wrap"><table class="table">
      <thead><tr><th>Клиент</th><th>Документ</th><th>Файл</th><th>Статус</th><th></th></tr></thead>
      <tbody>${docs.map((doc) => `<tr>
        <td><div style="font-weight:700">${esc(doc.clientName)}</div><div class="tiny muted">${esc(doc.clientCompany)}${data.isAdmin && doc.managerName ? ` · ${esc(doc.managerName)}` : ''}</div></td>
        <td><div style="font-weight:600">${esc(doc.typeLabel)}</div><div class="small">${esc(doc.title)}</div><div class="tiny muted">№ ${esc(doc.number)}${doc.parentId ? (() => { const parent = data.documents.find((item) => item.id === doc.parentId); return parent ? ` · к договору ${esc(parent.number)}` : ''; })() : ''}</div></td>
        <td>${fileLink(doc.fileUrl)}</td>
        <td>${chip(DOC_STATUS, doc.status)}${doc.signedAt ? `<div class="tiny muted">${fmtDate(doc.signedAt)}</div>` : ''}</td>
        <td><div class="row wrap">${doc.status === 'uploaded' ? `<button class="btn btn-sm btn-primary" data-sign-doc="${doc.id}">${icon('edit', 13)} Подписать</button>` : ''}${['signed', 'paid'].includes(doc.status) ? `<button class="btn btn-sm btn-ghost" data-view-signed="${doc.id}">${icon('eye', 13)} Подпись</button>` : ''}</div></td>
      </tr>`).join('')}</tbody>
    </table></div>` : emptyState('document', 'Договоров и спецификаций пока нет', 'Загрузите договор, затем при необходимости добавьте к нему спецификацию.')}
  </div>`;
}

function invoicesTab(data) {
  const invoices = data.documents.filter((doc) => doc.type === 'invoice');
  return `<div class="card card-pad">
    <div class="card-head"><div><div class="card-title">${icon('receipt', 18)} Счета</div><div class="card-sub">Выставление и статусы счетов клиентам</div></div><button class="btn btn-sm btn-primary" data-add-invoice>${icon('plus', 13)} Выставить счёт</button></div>
    ${invoices.length ? `<div class="table-wrap"><table class="table">
      <thead><tr><th>Клиент</th><th>Счёт</th><th>Сумма</th><th>Статус</th><th></th></tr></thead>
      <tbody>${invoices.map((doc) => `<tr>
        <td><div style="font-weight:700">${esc(doc.clientName)}</div><div class="tiny muted">${esc(doc.clientCompany)}${data.isAdmin && doc.managerName ? ` · ${esc(doc.managerName)}` : ''}</div></td>
        <td><div style="font-weight:600">${esc(doc.title)}</div><div class="tiny muted">№ ${esc(doc.number)}${doc.dueDate ? ` · оплатить до ${fmtDate(doc.dueDate)}` : ''}</div></td>
        <td><b>${fmtMoney(doc.amount)}</b></td>
        <td>${chip(DOC_STATUS, doc.status)}${doc.signedAt ? `<div class="tiny muted">${fmtDate(doc.signedAt)}</div>` : ''}</td>
        <td><div class="row wrap">${doc.status === 'issued' ? `<button class="btn btn-sm btn-primary" data-sign-doc="${doc.id}">${icon('edit', 13)} Подписать</button>` : ''}${['issued', 'signed'].includes(doc.status) ? `<button class="btn btn-sm btn-ghost" data-pay-invoice="${doc.id}">${icon('check', 13)} Оплачен</button>` : ''}${['signed', 'paid'].includes(doc.status) ? `<button class="btn btn-sm btn-ghost" data-view-signed="${doc.id}">${icon('eye', 13)} Подпись</button>` : ''}</div></td>
      </tr>`).join('')}</tbody>
    </table></div>` : emptyState('receipt', 'Счетов пока нет', 'Выставьте первый счёт клиенту.')}
  </div>`;
}

function signatureTab(data) {
  const profile = data.profile || {};
  const card = (kind, label, url, hint) => `<div class="card card-pad">
    <div class="card-title">${icon('edit', 18)} ${label}</div>
    <div class="card-sub" style="margin-top:6px">${hint}</div>
    <div style="margin:18px 0;min-height:140px;display:flex;align-items:center;justify-content:center;border:1px dashed var(--line);border-radius:14px;background:rgba(255,255,255,.02)">
      ${url ? `<img src="${esc(url)}" alt="${esc(label)}" style="max-width:100%;max-height:180px;object-fit:contain" />` : '<span class="tiny muted">Файл не загружен</span>'}
    </div>
    <label class="btn btn-primary btn-sm upload-label">${icon('upload', 14)} Загрузить ${label.toLowerCase()}
      <input type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" data-upload-signature="${kind}" />
    </label>
  </div>`;
  return `<div class="dash-grid" style="grid-template-columns:1fr 1fr">
    ${card('signature', 'Подпись руководителя', profile.signatureFileUrl, 'PNG или JPG, лучше на прозрачном фоне.')}
    ${card('stamp', 'Печать', profile.stampFileUrl, 'PNG или JPG. Печать используется при подписании документов.')}
    <div class="card card-pad" style="grid-column:1/-1"><div class="tiny muted" style="line-height:1.7">${icon('shield', 13)} Подпись и печать хранятся в профиле менеджера и применяются при подписании договоров, спецификаций и счетов. Без обоих файлов подписание недоступно.</div></div>
  </div>`;
}

function bindClients(root, ctx, data) {
  root.querySelectorAll('[data-add-client]').forEach((btn) => btn.addEventListener('click', () => clientModal(data, null, root, ctx)));
  root.querySelectorAll('[data-edit-client]').forEach((btn) => btn.addEventListener('click', () => {
    const client = data.clients.find((item) => item.id === Number(btn.dataset.editClient));
    if (client) clientModal(data, client, root, ctx);
  }));
  root.querySelectorAll('[data-chat-client]').forEach((btn) => btn.addEventListener('click', () => openClientChat(Number(btn.dataset.chatClient))));
  root.querySelectorAll('[data-curator-client]').forEach((btn) => btn.addEventListener('click', () => openCuratorCard(Number(btn.dataset.curatorClient))));
}

function bindDocuments(root, ctx, data) {
  root.querySelectorAll('[data-upload-doc]').forEach((btn) => btn.addEventListener('click', () => uploadDocumentModal(data, btn.dataset.uploadDoc, root, ctx)));
  root.querySelectorAll('[data-sign-doc]').forEach((btn) => btn.addEventListener('click', () => signModal(data, Number(btn.dataset.signDoc), root, ctx)));
  root.querySelectorAll('[data-view-signed]').forEach((btn) => btn.addEventListener('click', () => signedViewModal(data, Number(btn.dataset.viewSigned))));
}

function bindInvoices(root, ctx, data) {
  root.querySelectorAll('[data-add-invoice]').forEach((btn) => btn.addEventListener('click', () => invoiceModal(data, root, ctx)));
  root.querySelectorAll('[data-sign-doc]').forEach((btn) => btn.addEventListener('click', () => signModal(data, Number(btn.dataset.signDoc), root, ctx)));
  root.querySelectorAll('[data-view-signed]').forEach((btn) => btn.addEventListener('click', () => signedViewModal(data, Number(btn.dataset.viewSigned))));
  root.querySelectorAll('[data-pay-invoice]').forEach((btn) => btn.addEventListener('click', async () => {
    try {
      await post(`/api/manager/invoices/${btn.dataset.payInvoice}/pay`, {});
      toast('Счёт отмечен оплаченным', 'success');
      await render(root, ctx);
    } catch (err) { toast(err.message, 'error'); }
  }));
}

function bindSignature(root, ctx, data) {
  root.querySelectorAll('[data-upload-signature]').forEach((input) => input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    const kind = input.dataset.uploadSignature;
    input.disabled = true;
    try {
      const res = await fetch(`/api/manager/settings/${kind}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': file.type || 'image/png' },
        body: file
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || 'Не удалось загрузить файл');
      toast(kind === 'signature' ? 'Подпись загружена' : 'Печать загружена', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
      input.disabled = false;
    }
  }));
}

async function openClientChat(userId) {
  try {
    const res = await post('/api/chats/personal', { userId });
    location.hash = `#/chats/${res.chatId}`;
  } catch (err) { toast(err.message, 'error'); }
}

async function openCuratorCard(clientId) {
  try {
    const data = await get(`/api/manager/clients/${clientId}/curator-card`);
    const s = data.survey;
    const payment = data.payment || {};
    const recommendations = (s?.recommendedCourses || []).map((course) => `<span class="chip">${esc(course.title || course.courseTitle || '')}</span>`).join('');
    openModal(`<div class="modal-head"><div><div class="modal-title">Карточка для куратора</div><div class="modal-sub">${esc(data.client.name)}${data.client.company ? ' · ' + esc(data.client.company) : ''}</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
      <div class="row wrap" style="margin-bottom:14px">
        <span class="chip green">${icon('coin', 13)} Оплата бонусами: ${fmtMoney(payment.bonusPaid || 0)}</span>
        <span class="chip">${icon('wallet', 13)} Баланс бонусов: ${fmtMoney(payment.bonusBalance || 0)}</span>
        ${data.client.programTitle ? `<span class="chip cyan">${esc(data.client.programTitle)}</span>` : ''}
      </div>
      ${s ? `
        <div class="card card-pad" style="background:rgba(255,255,255,.02)">
          <div class="row wrap" style="margin-bottom:10px"><span class="chip cyan">${esc(s.segmentLabel || s.segment || '')}</span>${recommendations}</div>
          ${businessAnalysisHtml(s.businessAnalysis)}
          ${businessTaskHtml(s.businessTask)}
          ${s.personalAssignments?.length ? `<div class="tiny muted" style="margin-top:12px">Бизнес-задач по модулям: ${s.personalAssignments.length}</div>` : ''}
        </div>` : `<div class="lesson-note"><div class="t">Анкета не заполнена</div><div class="x">Клиент привязан к студенту, но анкета поступления ещё не заполнена.</div></div>`}
      <div class="modal-foot"><button class="btn btn-primary" data-close>Закрыть</button></div>`, { wide: true });
  } catch (err) { toast(err.message, 'error'); }
}

function clientModal(data, client, root, ctx) {
  const editing = !!client;
  const students = data.students || [];
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">${editing ? 'Клиент' : 'Новый клиент'}</div><div class="modal-sub">Карточка клиента в простой CRM</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <div class="form-grid">
      ${data.isAdmin ? (editing
        ? `<div class="field span-2"><label>Менеджер</label><input class="input" value="${esc(client.managerName || '—')}" disabled /></div>`
        : `<div class="field span-2"><label>Менеджер</label><select class="select" id="client-manager"><option value="">Без менеджера (администратор)</option>${(data.managers || []).map((m) => `<option value="${m.id}">${esc(m.name)} · ${esc(m.email)}</option>`).join('')}</select></div>`) : ''}
      <div class="field span-2"><label>Связанный студент</label><select class="select" id="client-user"><option value="">Без привязки к аккаунту</option>${students.map((s) => `<option value="${s.id}" data-name="${esc(s.name)}" data-company="${esc(s.company || '')}" data-email="${esc(s.email || '')}" data-phone="${esc(s.phone || '')}" ${client?.userId === s.id ? 'selected' : ''}>${esc(s.name)} · ${esc(s.email)}</option>`).join('')}</select></div>
      <div class="field span-2"><label>Программа клиента</label><select class="select" id="client-program"><option value="">Не выбрана</option>${(data.programs || []).map((p) => `<option value="${p.id}" ${client?.programId === p.id ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select></div>
      <div class="field"><label>Имя клиента *</label><input class="input" id="client-name" value="${esc(client?.name || '')}" /></div>
      <div class="field"><label>Компания</label><input class="input" id="client-company" value="${esc(client?.company || '')}" /></div>
      <div class="field"><label>Email</label><input class="input" id="client-email" value="${esc(client?.email || '')}" /></div>
      <div class="field"><label>Телефон</label><input class="input" id="client-phone" value="${esc(client?.phone || '')}" /></div>
      <div class="field"><label>Статус</label><select class="select" id="client-status">${Object.entries(CLIENT_STATUS).map(([key, [, label]]) => `<option value="${key}" ${(client?.status || 'lead') === key ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
      <div class="field"><label>Источник</label><input class="input" id="client-source" value="${esc(client?.source || '')}" placeholder="Сайт, рекомендация, мероприятие" /></div>
      <div class="field span-2"><label>Заметки</label><textarea class="textarea" id="client-notes" rows="3">${esc(client?.notes || '')}</textarea></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="client-save">${editing ? 'Сохранить' : 'Добавить клиента'}</button></div>`, { wide: true });
  const userSelect = el.querySelector('#client-user');
  userSelect.addEventListener('change', () => {
    if (!userSelect.value) return;
    const opt = userSelect.selectedOptions[0];
    for (const [field, attr] of [['#client-name', 'name'], ['#client-company', 'company'], ['#client-email', 'email'], ['#client-phone', 'phone']]) {
      const target = el.querySelector(field);
      if (!target.value) target.value = opt.dataset[attr] || '';
    }
  });
  el.querySelector('#client-save').addEventListener('click', async () => {
    const payload = {
      userId: userSelect.value || null,
      managerId: el.querySelector('#client-manager')?.value || undefined,
      programId: el.querySelector('#client-program').value || null,
      name: el.querySelector('#client-name').value.trim(),
      company: el.querySelector('#client-company').value.trim(),
      email: el.querySelector('#client-email').value.trim(),
      phone: el.querySelector('#client-phone').value.trim(),
      status: el.querySelector('#client-status').value,
      source: el.querySelector('#client-source').value.trim(),
      notes: el.querySelector('#client-notes').value.trim()
    };
    try {
      if (editing) await patch(`/api/manager/clients/${client.id}`, payload);
      else await post('/api/manager/clients', payload);
      close();
      toast(editing ? 'Клиент сохранён' : 'Клиент добавлен', 'success');
      await render(root, ctx);
    } catch (err) { toast(err.message, 'error'); }
  });
}

function uploadDocumentModal(data, type, root, ctx) {
  const contracts = data.documents.filter((doc) => doc.type === 'contract');
  const isSpec = type === 'specification';
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">${isSpec ? 'Загрузить спецификацию' : 'Загрузить договор'}</div><div class="modal-sub">Файл PDF, DOC или DOCX</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <div class="form-grid">
      <div class="field span-2"><label>Клиент *</label><select class="select" id="doc-client">${data.clients.map((c) => `<option value="${c.id}">${esc(c.name)}${c.company ? ' · ' + esc(c.company) : ''}</option>`).join('')}</select></div>
      ${isSpec ? `<div class="field span-2"><label>Договор *</label><select class="select" id="doc-parent">${contracts.length ? contracts.map((c) => `<option value="${c.id}">${esc(c.number)} — ${esc(c.title)} · ${esc(c.clientName)}</option>`).join('') : '<option value="">Сначала загрузите договор</option>'}</select></div>` : ''}
      <div class="field"><label>Название</label><input class="input" id="doc-title" placeholder="Можно оставить пустым" /></div>
      <div class="field"><label>Номер</label><input class="input" id="doc-number" placeholder="Сгенерируется автоматически" /></div>
      <div class="field span-2"><label>Файл *</label><input class="input" type="file" id="doc-file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" /></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="doc-upload">${icon('upload', 14)} Загрузить</button></div>`, { wide: true });
  el.querySelector('#doc-upload').addEventListener('click', async () => {
    const file = el.querySelector('#doc-file').files?.[0];
    if (!file) return toast('Выберите файл', 'error');
    const btn = el.querySelector('#doc-upload');
    btn.setAttribute('aria-busy', 'true');
    try {
      const params = new URLSearchParams({
        clientId: el.querySelector('#doc-client').value,
        type,
        parentId: isSpec ? el.querySelector('#doc-parent')?.value || '' : '',
        title: el.querySelector('#doc-title').value.trim(),
        number: el.querySelector('#doc-number').value.trim()
      });
      const res = await fetch(`/api/manager/documents?${params.toString()}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': file.type || 'application/pdf' },
        body: file
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || 'Не удалось загрузить документ');
      close();
      toast(isSpec ? 'Спецификация загружена' : 'Договор загружен', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
}

function invoiceModal(data, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">Выставить счёт</div><div class="modal-sub">Счёт клиенту по договору или программе</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <div class="form-grid">
      <div class="field span-2"><label>Клиент *</label><select class="select" id="invoice-client">${data.clients.map((c) => `<option value="${c.id}">${esc(c.name)}${c.company ? ' · ' + esc(c.company) : ''}</option>`).join('')}</select></div>
      <div class="field"><label>Номер</label><input class="input" id="invoice-number" placeholder="Сгенерируется автоматически" /></div>
      <div class="field"><label>Сумма, ₽ *</label><input class="input" id="invoice-amount" type="number" min="1" step="1" placeholder="0" /></div>
      <div class="field"><label>Оплатить до</label><input class="input" id="invoice-due" type="date" /></div>
      <div class="field"><label>Название</label><input class="input" id="invoice-title" placeholder="Например, оплата программы MBA" /></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" id="invoice-save">${icon('receipt', 14)} Выставить счёт</button></div>`, { wide: true });
  el.querySelector('#invoice-save').addEventListener('click', async () => {
    try {
      await post('/api/manager/invoices', {
        clientId: el.querySelector('#invoice-client').value,
        number: el.querySelector('#invoice-number').value.trim(),
        amount: el.querySelector('#invoice-amount').value,
        dueDate: el.querySelector('#invoice-due').value,
        title: el.querySelector('#invoice-title').value.trim()
      });
      close();
      toast('Счёт выставлен', 'success');
      await render(root, ctx);
    } catch (err) { toast(err.message, 'error'); }
  });
}

function signedViewModal(data, docId) {
  const doc = data.documents.find((item) => item.id === docId);
  if (!doc) return;
  const signature = doc.signatureFileUrl || data.profile?.signatureFileUrl;
  const stamp = doc.stampFileUrl || data.profile?.stampFileUrl;
  openModal(`<div class="modal-head"><div><div class="modal-title">Подписанный документ</div><div class="modal-sub">${esc(doc.typeLabel)} № ${esc(doc.number)}</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <div class="card card-pad" style="background:rgba(255,255,255,.02)">
      <div class="between"><div><div style="font-weight:700">${esc(doc.title)}</div><div class="small muted" style="margin-top:4px">${esc(doc.clientName)}${doc.amount ? ` · ${fmtMoney(doc.amount)}` : ''}</div></div>${fileLink(doc.fileUrl)}</div>
      <div class="divider"></div>
      <div class="row" style="justify-content:space-between;align-items:flex-end;gap:18px;flex-wrap:wrap">
        <div><div class="tiny muted">Подпись руководителя</div>${signature ? `<img src="${esc(signature)}" alt="Подпись" style="max-height:70px;max-width:220px;object-fit:contain;margin-top:8px" />` : '<div class="tiny muted" style="margin-top:8px">нет файла</div>'}</div>
        <div><div class="tiny muted">Печать</div>${stamp ? `<img src="${esc(stamp)}" alt="Печать" style="max-height:100px;max-width:140px;object-fit:contain;margin-top:8px" />` : '<div class="tiny muted" style="margin-top:8px">нет файла</div>'}</div>
        <div class="tiny muted">Подписано: ${doc.signedAt ? fmtDate(doc.signedAt) : '—'}</div>
      </div>
    </div>
    <div class="modal-foot"><button class="btn btn-primary" data-close>Закрыть</button></div>`, { wide: true });
}

function signModal(data, docId, root, ctx) {
  const doc = data.documents.find((item) => item.id === docId);
  if (!doc) return;
  const profile = data.profile || {};
  const ready = profile.signatureFileUrl && profile.stampFileUrl;
  const { el, close } = openModal(`<div class="modal-head"><div><div class="modal-title">Подписать документ</div><div class="modal-sub">${esc(doc.typeLabel)} № ${esc(doc.number)}</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
    <div class="card card-pad" style="background:rgba(255,255,255,.02)">
      <div class="between"><div><div style="font-weight:700">${esc(doc.title)}</div><div class="small muted" style="margin-top:4px">${esc(doc.clientName)}${doc.amount ? ` · ${fmtMoney(doc.amount)}` : ''}</div></div>${fileLink(doc.fileUrl)}</div>
      ${ready ? `<div class="divider"></div><div class="row" style="justify-content:space-between;align-items:flex-end;gap:18px;flex-wrap:wrap"><div><div class="tiny muted">Подпись руководителя</div><img src="${esc(profile.signatureFileUrl)}" alt="Подпись" style="max-height:70px;max-width:220px;object-fit:contain;margin-top:8px" /></div><div><div class="tiny muted">Печать</div><img src="${esc(profile.stampFileUrl)}" alt="Печать" style="max-height:100px;max-width:140px;object-fit:contain;margin-top:8px" /></div></div>` : `<div class="lesson-note" style="margin-top:14px"><div class="t">Нужны подпись и печать</div><div class="x">Загрузите подпись руководителя и печать в разделе «Подпись и печать».</div></div>`}
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Отмена</button>${ready ? `<button class="btn btn-primary" id="sign-confirm">${icon('edit', 14)} Подписать</button>` : `<a class="btn btn-primary" href="#/manager?tab=signature" data-close>Перейти к подписи</a>`}</div>`, { wide: true });
  el.querySelector('#sign-confirm')?.addEventListener('click', async () => {
    try {
      await post(`/api/manager/documents/${doc.id}/sign`, {});
      close();
      toast('Документ подписан', 'success');
      await render(root, ctx);
    } catch (err) { toast(err.message, 'error'); }
  });
}
