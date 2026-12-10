import { get } from '../api.js';
import { courseIcon, emptyState, esc, fmtMoney, fmtNum, icon, plural, progressRing } from '../ui.js';
import { purchaseCourse, purchaseProgram } from '../purchase.js';

function courseCard(c, { showBuy = true } = {}) {
  const enrolled = c.enrollment && c.enrollment.status;
  return `<article class="course-card" data-cat="${esc(c.category)}" style="--c:${esc(c.color)}">
    <a href="#/course/${c.slug}" class="course-cover" aria-label="${esc(c.title)}">
      <div class="glyph">${icon(c.icon || 'book-open', 96)}</div>
      <div class="code">${esc(c.category).toUpperCase()}</div>
      <div class="cat"><span class="chip">${esc(c.level)}</span></div>
    </a>
    <div class="course-body">
      <a href="#/course/${c.slug}"><h3>${esc(c.title)}</h3></a>
      <div class="sub clamp-2">${esc(c.subtitle || '')}</div>
      <div class="course-meta">
        <span>${icon('book-open', 13)} ${c.lessonsCount} ${plural(c.lessonsCount, ['урок', 'урока', 'уроков'])}</span>
        <span>${icon('clock', 13)} ${c.hours} ч</span>
        <span>${icon('users', 13)} ${c.students}</span>
      </div>
      ${enrolled ? `<div class="course-progress-line"><div class="lbl"><span>${c.enrollment.status === 'completed' ? 'Курс завершён' : 'В процессе'}</span><span>${c.enrollment.progress}%</span></div><div class="progress"><i style="width:${c.enrollment.progress}%"></i></div></div>` : ''}
      <div class="course-foot">
        <div class="course-price">${enrolled ? `<span class="green small">${c.enrollment.status === 'completed' ? (c.enrollment.grade ? `Оценка ${c.enrollment.grade}/5` : 'Завершён') : 'Доступ открыт'}</span>` : `${fmtMoney(c.price)}`}</div>
        ${enrolled
          ? `<a class="btn btn-sm ${c.enrollment.status === 'active' ? 'btn-primary' : 'btn-ghost'}" href="${c.enrollment.status === 'active' ? '#/learn/' + c.slug : '#/course/' + c.slug}">${c.enrollment.status === 'active' ? 'Продолжить' : 'Открыть'}</a>`
          : showBuy
            ? `<button class="btn btn-sm" data-buy-course="${c.id}">Открыть доступ</button>`
            : ''}
      </div>
    </div>
  </article>`;
}

function programHero(program, { detailed = false } = {}) {
  const enrolled = program.enrollment && program.enrollment.status;
  return `<section class="catalog-hero">
    <div>
      <div class="eyebrow">Программа профессиональной переподготовки</div>
      <h1>${esc(program.title)}</h1>
      <p class="desc">${esc(program.description)}</p>
      <div class="pill-row" style="margin-top:18px">
        <span class="chip violet">${program.coursesCount} ${plural(program.coursesCount, ['модуль', 'модуля', 'модулей'])}</span>
        <span class="chip">${program.hours} академических часов</span>
        <span class="chip gold">Диплом ICMC</span>
        <span class="chip green">Онлайн-верификация</span>
      </div>
      <div class="price-row">
        <div class="price-big">${fmtMoney(program.price)}</div>
        ${enrolled
          ? `<a class="btn btn-primary btn-lg" href="#/learning">${program.enrollment.status === 'completed' ? 'Программа завершена' : 'Продолжить обучение'} ${icon('arrow-right', 16)}</a>`
          : `<button class="btn btn-primary btn-lg" data-buy-program="${program.id}">Открыть программу ${icon('arrow-right', 16)}</button>`}
        <span class="small muted">кэшбэк 20% за завершение</span>
      </div>
      ${enrolled ? `<div style="margin-top:18px;max-width:420px"><div class="between tiny muted" style="margin-bottom:6px"><span>Ваш прогресс</span><span>${program.enrollment.progress}%</span></div><div class="progress gold"><i style="width:${program.enrollment.progress}%"></i></div></div>` : ''}
    </div>
    <div class="hero-orb"></div>
  </section>`;
}

