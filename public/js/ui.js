const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
  'book-open': '<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2Z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7Z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 12h.01"/>',
  trophy: '<path d="M6 4h12v3a6 6 0 0 1-12 0V4Z"/><path d="M6 6H4a2 2 0 0 0 2 4"/><path d="M18 6h2a2 2 0 0 1-2 4"/><path d="M12 13v5M8 21h8"/>',
  medal: '<circle cx="12" cy="9" r="5"/><path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.8-.9L3 21l1.9-5a8.4 8.4 0 0 1-1-4 8.4 8.4 0 0 1 8.4-8.4h.7a8.4 8.4 0 0 1 8 8Z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  heading: '<path d="M6 4v16M18 4v16M6 12h12"/>',
  quote: '<path d="M9 11H4a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8a5 5 0 0 1-5 5"/><path d="M20 11h-5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8a5 5 0 0 1-5 5"/>',
  clipboard: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9z"/><path d="M9 12h6M9 16h4"/>',
  play: '<path d="m7 4 13 8-13 8V4Z"/>',
  pause: '<path d="M8 4v16M16 4v16"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/>',
  'map-pin': '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  briefcase: '<rect x="2.5" y="7" width="19" height="13" rx="2"/><path d="M8 7V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V7M2.5 12h19"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  'x-circle': '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M12 22c4 0 7-2.9 7-6.7 0-2.4-1.2-4.4-2.6-6C15 7.7 13.8 5.4 14 2c-3.3 1.5-6 5-6 8.6 0 1 .2 2 .6 2.8C7.2 13 6 14.4 6 16.2 6 19.4 8.7 22 12 22Z"/><path d="M12 18a2.5 2.5 0 0 0 2.5-2.5c0-1.4-1.3-2.6-2.5-4.5-1.2 1.9-2.5 3.1-2.5 4.5A2.5 2.5 0 0 0 12 18Z"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M15 9.5c0-1.4-1.3-2-3-2s-3 .8-3 2 1.3 1.8 3 2 3 .9 3 2.2-1.3 2-3 2-3-.7-3-2"/>',
  document: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9L19 15Z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/>',
  paperclip: '<path d="m21 11.5-8.8 8.8a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 6 10-6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.4 2.1L8.1 10a16 16 0 0 0 6 6l1.2-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3Z"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.4L3 16"/><path d="M3 21v-5h5"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6M10 14 21 3"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1L12 2Z"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="m8.2 13.2-1.7 8.3L12 19l5.5 2.5-1.7-8.3"/>',
  certificate: '<path d="M4 3h16v12H4z"/><path d="M8 7h8M8 11h5"/><circle cx="16.5" cy="16.5" r="3.5"/><path d="m14.5 19.5-1 3 3-1.5 3 1.5-1-3"/>',
  'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
  'arrow-left': '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  video: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 1 1 5.4 1.8c-.9 1-1.5 1.4-1.5 2.7M12 17h.01"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"/><path d="M22 9v6"/>',
  receipt: '<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2V2l-3 2-3-2-3 2-3-2-3 2Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  'credit-card': '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  planet: '<circle cx="12" cy="12" r="7"/><path d="M5 15c-2.5 1.4-4 3-3.4 3.8.8 1.2 5.6-.8 10.7-4.4s8.7-7.4 7.9-8.6c-.5-.8-2.3-.6-4.6.2"/>',
  orbit: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-28 12 12)"/><circle cx="19" cy="6" r="1.5" fill="currentColor" stroke="none"/>',
  rocket: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2 0-2.8a2 2 0 0 0-3-.2Z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.9A12.7 12.7 0 0 1 21 3c0 3.2-1.5 7.5-5 9.9a22 22 0 0 1-4 2.1Z"/><path d="M9 12H4s.5-2.8 2-4c1.7-1.3 5 0 5 0M12 15v5s2.8-.5 4-2c1.3-1.7 0-5 0-5"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10Z"/><path d="M9 22V12h6v10"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'
};

export function icon(name, size = 20, cls = '') {
  return `<svg class="i ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.sparkles}</svg>`;
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function fmtMoney(value) {
  return `${new Intl.NumberFormat('ru-RU').format(Math.round(Number(value) || 0))} ₡`;
}

export function fmtNum(value) {
  return new Intl.NumberFormat('ru-RU').format(Number(value) || 0);
}

export function fmtDate(iso, opts = {}) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: opts.short ? 'short' : 'long', ...(opts.year ? { year: 'numeric' } : {}) });
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
}

export function fmtTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} ${plural(min, ['минуту', 'минуты', 'минут'])} назад`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} ${plural(h, ['час', 'часа', 'часов'])} назад`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} ${plural(d, ['день', 'дня', 'дней'])} назад`;
  return fmtDate(iso);
}

export function plural(n, forms) {
  const abs = Math.abs(Number(n)) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'IC';
}

export function avatarHtml(name, hue = 265, size = 'md') {
  return `<div class="avatar ${size}" style="--hue:${Number(hue) || 265}">${esc(initials(name))}</div>`;
}

export function roleName(role) {
  return { student: 'Студент', teacher: 'Преподаватель', expert: 'Эксперт', manager: 'Менеджер', admin: 'Администратор', superadmin: 'Суперадмин' }[role] || role;
}

export function kindLabel(kind) {
  return {
    video: 'Видеолекция',
    text: 'Урок',
    test: 'Тест',
    assignment: 'Задание',
    webinar: 'Вебинар',
    file: 'Материал'
  }[kind] || 'Урок';
}

export function kindIcon(kind) {
  return { video: 'play', text: 'book-open', test: 'target', assignment: 'edit', webinar: 'video', file: 'document' }[kind] || 'book-open';
}

export function progressRing(percent, size = 92, color = '#8b5cf6', label = '') {
  const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const stroke = Math.max(6, Math.round(size / 11));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" stroke-linecap="round"
        style="filter:drop-shadow(0 0 6px ${color}88); transition:stroke-dashoffset .7s ease"/>
    </svg>
    <div class="ring-label"><div class="ring-value">${pct}%</div><div class="ring-sub">${esc(label || 'прогресс')}</div></div>
  </div>`;
}

