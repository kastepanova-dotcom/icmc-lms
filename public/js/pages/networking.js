import { get, post } from '../api.js';
import { avatarHtml, esc, fmtDate, icon, openModal, qs, qsa, roleName, toast } from '../ui.js';

const state = { viewer: null, cards: [], matches: [], stats: { remaining: 0, matches: 0, likesReceived: 0 }, filter: 'all', tab: 'cards', busy: false };
const plural = (n, forms) => forms[n % 100 >= 11 && n % 100 <= 14 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2];

export async function render(root, ctx) {
  ctx?.setTitle('Бизнес-карточки', 'Нетворкинг');
  state.tab = ctx.query.get('tab') === 'matches' ? 'matches' : 'cards';
  state.filter = ['all', 'students', 'teachers', 'experts'].includes(ctx.query.get('role')) ? ctx.query.get('role') : 'all';
  await load();
  root.innerHTML = `
    <div class="networking-page">
      <div class="page-head">
        <div>
          <div class="eyebrow">ICMC Network</div>
          <div class="h1" style="margin-top:8px">Бизнес-карточки</div>
          <div class="sub">Знакомьтесь с предпринимателями, руководителями и преподавателями школы. Взаимная симпатия открывает личный чат.</div>
        </div>
        <div class="row wrap" style="gap:8px">
          <span class="chip">${icon('users', 13)} ${state.stats.remaining} ${plural(state.stats.remaining, ['анкета', 'анкеты', 'анкет'])}</span>
          <span class="chip gold">${icon('heart', 13)} ${state.stats.matches} ${plural(state.stats.matches, ['мэтч', 'мэтча', 'мэтчей'])}</span>
        </div>
      </div>

      <div class="nc-topline">
        <div class="nc-tabs">
          <button class="nc-tab ${state.tab === 'cards' ? 'active' : ''}" data-tab="cards">${icon('layers', 15)} Анкеты <span class="nc-count">${state.stats.remaining}</span></button>
          <button class="nc-tab ${state.tab === 'matches' ? 'active' : ''}" data-tab="matches">${icon('heart', 15)} Мэтчи <span class="nc-count">${state.matches.length}</span></button>
        </div>
        <div class="nc-filters ${state.tab === 'matches' ? 'hidden' : ''}" id="nc-filters">
          <button class="nc-filter ${state.filter === 'all' ? 'active' : ''}" data-filter="all">Все</button>
          <button class="nc-filter ${state.filter === 'students' ? 'active' : ''}" data-filter="students">Студенты</button>
          <button class="nc-filter ${state.filter === 'teachers' ? 'active' : ''}" data-filter="teachers">Преподаватели</button>
          <button class="nc-filter ${state.filter === 'experts' ? 'active' : ''}" data-filter="experts">Эксперты</button>
        </div>
      </div>

      <div id="nc-cards" class="${state.tab === 'cards' ? '' : 'hidden'}">
        <div class="nc-layout">
          <div class="nc-stage-wrap">
            <div class="nc-stage" id="nc-stage"></div>
            <div class="nc-actions" id="nc-actions"></div>
            <div class="nc-hint">${icon('arrow-left', 12)} ${icon('arrow-right', 12)} стрелки или перетащите карточку</div>
          </div>
          <aside class="nc-side">
            <div class="nc-side-card">
              <div class="eyebrow">Как это работает</div>
              <div class="nc-steps">
                <div><b>1</b><span>Смотрите бизнес-профили участников.</span></div>
                <div><b>2</b><span>Свайпайте влево, чтобы пропустить, вправо — чтобы проявить интерес.</span></div>
                <div><b>3</b><span>При взаимной симпатии открывается чат и мэтч.</span></div>
              </div>
            </div>
            <div class="nc-side-card nc-side-stat">
              <div class="eyebrow">Ваша активность</div>
              <div class="nc-big">${state.stats.likesReceived}<small> ${plural(state.stats.likesReceived, ['интерес', 'интереса', 'интересов'])}</small></div>
              <div class="small muted">Столько участников уже проявили интерес к вам. Свайпайте, чтобы найти взаимность.</div>
            </div>
          </aside>
        </div>
      </div>

      <div id="nc-matches" class="${state.tab === 'matches' ? '' : 'hidden'}">
        ${matchesHtml()}
      </div>
    </div>`;

  qsa('[data-tab]', root).forEach((btn) => btn.addEventListener('click', () => setTab(btn.dataset.tab, root)));
  qsa('[data-filter]', root).forEach((btn) => btn.addEventListener('click', () => setFilter(btn.dataset.filter, root)));
  qs('[data-refresh-network]', root)?.addEventListener('click', () => reload(root));
  qs('[data-empty-matches]', root)?.addEventListener('click', () => setTab('matches', root));
  renderDeck(root);
  bindKeys(root);
}

