import { get, post } from '../api.js';
import { emptyState, esc, fmtDate, icon, openModal, qs, qsa, toast } from '../ui.js';

export async function render(root, ctx) {
  const data = await get('/api/expert');
  const tab = ctx.query.get('tab') === 'review' ? 'review' : 'overview';
  ctx?.setTitle('Кабинет эксперта', 'Экспертиза');
  const { stats } = data;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">ICMC Expert Council</div>
        <div class="h1" style="margin-top:8px">Кабинет эксперта</div>
        <div class="sub">Проверяйте проекты студентов и делитесь экспертизой в закреплённых курсах.</div>
      </div>
      <span class="chip gold">${icon('sparkles', 13)} Эксперт</span>
    </div>

    <div class="kpi-grid" style="margin-top:20px">
      <div class="kpi"><div class="kpi-icon violet">${icon('book-open', 18)}</div><div><div class="kpi-label">Курсы</div><div class="kpi-value">${stats.courses}</div></div></div>
      <div class="kpi"><div class="kpi-icon cyan">${icon('users', 18)}</div><div><div class="kpi-label">Студенты</div><div class="kpi-value">${stats.students}</div></div></div>
      <div class="kpi"><div class="kpi-icon gold">${icon('check-circle', 18)}</div><div><div class="kpi-label">На проверке</div><div class="kpi-value">${stats.pending}</div></div></div>
      <div class="kpi"><div class="kpi-icon green">${icon('star', 18)}</div><div><div class="kpi-label">Проверено</div><div class="kpi-value">${stats.reviewed}</div></div></div>
    </div>

    <div class="nc-tabs" style="margin-top:22px;width:max-content">
      <button class="nc-tab ${tab === 'overview' ? 'active' : ''}" data-expert-tab="overview">${icon('grid', 14)} Обзор</button>
      <button class="nc-tab ${tab === 'review' ? 'active' : ''}" data-expert-tab="review">${icon('check-circle', 14)} Проверка работ <span class="nc-count">${stats.pending}</span></button>
    </div>

    <div id="expert-overview" class="${tab === 'overview' ? '' : 'hidden'}" style="margin-top:20px">
      <div class="dash-grid" style="grid-template-columns:1.35fr .8fr">
        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-head"><div><div class="card-title">${icon('book-open', 18)} Мои курсы</div><div class="card-sub">Закреплённые курсы и очередь проверки</div></div></div>
            ${data.courses.length
              ? data.courses.map((c) => `<div class="expert-course-row">
                  <div class="expert-course-icon">${icon('book-open', 16)}</div>
                  <div class="grow" style="min-width:0"><a href="#/course/${esc(c.slug)}" style="font-weight:800">${esc(c.title)}</a><div class="tiny muted">${c.students} студентов · ${c.lessons} уроков</div></div>
                  ${c.pending ? `<span class="chip gold">${c.pending} на проверке</span>` : `<span class="chip green">${icon('check', 11)} проверено</span>`}
                </div>`).join('')
              : emptyState('book-open', 'Курсы не назначены', 'Администратор назначит вас экспертом курса.')}
          </div>

          <div class="card card-pad" style="margin-top:14px">
            <div class="card-head"><div><div class="card-title">${icon('calendar', 18)} Ближайшие события</div></div><a class="small muted" href="#/calendar">Календарь</a></div>
            ${data.upcoming.length
              ? data.upcoming.map((e) => `<div class="expert-event"><div class="expert-event-date">${fmtDate(e.start_at)}</div><div class="grow"><b>${esc(e.title)}</b><div class="tiny muted">${e.duration} мин · ${esc(e.type)}</div></div></div>`).join('')
              : '<div class="small muted">Событий пока нет.</div>'}
          </div>
        </div>

        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:12px">${icon('sparkles', 18)} Экспертиза</div>
            <div class="between" style="padding:8px 0"><span class="small muted">Средняя оценка</span><b>${stats.avgGrade || '—'}</b></div>
            <div class="between" style="padding:8px 0"><span class="small muted">Проверено работ</span><b>${stats.reviewed}</b></div>
            <div class="between" style="padding:8px 0"><span class="small muted">Студентов</span><b>${stats.students}</b></div>
            <div class="divider"></div>
            <div class="small muted" style="line-height:1.65">Оценка эксперта идёт в журнал курса и влияет на прогресс студента. Вы можете вернуть работу на доработку с комментарием.</div>
          </div>
          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:10px">${icon('users', 18)} Нетворкинг</div>
            <div class="small muted" style="line-height:1.65">Эксперты доступны в бизнес-карточках. Знакомьтесь со студентами и коллегами.</div>
            <a class="btn btn-ghost btn-sm btn-block" style="margin-top:12px" href="#/networking">${icon('users', 14)} Открыть карточки</a>
          </div>
        </div>
      </div>
    </div>

    <div id="expert-review" class="${tab === 'review' ? '' : 'hidden'}" style="margin-top:20px">
      <div class="card card-pad">
        <div class="card-head"><div><div class="card-title">${icon('clipboard', 18)} Работы на проверку</div><div class="card-sub">${data.pending.length} в очереди</div></div></div>
        ${data.pending.length
          ? data.pending.map((s) => `<div class="review-row">
              <div class="grow" style="min-width:0">
                <div class="row" style="gap:8px;flex-wrap:wrap"><b>${esc(s.student)}</b><span class="chip">${esc(s.course)}</span></div>
                <div class="small muted" style="margin-top:4px">${esc(s.lesson)} · ${fmtDate(s.createdAt)}</div>
                <div class="tiny muted truncate" style="margin-top:4px">${esc(s.text)}</div>
                ${s.files.length ? `<div class="tiny muted" style="margin-top:4px">${icon('paperclip', 11)} ${s.files.length} файл(а)</div>` : ''}
              </div>
              <button class="btn btn-primary btn-sm" data-expert-review="${s.id}">${icon('check', 12)} Проверить</button>
            </div>`).join('')
          : emptyState('check-circle', 'Очередь пуста', 'Все работы проверены. Новые появятся здесь.')}
      </div>
    </div>`;

  qsa('[data-expert-tab]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      qsa('[data-expert-tab]', root).forEach((b) => b.classList.toggle('active', b === btn));
      qs('#expert-overview', root).classList.toggle('hidden', btn.dataset.expertTab !== 'overview');
      qs('#expert-review', root).classList.toggle('hidden', btn.dataset.expertTab !== 'review');
      history.replaceState(null, '', `#/expert?tab=${btn.dataset.expertTab}`);
    });
  });
  qsa('[data-expert-review]', root).forEach((btn) => {
    const sub = data.pending.find((s) => s.id === Number(btn.dataset.expertReview));
    if (sub) btn.addEventListener('click', () => openReview(sub, root, ctx));
  });
}