export async function render(root, ctx) {
  const slug = ctx?.params?.[0];
  if (slug) return renderProgram(root, ctx, slug);

  const data = await get('/api/catalog');
  const program = data.programs[0];
  const programCourses = program?.courses || [];
  const standalone = data.standalone;
  const categories = ['Все', ...new Set([...programCourses, ...standalone].map((c) => c.category))];
  let activeCategory = 'Все';
  ctx?.setTitle('Каталог программ', '');

  const allById = new Map([...programCourses, ...standalone].map((c) => [c.id, c]));
  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Образовательная галактика</div>
        <div class="h1" style="margin-top:8px">Каталог программ</div>
        <div class="sub">Выберите отдельный модуль или откройте всю программу MBA. Каждый курс завершается практическим проектом и документом об обучении.</div>
      </div>
      <div class="row wrap">
        <span class="chip gold">${icon('coin', 14)} ${fmtNum(data.stats.certificates)} документов выдано</span>
        <span class="chip">${icon('users', 14)} ${fmtNum(data.stats.students)} студентов</span>
      </div>
    </div>

    ${program ? programHero(program) : ''}

    <div class="section-head">
      <div class="section-title">${icon('layers', 20)} Модули программы <span class="count">${programCourses.length}</span></div>
      <div class="filters" id="filters">
        ${categories.map((cat) => `<button class="filter-btn ${cat === 'Все' ? 'active' : ''}" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}
      </div>
    </div>
    <div class="course-grid" id="program-grid">
      ${programCourses.map((c) => courseCard(c)).join('')}
    </div>

    <div class="section-head">
      <div class="section-title">${icon('sparkles', 20)} Отдельные курсы <span class="count">${standalone.length}</span></div>
      <span class="small muted">Короткие программы повышения квалификации</span>
    </div>
    <div class="course-grid" id="standalone-grid">
      ${standalone.map((c) => courseCard(c)).join('')}
    </div>

    <div class="card card-pad" style="margin-top:26px;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
      <div class="course-icon" style="--c:#f5c451">${icon('help', 20)}</div>
      <div class="grow"><div class="h3">Не знаете, с чего начать?</div><div class="small muted">Куратор программы поможет собрать маршрут под вашу задачу и опыт. Ответим в чате в течение рабочего дня.</div></div>
      <a class="btn btn-ghost" href="#/chats">${icon('chat', 15)} Написать куратору</a>
    </div>`;

  root.querySelectorAll('[data-buy-course]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const course = allById.get(Number(btn.dataset.buyCourse));
      if (course) purchaseCourse(course);
    });
  });
  root.querySelectorAll('[data-buy-program]').forEach((btn) => {
    btn.addEventListener('click', () => program && purchaseProgram(program));
  });

  const filter = (cat) => {
    activeCategory = cat;
    root.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('active', b.dataset.cat === cat));
    root.querySelectorAll('#program-grid .course-card, #standalone-grid .course-card').forEach((card) => {
      card.style.display = cat === 'Все' || card.dataset.cat === cat ? '' : 'none';
    });
  };
  root.querySelectorAll('[data-cat]').forEach((btn) => btn.addEventListener('click', () => filter(btn.dataset.cat)));
}

async function renderProgram(root, ctx, slug) {
  const data = await get(`/api/programs/${encodeURIComponent(slug)}`);
  const { program, courses } = data;
  const enrolled = program.enrollment && program.enrollment.status;
  const allById = new Map(courses.map((c) => [c.id, c]));
  ctx?.setTitle(program.title, 'Программа');
  root.innerHTML = `
    <div class="row" style="margin-bottom:18px"><a class="btn btn-ghost btn-sm" href="#/catalog">${icon('arrow-left', 14)} Каталог</a></div>
    ${programHero(program, { detailed: true })}
    <div class="course-hero" style="margin-top:24px">
      <div>
        <div class="section-head" style="margin-top:0"><div class="section-title">${icon('layers', 20)} Структура программы</div></div>
        <div class="syllabus">
          ${courses.map((c, i) => `<div class="module-block">
            <div class="module-head">
              <div class="num">${String(i + 1).padStart(2, '0')}</div>
              <div class="grow"><div class="t">${esc(c.title)}</div><div class="s">${esc(c.subtitle || '')}</div></div>
              ${c.enrollment ? `<span class="chip ${c.enrollment.status === 'completed' ? 'green' : 'violet'}">${c.enrollment.progress}%</span>` : `<span class="chip">${fmtMoney(c.price)}</span>`}
            </div>
            <div class="lesson-row" style="border-top:1px solid rgba(255,255,255,.045)">
              <span class="kind">${icon('book-open', 14)}</span>
              <span class="grow">${c.lessonsCount} ${plural(c.lessonsCount, ['урок', 'урока', 'уроков'])} · ${c.hours} ч · практический проект</span>
              <a class="btn btn-sm btn-ghost" href="#/course/${c.slug}">${c.enrollment ? 'Открыть' : 'Подробнее'}</a>
            </div>
          </div>`).join('')}
        </div>
      </div>
      <aside class="card buy-card">
        <div class="eyebrow">Полная программа</div>
        <div class="buy-price" style="margin-top:10px">${fmtMoney(program.price)}</div>
        <div class="cashback">${icon('coin', 16)} Кэшбэк 20% после защиты финального проекта</div>
        <ul>
          <li>${icon('check', 14)} Доступ ко всем ${program.coursesCount} ${plural(program.coursesCount, ['модулю', 'модулям', 'модулям'])}</li>
          <li>${icon('check', 14)} Проверка работ преподавателями</li>
          <li>${icon('check', 14)} Электронный договор и документы</li>
          <li>${icon('check', 14)} Диплом с QR-верификацией</li>
        </ul>
        ${enrolled
          ? `<a class="btn btn-primary btn-block" href="#/learning">Продолжить обучение</a>`
          : `<button class="btn btn-primary btn-block" data-buy-program="${program.id}">Открыть программу</button>`}
        <div class="tiny muted center" style="margin-top:12px">Оплата из кошелька платформы · демо-режим</div>
      </aside>
    </div>`;

  root.querySelectorAll('[data-buy-program]').forEach((btn) =>
    btn.addEventListener('click', () => purchaseProgram(program))
  );
  root.querySelectorAll('[data-buy-course]').forEach((btn) =>
    btn.addEventListener('click', () => purchaseCourse(allById.get(Number(btn.dataset.buyCourse))))
  );
}