async function load() {
  const data = await get(`/api/networking?role=${state.filter}`);
  state.viewer = data.viewer || state.viewer;
  state.cards = data.cards || [];
  state.matches = data.matches || [];
  state.stats = data.stats || { remaining: 0, matches: 0, likesReceived: 0 };
}

async function reload(root) {
  try {
    await load();
    updateStats(root);
    renderDeck(root);
    qs('#nc-matches', root).innerHTML = matchesHtml();
    qs('[data-empty-matches]', root)?.addEventListener('click', () => setTab('matches', root));
  } catch (err) {
    toast(err.message, 'error');
  }
}

function updateStats(root) {
  const chips = root.querySelectorAll('.page-head .chip');
  if (chips[0]) chips[0].innerHTML = `${icon('users', 13)} ${state.stats.remaining} ${plural(state.stats.remaining, ['анкета', 'анкеты', 'анкет'])}`;
  if (chips[1]) chips[1].innerHTML = `${icon('heart', 13)} ${state.stats.matches} ${plural(state.stats.matches, ['мэтч', 'мэтча', 'мэтчей'])}`;
  const counts = root.querySelectorAll('.nc-count');
  if (counts[0]) counts[0].textContent = state.stats.remaining;
  if (counts[1]) counts[1].textContent = state.matches.length;
  const big = root.querySelector('.nc-big');
  if (big) big.innerHTML = `${state.stats.likesReceived}<small> ${plural(state.stats.likesReceived, ['интерес', 'интереса', 'интересов'])}</small>`;
}

function setTab(tab, root) {
  state.tab = tab === 'matches' ? 'matches' : 'cards';
  qsa('.nc-tab', root).forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  qs('#nc-cards', root).classList.toggle('hidden', state.tab !== 'cards');
  qs('#nc-matches', root).classList.toggle('hidden', state.tab !== 'matches');
  qs('#nc-filters', root).classList.toggle('hidden', state.tab !== 'cards');
  const hash = `#/networking?tab=${state.tab}${state.filter !== 'all' ? `&role=${state.filter}` : ''}`;
  history.replaceState(null, '', hash);
}