function openReview(sub, root, ctx) {
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Проверка работы</div><div class="modal-sub">${esc(sub.student)} · ${esc(sub.course)}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="small muted" style="margin-bottom:6px">${esc(sub.lesson)} · ${fmtDate(sub.createdAt)}</div>
    <div class="work-text">${esc(sub.text)}</div>
    ${sub.files.length ? `<div class="lesson-attachments" style="margin-top:12px"><div class="tiny muted" style="margin-bottom:6px">Файлы работы</div>${sub.files.map((f) => `<a class="file-row" href="${esc(f.url)}" target="_blank" rel="noopener"><span class="file-icon">${icon('document', 16)}</span><span class="grow"><span class="file-name">${esc(f.name)}</span><span class="file-meta">${Math.max(1, Math.round(f.size / 1024))} КБ</span></span>${icon('download', 15)}</a>`).join('')}</div>` : ''}
    <div class="field" style="margin-top:14px"><label>Оценка</label><select class="select" id="expert-grade">${[5, 4, 3, 2].map((g) => `<option value="${g}">${g} — ${['', 'отлично', 'хорошо', 'удовлетворительно', 'нужна доработка'][g]}</option>`).join('')}</select></div>
    <div class="field" style="margin-top:10px"><label>Комментарий студенту</label><textarea class="textarea" id="expert-feedback" rows="4" placeholder="Что получилось, что улучшить…"></textarea></div>
    <div class="modal-foot">
      <button class="btn btn-ghost" id="expert-revision">${icon('refresh', 14)} На доработку</button>
      <button class="btn btn-primary" id="expert-grade-btn">${icon('check', 14)} Оценить</button>
    </div>`);
  const submit = async (action) => {
    try {
      await post(`/api/teacher/submissions/${sub.id}/review`, {
        action,
        grade: Number(el.querySelector('#expert-grade').value),
        feedback: el.querySelector('#expert-feedback').value
      });
      close();
      toast(action === 'revision' ? 'Работа возвращена на доработку' : 'Оценка выставлена', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  el.querySelector('#expert-grade-btn').addEventListener('click', () => submit('grade'));
  el.querySelector('#expert-revision').addEventListener('click', () => submit('revision'));
}
