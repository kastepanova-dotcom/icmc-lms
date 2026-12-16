import { get } from '../api.js';
import { avatarHtml, barChart, courseIcon, esc, fmtDate, fmtDateTime, fmtMoney, fmtNum, icon, progressRing, qs, statusChip, timeAgo, plural } from '../ui.js';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 6) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

function badgeIcon(name) {
  const map = { play: 'play', planet: 'planet', hammer: 'settings', compass: 'compass', wallet: 'wallet', target: 'target', flame: 'flame', cap: 'cap', medal: 'medal', chat: 'chat', certificate: 'certificate', book: 'book' };
  return map[name] || 'award';
}

export async function render(root, ctx) {
  const [data, onboardingData] = await Promise.all([
    get('/api/dashboard'),
    get('/api/onboarding').catch(() => ({ survey: null }))
  ]);
  const { user, stats, courses, programs, continueCourse, activity, achievements, leaderboard, events } = data;
  const program = programs[0] || null;
  const activeCourses = courses.filter((c) => c.status === 'active');
  const completedProgram = programs.find((p) => p.status === 'completed') || null;
  const first = user.name.split(' ')[0];
  const dateLabel = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  ctx?.setTitle('Обзор', '');

  const programBlock = program
    ? `<div class="card program-card">
        <div class="between">
          <div>
            <div class="eyebrow">Флагманская программа</div>
            <div class="h2" style="margin-top:7px">${esc(program.title)}</div>
            <div class="small muted" style="margin-top:4px">${program.courses.filter((c) => c.status === 'completed').length} из ${program.courses.length} модулей завершено</div>
          </div>
          <div style="text-align:right">
            <div class="display" style="font-size:24px;color:var(--gold)">${program.grade ? program.grade + '/5' : '—'}</div>
            <div class="tiny muted">итоговая оценка</div>
          </div>
        </div>
        <div class="steps">
          ${program.courses.map((c) => `<div class="program-step ${c.status === 'completed' ? 'done' : c.status === 'active' ? 'active' : ''}" title="${esc(c.title)}"></div>`).join('')}
        </div>
        <div class="between small muted" style="margin-bottom:12px"><span>Прогресс ${program.progress}%</span><span>${program.status === 'completed' ? 'Программа завершена' : `До диплома осталось ${program.courses.filter((c) => c.status !== 'completed').length} ${plural(program.courses.filter((c) => c.status !== 'completed').length, ['модуль', 'модуля', 'модулей'])}`}</span></div>
        <div class="module-list">
          ${program.courses.slice(0, 5).map((c, i) => `<a class="module-row" href="${c.status === 'completed' ? '#/documents' : '#/learn/' + c.slug}">
            <span class="dot ${c.status === 'completed' ? 'done' : c.status === 'active' ? 'active' : ''}">${c.status === 'completed' ? icon('check', 11) : String(i + 1).padStart(2, '0')}</span>
            <span class="t grow truncate">${esc(c.title)}</span>
            <span class="m">${c.status === 'completed' ? 'завершён' : c.status === 'active' ? (c.progress || 0) + '%' : 'впереди'}</span>
          </a>`).join('')}
        </div>
        <div class="between" style="margin-top:14px">
          <a class="small muted" href="#/program/${program.slug || 'mba-digital-transformation'}">Вся программа →</a>
          ${program.status !== 'completed' ? `<a class="btn btn-gold btn-sm" href="#/learning">Продолжить программу ${icon('arrow-right', 14)}</a>` : `<a class="btn btn-sm" href="#/documents">${icon('certificate', 14)} Диплом</a>`}
        </div>
      </div>`
    : `<div class="card program-card">
        <div class="eyebrow">Следующий шаг</div>
        <div class="h2" style="margin:8px 0 8px">Программа MBA «Цифровая трансформация»</div>
        <p class="small muted" style="max-width:560px;line-height:1.65">Девять модулей, практические проекты и диплом ICMC с онлайн-верификацией. Начните с отдельного курса или откройте всю программу.</p>
        <div class="row wrap mt-16">
          <a class="btn btn-primary" href="#/catalog">Смотреть программу ${icon('arrow-right', 15)}</a>
          <a class="btn btn-ghost" href="#/catalog">Отдельные курсы</a>
        </div>
      </div>`;

  root.innerHTML = `
  <div class="page-head">
    <div>
      <div class="eyebrow">${esc(dateLabel)}</div>
      <div class="h1" style="margin-top:8px">${greeting()}, ${esc(first)}</div>
      <div class="sub">${activeCourses.length ? `У вас ${activeCourses.length} ${plural(activeCourses.length, ['активный курс', 'активных курса', 'активных курсов'])}. Продолжите с того места, где остановились.` : completedProgram ? `Программа «${completedProgram.title}» завершена. Диплом и документы доступны в разделе «Документы».` : 'Самое время выбрать первый курс и запустить учебный маршрут.'}</div>
    </div>
    <div class="row wrap">
      <a class="btn btn-ghost" href="#/catalog">${icon('compass', 16)} Каталог</a>
      ${continueCourse?.nextLessonId ? `<a class="btn btn-primary" href="#/lesson/${continueCourse.nextLessonId}">${icon('play', 15)} Продолжить урок</a>` : `<a class="btn btn-primary" href="#/learning">${icon('book', 16)} Мои курсы</a>`}
    </div>
  </div>

  ${!onboardingData.survey && activeCourses.length ? `<div class="preview-banner">
    ${icon('clipboard', 17)}
    <div class="grow"><b>Анкета поступления</b><span>Определите свой сегмент, получите рекомендации по модулям и бизнес-задачу по данным анкеты.</span></div>
    <a class="btn btn-sm btn-primary" href="#/onboarding">Заполнить анкету ${icon('arrow-right', 14)}</a>
  </div>` : ''}
  <div class="dash-hero">
    <div class="card continue-card">
      ${continueCourse ? `
        <div>
          <div class="course-line">
            ${courseIcon(continueCourse.icon, continueCourse.color)}
            <div>
              <div class="eyebrow">${esc(continueCourse.category)} · ${esc(continueCourse.status === 'active' ? 'в процессе' : 'завершён')}</div>
              <div class="small muted" style="margin-top:3px">${continueCourse.lessonsDone} из ${continueCourse.lessonsTotal} уроков · ${continueCourse.pricePaid ? fmtMoney(continueCourse.pricePaid) : 'в составе программы'}</div>
            </div>
          </div>
          <h2>${esc(continueCourse.title)}</h2>
          <div class="next">${icon('play', 14)} ${continueCourse.nextLessonTitle ? `Следующий урок: ${esc(continueCourse.nextLessonTitle)}` : continueCourse.status === 'completed' ? 'Курс завершён — документы доступны' : 'Все уроки пройдены — работа ожидает проверки'}</div>
          <div class="actions">
            ${continueCourse.nextLessonId ? `<a class="btn btn-primary" href="#/lesson/${continueCourse.nextLessonId}">Продолжить ${icon('arrow-right', 15)}</a>` : `<a class="btn btn-primary" href="#/learn/${continueCourse.slug}">Открыть курс ${icon('arrow-right', 15)}</a>`}
            <a class="btn btn-ghost" href="#/learn/${continueCourse.slug}">Программа курса</a>
          </div>
        </div>
        <div class="center">${progressRing(continueCourse.progress, 126, continueCourse.color || '#8b5cf6')}</div>
      ` : `
        <div>
          <div class="course-line">${courseIcon('rocket', '#8b5cf6')}<div class="eyebrow">Старт обучения</div></div>
          <h2>Ваш маршрут к MBA начинается здесь</h2>
          <div class="next">${icon('sparkles', 14)} Выберите курс в каталоге — доступ откроется сразу после оплаты.</div>
          <div class="actions"><a class="btn btn-primary" href="#/catalog">Выбрать курс ${icon('arrow-right', 15)}</a></div>
        </div>
        <div class="center">${progressRing(0, 126, '#8b5cf6')}</div>
      `}
    </div>
    <div class="hero-side">
      <div class="card card-pad" style="padding:18px">
        <div class="between">
          <div>
            <div class="eyebrow">Звание пилота</div>
            <div class="h3" style="margin-top:6px;color:${stats.level.color}">${esc(stats.level.name)}</div>
          </div>
          <div class="chip gold">${stats.xp} XP</div>
        </div>
        <div class="progress" style="margin-top:14px"><i style="width:${stats.level.progress}%"></i></div>
        <div class="tiny muted" style="margin-top:7px">${stats.level.next ? `До звания «${stats.level.next}» — ${fmtNum(stats.level.nextAt - stats.xp)} XP` : 'Максимальное звание достигнуто'}</div>
      </div>
      <div class="mini-stat">
        <div class="icon">${icon('calendar', 19)}</div>
        <div class="grow">
          <div class="val">${events[0] ? fmtDate(events[0].start_at || events[0].startAt, { short: true }) : '—'}</div>
          <div class="lbl">${events[0] ? esc(events[0].title) : 'Ближайших событий нет'}</div>
        </div>
        <a class="icon-btn" href="#/calendar" aria-label="Календарь">${icon('arrow-right', 16)}</a>
      </div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="k-icon">${icon('coin', 17)}</div><div class="k-val">${fmtNum(stats.balance)} <span style="font-size:13px;color:var(--muted)">₡</span></div><div class="k-lbl">баланс кошелька</div><div class="k-sub">${icon('wallet', 12)} 1 ₡ = 1 ₽</div></div>
    <div class="kpi"><div class="k-icon">${icon('book-open', 17)}</div><div class="k-val">${stats.lessonsDone}</div><div class="k-lbl">уроков пройдено</div><div class="k-sub">${icon('flame', 12)} серия ${stats.streak} ${stats.streak === 1 ? 'день' : 'дней'}</div></div>
    <div class="kpi"><div class="k-icon">${icon('certificate', 17)}</div><div class="k-val">${stats.certificates}</div><div class="k-lbl">сертификатов и дипломов</div><div class="k-sub">${icon('check-circle', 12)} верификация онлайн</div></div>
    <div class="kpi"><div class="k-icon">${icon('trophy', 17)}</div><div class="k-val">#${stats.rank}</div><div class="k-lbl">место в рейтинге</div><div class="k-sub">${icon('users', 12)} среди ${data.leaderboard.length ? 'студентов школы' : 'студентов'}</div></div>
  </div>

  <div class="dash-grid">
    <div class="dash-col">
      ${programBlock}
      <div class="card card-pad">
        <div class="card-head">
          <div><div class="card-title">${icon('chart', 18)} Активность за неделю</div><div class="card-sub">Завершённые уроки и тесты</div></div>
          <span class="chip cyan">${activity.reduce((s, a) => s + a.count, 0)} действий</span>
        </div>
        ${barChart(activity)}
      </div>
      <div class="card card-pad">
        <div class="card-head">
          <div><div class="card-title">${icon('book', 18)} Продолжить обучение</div><div class="card-sub">${activeCourses.length} активных курсов</div></div>
          <a class="btn btn-ghost btn-sm" href="#/learning">Все курсы</a>
        </div>
        ${activeCourses.length
          ? `<div class="stack" style="gap:9px">${activeCourses.slice(0, 4).map((c) => `<a class="course-mini" href="${c.nextLessonId ? '#/lesson/' + c.nextLessonId : '#/learn/' + c.slug}">
              ${courseIcon(c.icon, c.color, 'sm')}
              <div class="body"><div class="name truncate">${esc(c.title)}</div><div class="meta">${c.lessonsDone}/${c.lessonsTotal} уроков · ${c.nextLessonTitle ? esc(c.nextLessonTitle) : 'ожидает проверки'}</div><div class="progress"><i style="width:${c.progress}%"></i></div></div>
              <span class="small muted">${c.progress}%</span>
            </a>`).join('')}</div>`
          : `<div class="empty">${icon('compass', 28)}<div class="h3" style="margin-bottom:6px">Пока нет активных курсов</div><div class="small">Откройте каталог и выберите программу или отдельный модуль.</div><div style="margin-top:14px"><a class="btn btn-primary btn-sm" href="#/catalog">Перейти в каталог</a></div></div>`}
      </div>
    </div>

    <div class="dash-col">
      <div class="card card-pad">
        <div class="card-head">
          <div><div class="card-title">${icon('calendar', 18)} Ближайшие события</div><div class="card-sub">Вебинары и дедлайны</div></div>
          <a class="small muted" href="#/calendar">Все</a>
        </div>
        ${events.length
          ? events.map((e) => `<div class="event-row">
              <div class="event-date"><div class="d">${new Date(e.start_at || e.startAt).getDate()}</div><div class="m">${new Date(e.start_at || e.startAt).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '')}</div></div>
              <div class="grow"><div class="t">${esc(e.title)}</div><div class="m">${fmtDateTime(e.start_at || e.startAt)}${e.duration ? ' · ' + e.duration + ' мин' : ''}</div></div>
              ${e.join_url || e.joinUrl ? `<a class="icon-btn" href="${esc(e.join_url || e.joinUrl)}" target="_blank" rel="noopener" title="Подключиться">${icon('video', 16)}</a>` : ''}
            </div>`).join('')
          : `<div class="empty" style="padding:24px">${icon('calendar', 24)}<div class="small" style="margin-top:8px">Событий пока нет</div></div>`}
      </div>

      <div class="card card-pad">
        <div class="card-head">
          <div><div class="card-title">${icon('trophy', 18)} Достижения</div><div class="card-sub">${achievements.length} из ${data.achievementsTotal}</div></div>
          <a class="small muted" href="#/achievements">Все</a>
        </div>
        ${achievements.length
          ? `<div class="badge-grid">${achievements.slice(0, 6).map((a) => `<div class="badge-mini" title="${esc(a.description)}">
              <div class="badge-medal">${icon(badgeIcon(a.icon), 20)}</div>
              <div class="t">${esc(a.title)}</div>
            </div>`).join('')}</div>`
          : `<div class="empty" style="padding:24px">${icon('award', 24)}<div class="small" style="margin-top:8px">Пройдите первый урок, чтобы получить достижение</div></div>`}
      </div>

      <div class="card card-pad">
        <div class="card-head">
          <div><div class="card-title">${icon('medal', 18)} Топ студентов</div><div class="card-sub">По опыту за всё время</div></div>
          <a class="small muted" href="#/leaderboard">Рейтинг</a>
        </div>
        ${leaderboard.map((s, i) => `<div class="leader-row">
          <div class="leader-rank ${i < 3 ? 'top' + (i + 1) : ''}">${i + 1}</div>
          ${avatarHtml(s.name, s.avatar_hue, 'sm')}
          <div class="grow" style="min-width:0"><div class="name truncate">${esc(s.name)}${s.id === user.id ? ' · вы' : ''}</div><div class="tiny muted">${esc(s.city || 'ICMC')}</div></div>
          <div class="xp">${fmtNum(s.xp)} XP</div>
        </div>`).join('') || '<div class="empty" style="padding:20px">Рейтинг формируется</div>'}
      </div>
    </div>
  </div>`;
}