async function setFilter(filter, root) {
  if (state.filter === filter) return;
  state.filter = filter;
  qsa('.nc-filter', root).forEach((b) => b.classList.toggle('active', b.dataset.filter === filter));
  try {
    await load();
    updateStats(root);
    renderDeck(root);
    history.replaceState(null, '', `#/networking?role=${filter}`);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function cardHtml(card, behind = false) {
  const level = card.level || { name: 'Курсант', color: '#a78bfa' };
  return `<article class="nc-card ${behind ? 'nc-card-behind' : ''}" ${behind ? '' : 'id="nc-top"'} style="--hue:${Number(card.avatarHue) || 265}">
    <div class="nc-cover">
      <div class="nc-cover-grid"></div>
      <div class="nc-cover-brand">ICMC NETWORK</div>
      <div class="nc-cover-role">${card.role === 'teacher' ? 'Преподаватель' : card.role === 'expert' ? 'Эксперт ICMC' : 'Участник программы'}</div>
      <div class="nc-avatar-wrap">${avatarHtml(card.name, card.avatarHue, 'xl')}</div>
      ${card.activeToday ? `<span class="nc-online">${icon('sparkles', 11)} активен сегодня</span>` : ''}
    </div>
    <div class="nc-body">
      <div class="between" style="align-items:flex-start;gap:10px">
        <div>
          <h2 class="nc-name">${esc(card.name)}</h2>
          <div class="nc-headline">${esc(card.position || roleName(card.role))}${card.company ? ` · ${esc(card.company)}` : ''}</div>
        </div>
        <span class="chip" style="border-color:${level.color}55;color:${level.color};flex:0 0 auto">${esc(level.name)}</span>
      </div>
      <div class="nc-meta">
        ${card.city ? `<span>${icon('map-pin', 13)} ${esc(card.city)}</span>` : ''}
        ${card.commonCourses ? `<span>${icon('sparkles', 13)} ${card.commonCourses} общих курсов</span>` : ''}
      </div>
      <div class="nc-bio">${esc(card.bio || 'Участник ICMC открыт к новым знакомствам и совместным проектам.')}</div>
      ${card.tags?.length ? `<div class="nc-tags">${card.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="nc-stats">
        <div><b>${card.coursesCount || 0}</b><span>${plural(card.coursesCount || 0, ['курс', 'курса', 'курсов'])}</span></div>
        <div><b>${card.certificates || 0}</b><span>${plural(card.certificates || 0, ['документ', 'документа', 'документов'])}</span></div>
        <div><b>${card.xp || 0}</b><span>XP</span></div>
      </div>
    </div>
    <div class="nc-stamp nc-stamp-like">НРАВИТСЯ</div>
    <div class="nc-stamp nc-stamp-skip">ПРОПУСТИТЬ</div>
  </article>`;
}

function renderDeck(root) {
  const stage = qs('#nc-stage', root);
  const actions = qs('#nc-actions', root);
  if (!stage) return;
  if (!state.cards.length) {
    stage.innerHTML = `<div class="nc-empty">
      <div class="nc-empty-icon">${icon('sparkles', 30)}</div>
      <div class="h2">Анкеты закончились</div>
      <div class="small muted" style="max-width:360px;margin:8px auto 0">Вы посмотрели все карточки в этом фильтре. Загляните в мэтчи или обновите колоду позже.</div>
      <div class="row" style="justify-content:center;gap:8px;margin-top:16px">
        <button class="btn btn-primary" data-refresh-network>${icon('refresh', 14)} Обновить</button>
        <button class="btn btn-ghost" data-empty-matches>${icon('heart', 14)} Мои мэтчи</button>
      </div>
    </div>`;
    actions.innerHTML = '';
    qs('[data-refresh-network]', root)?.addEventListener('click', () => reload(root));
    qs('[data-empty-matches]', root)?.addEventListener('click', () => setTab('matches', root));
    return;
  }
  const [top, next] = state.cards;
  stage.innerHTML = `${next ? cardHtml(next, true) : ''}${cardHtml(top)}`;
  actions.innerHTML = `<button class="nc-action nc-skip" data-swipe="skip" aria-label="Пропустить">${icon('close', 26)}</button>
    <button class="nc-action nc-like" data-swipe="like" aria-label="Нравится">${icon('heart', 26)}</button>`;
  qsa('[data-swipe]', root).forEach((btn) => btn.addEventListener('click', () => swipe(btn.dataset.swipe, root)));
  bindDrag(root);
}

function bindDrag(root) {
  const card = qs('#nc-top', root);
  if (!card) return;
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dy = 0;
  let dragging = false;
  const reset = () => {
    card.classList.remove('dragging');
    card.style.transform = '';
    card.querySelector('.nc-stamp-like').style.opacity = 0;
    card.querySelector('.nc-stamp-skip').style.opacity = 0;
  };
  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    dx = 0;
    dy = 0;
    card.classList.add('dragging');
    card.setPointerCapture?.(e.pointerId);
  });
  card.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - startX;
    dy = e.clientY - startY;
    card.style.transform = `translate(${dx}px, ${dy * 0.35}px) rotate(${dx / 22}deg)`;
    const like = card.querySelector('.nc-stamp-like');
    const skip = card.querySelector('.nc-stamp-skip');
    if (like) like.style.opacity = Math.min(1, Math.max(0, dx / 110));
    if (skip) skip.style.opacity = Math.min(1, Math.max(0, -dx / 110));
  });
  const finish = () => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove('dragging');
    if (dx > 95) return swipe('like', root);
    if (dx < -95) return swipe('skip', root);
    reset();
  };
  card.addEventListener('pointerup', finish);
  card.addEventListener('pointercancel', finish);
}

async function swipe(action, root) {
  if (state.busy || !state.cards.length) return;
  state.busy = true;
  const card = state.cards[0];
  const top = qs('#nc-top', root);
  if (top) {
    top.classList.add(action === 'like' ? 'fly-right' : 'fly-left');
    const stamp = top.querySelector(action === 'like' ? '.nc-stamp-like' : '.nc-stamp-skip');
    if (stamp) stamp.style.opacity = 1;
  }
  await new Promise((r) => setTimeout(r, 240));
  try {
    const result = await post('/api/networking/swipe', { targetId: card.id, action });
    state.cards.shift();
    if (result.match) {
      state.matches.unshift({
        ...result.match.user,
        chatId: result.match.chatId,
        matchId: result.match.id,
        matchedAt: result.match.matchedAt,
        lastMessage: null
      });
      state.stats.matches = state.matches.length;
      state.stats.likesReceived = Math.max(0, state.stats.likesReceived - 1);
      qs('#nc-matches', root).innerHTML = matchesHtml();
      qs('[data-empty-matches]', root)?.addEventListener('click', () => setTab('matches', root));
      showMatch(result.match);
    }
    state.stats.remaining = Math.max(0, state.stats.remaining - 1);
    updateStats(root);
    renderDeck(root);
  } catch (err) {
    if (err.message.includes('уже просмотрена')) {
      state.cards.shift();
      renderDeck(root);
    } else {
      toast(err.message, 'error');
      if (top) top.classList.remove('fly-left', 'fly-right');
    }
  } finally {
    state.busy = false;
  }
}

function showMatch(match) {
  const person = match.user;
  const { el, close } = openModal(`<div class="nc-match">
    <div class="nc-match-glow"></div>
    <div class="eyebrow">Взаимная симпатия</div>
    <div class="nc-match-title">Это мэтч!</div>
    <div class="nc-match-avatars">${avatarHtml(state.viewer?.name || 'Вы', state.viewer?.avatarHue || 268, 'lg')}<span>${icon('heart', 20)}</span>${avatarHtml(person.name, person.avatarHue, 'lg')}</div>
    <div class="h2" style="margin-top:8px">${esc(person.name)}</div>
    <div class="small muted">${esc(person.position || '')}${person.company ? ' · ' + esc(person.company) : ''}</div>
    <div class="nc-match-note">Теперь вы можете написать друг другу. Начните с общего курса или бизнес-задачи.</div>
    <div class="modal-foot" style="justify-content:center">
      <button class="btn btn-ghost" data-close>Остаться в карточках</button>
      <a class="btn btn-primary" href="#/chats/${match.chatId}" id="nc-go-chat">${icon('chat', 15)} Написать</a>
    </div>
  </div>`);
  el.querySelector('#nc-go-chat').addEventListener('click', close);
}

function matchesHtml() {
  if (!state.matches.length) {
    return `<div class="nc-empty nc-matches-empty">
      <div class="nc-empty-icon">${icon('heart', 28)}</div>
      <div class="h2">Пока нет мэтчей</div>
      <div class="small muted" style="max-width:380px;margin:8px auto 0">Свайпните вправо понравившегося участника. Если симпатия взаимна, здесь появится чат.</div>
      <button class="btn btn-primary" style="margin-top:16px" data-empty-matches>${icon('layers', 14)} Смотреть анкеты</button>
    </div>`;
  }
  return `<div class="nc-match-grid">${state.matches
    .map(
      (m) => `<article class="nc-match-card">
        <div class="nc-match-cover" style="--hue:${Number(m.avatarHue) || 265}">${avatarHtml(m.name, m.avatarHue, 'lg')}<span class="nc-match-chip">${icon('heart', 11)} мэтч</span></div>
        <div class="nc-match-body">
          <div class="h3">${esc(m.name)}</div>
          <div class="small muted truncate">${esc(m.position || '')}${m.company ? ' · ' + esc(m.company) : ''}</div>
          <div class="nc-match-last">${m.lastMessage ? esc(m.lastMessage.text) : 'Вы совпали — напишите первым.'}</div>
          <div class="between" style="margin-top:12px">
            <span class="tiny muted">${fmtDate(m.matchedAt)}</span>
            <a class="btn btn-sm btn-primary" href="#/chats/${m.chatId}">${icon('chat', 13)} Написать</a>
          </div>
        </div>
      </article>`
    )
    .join('')}</div>`;
}

let keysBound = false;
function bindKeys(root) {
  if (keysBound) return;
  keysBound = true;
  document.addEventListener('keydown', (e) => {
    const pageRoot = document.querySelector('.networking-page');
    if (!pageRoot || state.tab !== 'cards') return;
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      swipe('like', pageRoot);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      swipe('skip', pageRoot);
    }
  });
}
