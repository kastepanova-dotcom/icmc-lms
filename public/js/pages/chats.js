import { get, post } from '../api.js';
import { avatarHtml, esc, fmtDateTime, icon, qs, timeAgo, toast } from '../ui.js';

const TYPE_LABEL = { cohort: 'Чат потока', course: 'Чат курса', personal: 'Личный чат', teachers: 'Преподавательский чат' };

export async function render(root, ctx) {
  const data = await get('/api/chats');
  if (!data.items.length) {
    root.innerHTML = `<div class="card card-pad" style="max-width:540px;margin:60px auto;text-align:center">
      <div style="color:var(--violet);margin-bottom:12px">${icon('chat', 34)}</div>
      <div class="h2">Чатов пока нет</div>
      <p class="small muted" style="margin:8px 0 18px">Чат курса и поток появляются после записи на программу. Напишите куратору, чтобы задать вопрос.</p>
      <button class="btn btn-primary" id="new-chat">${icon('plus', 15)} Написать куратору</button>
    </div>`;
    qs('#new-chat', root)?.addEventListener('click', () => openNewChat(data.contacts || [], root, ctx));
    return;
  }

  let activeId = Number(ctx?.params?.[0]) || null;
  if (!activeId || !data.items.find((c) => c.id === activeId)) activeId = data.items[0].id;
  const active = data.items.find((c) => c.id === activeId);
  const messagesData = await get(`/api/chats/${activeId}/messages`);
  ctx?.setTitle('Чаты', active.title);

  root.innerHTML = `
  <div class="chat-layout">
    <aside class="chat-list">
      <div class="chat-list-head">
        <div class="between"><div class="h3">Чаты</div><button class="icon-btn" id="new-chat" aria-label="Новый чат">${icon('plus', 17)}</button></div>
        <div class="tiny muted" style="margin-top:4px">${data.unread} непрочитанных</div>
      </div>
      ${data.items.map((c) => `<div class="chat-item ${c.id === activeId ? 'active' : ''}" data-chat="${c.id}">
        <div class="avatar sm" style="--hue:${c.type === 'cohort' ? 265 : c.type === 'course' ? 190 : c.type === 'teachers' ? 45 : 325}">${icon(c.type === 'cohort' ? 'users' : c.type === 'course' ? 'book' : c.type === 'teachers' ? 'shield' : 'user', 14)}</div>
        <div class="grow" style="min-width:0">
          <div class="between"><div class="t truncate">${esc(c.title)}</div>${c.unread ? `<span class="unread">${c.unread}</span>` : ''}</div>
          <div class="m truncate">${c.lastMessage ? esc((c.lastSender ? c.lastSender + ': ' : '') + c.lastMessage) : TYPE_LABEL[c.type]}</div>
        </div>
        <div class="tiny muted" style="align-self:flex-start;margin-left:4px">${c.lastAt ? timeAgo(c.lastAt) : ''}</div>
      </div>`).join('')}
    </aside>

    <section class="chat-main">
      <header class="chat-main-head">
        <div class="avatar md" style="--hue:${active.type === 'cohort' ? 265 : active.type === 'course' ? 190 : 325}">${icon(active.type === 'cohort' ? 'users' : active.type === 'course' ? 'book' : 'user', 17)}</div>
        <div class="grow"><div class="h3">${esc(active.title)}</div><div class="tiny muted">${TYPE_LABEL[active.type]} · ${active.members.length} участников</div></div>
        <button class="icon-btn" id="chat-info" aria-label="Информация">${icon('info', 17)}</button>
      </header>
      <div class="chat-messages" id="chat-messages">
        ${messagesData.messages.length
          ? messagesData.messages.map((m) => `<div class="msg ${m.mine ? 'mine' : ''}">
              ${m.mine ? '' : avatarHtml(m.senderName, m.senderHue, 'sm')}
              <div><div class="bubble">${esc(m.text)}</div><div class="meta">${m.mine ? 'Вы' : esc(m.senderName)} · ${fmtDateTime(m.createdAt)}</div></div>
            </div>`).join('')
          : '<div class="chat-empty">Сообщений пока нет — начните разговор</div>'}
      </div>
      <form class="chat-input" id="chat-form">
        <textarea class="input" id="chat-text" rows="1" placeholder="Написать сообщение…" maxlength="4000"></textarea>
        <button class="btn btn-primary" type="submit" aria-label="Отправить">${icon('send', 17)}</button>
      </form>
    </section>
  </div>`;

  const messagesEl = qs('#chat-messages', root);
  messagesEl.scrollTop = messagesEl.scrollHeight;

  root.querySelectorAll('[data-chat]').forEach((el) => {
    el.addEventListener('click', () => {
      if (Number(el.dataset.chat) !== activeId) location.hash = `#/chats/${el.dataset.chat}`;
    });
  });

  const form = qs('#chat-form', root);
  const input = qs('#chat-text', root);
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(140, input.scrollHeight) + 'px';
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const btn = form.querySelector('button');
    btn.setAttribute('aria-busy', 'true');
    try {
      const res = await post(`/api/chats/${activeId}/messages`, { text });
      const m = res.message;
      messagesEl.insertAdjacentHTML(
        'beforeend',
        `<div class="msg mine"><div><div class="bubble">${esc(m.text)}</div><div class="meta">Вы · только что</div></div></div>`
      );
      messagesEl.scrollTop = messagesEl.scrollHeight;
      input.value = '';
      input.style.height = 'auto';
      btn.removeAttribute('aria-busy');
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });

  qs('#chat-info', root)?.addEventListener('click', () => {
    toast(`${active.members.map((m) => m.name).join(', ')}`, 'info');
  });
  qs('#new-chat', root)?.addEventListener('click', () => openNewChat(data.contacts || [], root, ctx));

  const timer = setInterval(async () => {
    if (!document.body.contains(root)) {
      clearInterval(timer);
      return;
    }
    try {
      const fresh = await get(`/api/chats/${activeId}/messages`);
      const last = fresh.messages[fresh.messages.length - 1];
      const rendered = messagesEl.querySelectorAll('.msg').length;
      if (fresh.messages.length > rendered) {
        for (const m of fresh.messages.slice(rendered)) {
          messagesEl.insertAdjacentHTML(
            'beforeend',
            `<div class="msg ${m.mine ? 'mine' : ''}">${m.mine ? '' : avatarHtml(m.senderName, m.senderHue, 'sm')}<div><div class="bubble">${esc(m.text)}</div><div class="meta">${m.mine ? 'Вы' : esc(m.senderName)} · ${fmtDateTime(m.createdAt)}</div></div></div>`
          );
        }
        messagesEl.scrollTop = messagesEl.scrollHeight;
      }
      if (last) {
        const fresh2 = await get('/api/chats');
        const item = fresh2.items.find((c) => c.id === activeId);
        if (item && item.unread) {
          const badge = root.querySelector(`[data-chat="${activeId}"] .unread`);
          if (badge) badge.textContent = item.unread;
        }
      }
    } catch {}
  }, 6000);
}

async function openNewChat(contacts, root, ctx) {
  if (!contacts.length) return toast('Куратор появится здесь после записи на программу', 'info');
  const { el, close } = await import('../ui.js').then(({ openModal }) =>
    openModal(`<div class="modal-head"><div><div class="modal-title">Новый чат</div><div class="modal-sub">Выберите куратора или преподавателя</div></div><button class="icon-btn" data-close>${icon('close', 18)}</button></div>
      <div class="demo-list">${contacts.map((c) => `<button class="demo-account" data-contact="${c.id}">${avatarHtml(c.name, c.avatar_hue, 'sm')}<span><b style="display:block">${esc(c.name)}</b><span class="tiny muted">${esc(c.position || 'Преподаватель')}</span></span><span class="role">${icon('chat', 14)}</span></button>`).join('')}</div>`, {})
  );
  el.querySelectorAll('[data-contact]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await post('/api/chats/personal', { userId: Number(btn.dataset.contact) });
        close();
        location.hash = `#/chats/${res.chatId}`;
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}