export function courseIcon(name, color = '#8b5cf6', size = '') {
  return `<div class="course-icon ${size}" style="--c:${color}">${icon(name || 'book-open', size === 'sm' ? 17 : 20)}</div>`;
}

export function statusChip(status) {
  if (status === 'completed') return '<span class="chip green">Завершён</span>';
  if (status === 'active') return '<span class="chip violet">В процессе</span>';
  if (status === 'pending') return '<span class="chip gold">На проверке</span>';
  if (status === 'graded') return '<span class="chip green">Проверено</span>';
  if (status === 'revision') return '<span class="chip red">На доработке</span>';
  if (status === 'signed') return '<span class="chip green">Подписан</span>';
  if (status === 'blocked') return '<span class="chip red">Заблокирован</span>';
  if (status === 'published') return '<span class="chip green">Опубликован</span>';
  if (status === 'draft') return '<span class="chip">Черновик</span>';
  if (status === 'archived') return '<span class="chip red">Архив</span>';
  return `<span class="chip">${esc(status)}</span>`;
}

export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<div class="ti">${icon(type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info', 15)}</div><div>${esc(message)}</div>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all .25s';
    setTimeout(() => el.remove(), 260);
  }, 4200);
}

let modalCloser = null;
export function openModal(html, { wide = false } = {}) {
  closeModal();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `<div class="modal ${wide ? 'wide' : ''}">${html}</div>`;
  document.getElementById('modal-root').appendChild(backdrop);
  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    modalCloser = null;
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('[data-close]')) close();
  });
  modalCloser = close;
  return { el: backdrop.querySelector('.modal'), close };
}

export function closeModal() {
  if (modalCloser) modalCloser();
}

export function confirmDialog({ title, text, confirmText = 'Подтвердить', danger = false }) {
  return new Promise((resolve) => {
    const { el, close } = openModal(`<div class="modal-head">
        <div><div class="modal-title">${esc(title)}</div><div class="modal-sub">${esc(text)}</div></div>
        <button class="icon-btn" data-close>${icon('close', 18)}</button>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" data-cancel>Отмена</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmText)}</button>
      </div>`);
    el.querySelector('[data-cancel]').onclick = () => { close(); resolve(false); };
    el.querySelector('[data-ok]').onclick = () => { close(); resolve(true); };
  });
}

export function emptyState(iconName, title, text = '') {
  return `<div class="empty">${icon(iconName, 30)}<div class="h3" style="margin-bottom:6px">${esc(title)}</div><div class="small">${esc(text)}</div></div>`;
}

export function spinnerBlock() {
  return `<div class="loading"><div class="spinner"></div><div class="small">Загружаем данные…</div></div>`;
}

export function barChart(activity) {
  const max = Math.max(1, ...activity.map((a) => a.count));
  return `<div class="activity-chart">${activity
    .map(
      (a) => `<div class="activity-col">
        <div class="activity-bar ${a.count ? '' : 'zero'}" style="height:${a.count ? Math.max(8, (a.count / max) * 100) : 4}%">
          <span class="pop">${a.count}</span>
        </div>
        <div class="activity-lbl">${esc(a.label)}</div>
      </div>`
    )
    .join('')}</div>`;
}

export function dateParts(iso) {
  const d = new Date(iso);
  return { day: d.toLocaleDateString('ru-RU', { day: 'numeric' }), month: d.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '') };
}

export function qs(sel, root = document) {
  return root.querySelector(sel);
}
export function qsa(sel, root = document) {
  return [...root.querySelectorAll(sel)];
}

export function businessTaskHtml(task) {
  if (!task) return '';
  const given = Array.isArray(task.given) ? task.given : (task.given ? [task.given] : []);
  return `<div class="business-task">
    <div class="task-block">
      <div class="task-label">${icon('clipboard', 13)} Дано</div>
      ${given.map((item) => `<p class="task-text">${esc(item)}</p>`).join('')}
    </div>
    ${task.problem ? `<div class="task-block task-problem">
      <div class="task-label">${icon('alert', 13)} Проблема</div>
      <p class="task-text">${esc(task.problem)}</p>
    </div>` : ''}
    ${task.task ? `<div class="task-block task-goal">
      <div class="task-label">${icon('target', 13)} Задача</div>
      <p class="task-text">${esc(task.task)}</p>
    </div>` : ''}
  </div>`;
}

export function businessAnalysisHtml(analysis) {
  if (!analysis) return '';
  const list = (items, cls) => `<ul class="analysis-list ${cls}">${(items || []).map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`;
  return `<div class="business-analysis">
    <p class="analysis-summary">${esc(analysis.summary || '')}</p>
    <div class="analysis-grid">
      <div class="analysis-col analysis-strengths">
        <div class="task-label">${icon('check-circle', 13)} Сильные стороны</div>
        ${list(analysis.strengths, 'strengths')}
      </div>
      <div class="analysis-col analysis-risks">
        <div class="task-label">${icon('alert', 13)} Зоны риска</div>
        ${list(analysis.risks, 'risks')}
      </div>
      <div class="analysis-col analysis-priorities">
        <div class="task-label">${icon('target', 13)} Приоритеты</div>
        ${list(analysis.priorities, 'priorities')}
      </div>
    </div>
    ${analysis.note ? `<div class="tiny muted analysis-note">${esc(analysis.note)}</div>` : ''}
  </div>`;
}
