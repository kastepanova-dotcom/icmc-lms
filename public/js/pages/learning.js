import { get } from '../api.js';
import { courseIcon, emptyState, esc, fmtDate, fmtMoney, icon, progressRing, statusChip } from '../ui.js';

export async function render(root, ctx) {
  const data = await get('/api/my');
  const { courses, programs } = data;
  const active = courses.filter((c) => c.status === 'active');
  const completed = courses.filter((c) => c.status === 'completed');
  const avg = active.length ? Math.round(active.reduce((s, c) => s + c.progress, 0) / active.length) : 0;
  ctx?.setTitle('Мои курсы', '');

  const row = (c) => `<div class="card" style="padding:18px">
    <div class="row" style="align-items:flex-start">
      ${courseIcon(c.icon, c.color)}
      <div class="grow" style="min-width:0">
        <div class="between" style="align-items:flex-start;gap:10px">
          <div style="min-width:0"><a href="#/learn/${c.slug}" class="h3 truncate">${esc(c.title)}</a><div class="tiny muted" style="margin-top:3px">${esc(c.category)} · ${c.lessonsDone}/${c.lessonsTotal} уроков</div></div>
          ${statusChip(c.status)}
        </div>
        <div class="progress" style="margin-top:12px"><i style="width:${c.progress}%"></i></div>
        <div class="between" style="margin-top:10px;gap:10px;flex-wrap:wrap">
          <span class="tiny muted">${c.status === 'completed' ? `Завершён ${c.completedAt ? fmtDate(c.completedAt) : ''} · оценка ${c.grade || '—'}/5` : c.nextLessonTitle ? `Далее: ${esc(c.nextLessonTitle)}` : 'Все уроки пройдены'}</span>
          <div class="row" style="gap:8px">
            ${c.pendingSubmissions ? `<span class="chip gold">${icon('clock', 11)} ${c.pendingSubmissions} на проверке</span>` : ''}
            ${c.status === 'active' && c.nextLessonId ? `<a class="btn btn-sm btn-primary" href="#/lesson/${c.nextLessonId}">Продолжить ${icon('arrow-right', 13)}</a>` : `<a class="btn btn-sm" href="#/learn/${c.slug}">Открыть</a>`}
          </div>
        </div>
      </div>
    </div>
  </div>`;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Личная образовательная галактика</div>
        <div class="h1" style="margin-top:8px">Мои курсы</div>
        <div class="sub">Все ваши программы, модули и сертификаты в одном месте. Прогресс синхронизируется автоматически.</div>
      </div>
      <a class="btn btn-primary" href="#/catalog">${icon('plus', 15)} Новый курс</a>
    </div>

    <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr)">
      <div class="kpi"><div class="k-icon">${icon('book-open', 17)}</div><div class="k-val">${active.length}</div><div class="k-lbl">${active.length === 1 ? 'активный курс' : 'активных курсов'}</div></div>
      <div class="kpi"><div class="k-icon">${icon('chart', 17)}</div><div class="k-val">${avg}%</div><div class="k-lbl">средний прогресс</div></div>
      <div class="kpi"><div class="k-icon">${icon('check-circle', 17)}</div><div class="k-val">${completed.length}</div><div class="k-lbl">завершённых курсов</div></div>
    </div>

    ${programs.length ? `<div class="stack" style="margin-bottom:24px">${programs.map((p) => `<div class="card program-card">
      <div class="between wrap">
        <div><div class="eyebrow">Программа MBA</div><div class="h2" style="margin-top:6px">${esc(p.title)}</div><div class="small muted" style="margin-top:4px">${statusChip(p.status)} ${p.grade ? `· итоговая оценка ${p.grade}/5` : ''}</div></div>
        <div class="center">${progressRing(p.progress, 96, '#f5c451')}</div>
      </div>
      <div class="progress gold" style="margin-top:14px"><i style="width:${p.progress}%"></i></div>
      <div class="between" style="margin-top:12px"><span class="tiny muted">Кэшбэк: ${fmtMoney(p.cashbackPaid)}</span><a class="btn btn-sm btn-gold" href="${p.status === 'completed' ? '#/documents' : '#/program/' + (p.slug || 'mba-digital-transformation')}">${p.status === 'completed' ? 'Диплом' : 'Продолжить'}</a></div>
    </div>`).join('')}</div>` : ''}

    <div class="section-head" style="margin-top:6px"><div class="section-title">${icon('play', 18)} В процессе <span class="count">${active.length}</span></div></div>
    ${active.length ? `<div class="stack">${active.map(row).join('')}</div>` : emptyState('compass', 'Нет активных курсов', 'Откройте каталог и выберите программу или модуль.')}

    ${completed.length ? `<div class="section-head"><div class="section-title">${icon('check-circle', 18)} Завершённые <span class="count">${completed.length}</span></div></div>
      <div class="stack">${completed.map(row).join('')}</div>` : ''}
  `;
}
