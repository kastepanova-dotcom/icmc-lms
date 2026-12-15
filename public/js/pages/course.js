import { get } from '../api.js';
import { avatarHtml, courseIcon, esc, fmtMoney, icon, kindIcon, kindLabel, plural, statusChip } from '../ui.js';
import { purchaseCourse, purchaseProgram } from '../purchase.js';

export async function render(root, ctx) {
  const slug = ctx?.params?.[0];
  const data = await get(`/api/courses/${encodeURIComponent(slug)}`);
  const { course, modules, access, enrollment, author, program } = data;
  const enrolled = !!enrollment;
  const completed = modules.reduce((s, m) => s + m.lessons.filter((l) => l.completed).length, 0);
  const total = modules.reduce((s, m) => s + m.lessons.length, 0);
  ctx?.setTitle(course.title, 'Курс');

  const nextLesson = modules.flatMap((m) => m.lessons).find((l) => !l.completed);
  const ctaHref = enrollment && nextLesson ? `#/lesson/${nextLesson.id}` : `#/learn/${course.slug}`;

  root.innerHTML = `
    <div class="row" style="margin-bottom:18px">
      <a class="btn btn-ghost btn-sm" href="#/catalog">${icon('arrow-left', 14)} Каталог</a>
      ${program ? `<a class="small muted" href="#/program/${program.slug || 'mba-digital-transformation'}">${esc(program.title)}</a>` : ''}
    </div>

    <div class="course-hero">
      <div>
        <section class="course-banner" style="--c:${esc(course.color)}">
          <div class="row wrap" style="gap:8px">
            <span class="chip violet">${esc(course.category)}</span>
            <span class="chip">${esc(course.level)}</span>
            ${program ? `<span class="chip gold">Модуль программы MBA</span>` : ''}
          </div>
          <h1>${esc(course.title)}</h1>
          <p class="desc">${esc(course.description)}</p>
          <div class="meta">
            <div class="meta-item">${icon('book-open', 15)} ${total} ${plural(total, ['урок', 'урока', 'уроков'])}</div>
            <div class="meta-item">${icon('clock', 15)} ${course.hours} часов</div>
            <div class="meta-item">${icon('users', 15)} ${course.students} студентов</div>
            <div class="meta-item">${icon('certificate', 15)} сертификат ICMC</div>
          </div>
          ${enrolled ? `<div style="margin-top:22px;max-width:420px"><div class="between tiny muted" style="margin-bottom:6px"><span>Прогресс курса</span><span>${completed} из ${total} уроков</span></div><div class="progress"><i style="width:${course.enrollment.progress}%"></i></div></div>` : ''}
        </section>

        <div class="section-head">
          <div class="section-title">${icon('list', 19)} Программа курса</div>
          <span class="small muted">${modules.length} ${plural(modules.length, ['модуль', 'модуля', 'модулей'])} · ${total} ${plural(total, ['урок', 'урока', 'уроков'])}</span>
        </div>
        <div class="syllabus">
          ${modules.map((m, mi) => `<div class="module-block">
            <div class="module-head">
              <div class="num">${String(mi + 1).padStart(2, '0')}</div>
              <div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${esc(m.summary || '')}</div></div>
              <span class="chip">${m.lessons.length} ${m.lessons.length === 1 ? 'урок' : 'урока'}</span>
            </div>
            ${m.lessons.map((l) => `<div class="lesson-row">
              <span class="kind">${icon(kindIcon(l.kind), 15)}</span>
              <span class="grow">${esc(l.title)} <span class="tiny muted" style="margin-left:6px">${kindLabel(l.kind)}</span></span>
              ${l.completed ? `<span class="chip green">${icon('check', 11)} пройден</span>` : l.locked ? `<span class="lock">${icon('lock', 14)}</span>` : `<span class="chip">${l.duration} мин</span>`}
              ${access ? `<a class="btn btn-sm btn-ghost" href="#/lesson/${l.id}">${l.completed ? 'Повторить' : 'Открыть'}</a>` : `<button class="btn btn-sm btn-ghost" data-buy-course="${course.id}">${icon('lock', 12)} Доступ</button>`}
            </div>`).join('')}
          </div>`).join('')}
        </div>

        ${author ? `<div class="card card-pad" style="margin-top:22px;display:flex;gap:16px;align-items:flex-start">
          ${avatarHtml(author.name, author.avatar_hue, 'lg')}
          <div><div class="eyebrow">Преподаватель курса</div><div class="h3" style="margin-top:5px">${esc(author.name)}</div><div class="small muted" style="margin-top:6px;line-height:1.6">${esc(author.bio || 'Практик Бизнес-школы ICMC.')}</div></div>
        </div>` : ''}
      </div>

      <aside class="card buy-card">
        ${enrolled
          ? `<div class="eyebrow">Доступ открыт</div>
             <div class="buy-price" style="margin-top:10px;font-size:24px">${statusChip(enrollment.status)}</div>
             <div class="small muted" style="margin-top:10px">Вы прошли ${completed} из ${total} уроков курса.</div>
             <div class="progress" style="margin:16px 0"><i style="width:${enrollment.progress}%"></i></div>
             <a class="btn btn-primary btn-block" href="${ctaHref}">${nextLesson ? 'Продолжить обучение' : 'Открыть курс'} ${icon('arrow-right', 15)}</a>
             ${enrollment.status === 'completed' ? `<a class="btn btn-ghost btn-block" style="margin-top:9px" href="#/documents">${icon('certificate', 15)} Сертификат</a>` : ''}`
          : `<div class="eyebrow">Стоимость курса</div>
             <div class="buy-price" style="margin-top:10px">${fmtMoney(course.price)}</div>
             <div class="cashback">${icon('coin', 16)} Кэшбэк ${fmtMoney(Math.round(course.price * course.cashbackPct / 100))} за завершение</div>
             <ul>
               <li>${icon('check', 14)} ${total} ${plural(total, ['урок', 'урока', 'уроков'])} и практический проект</li>
               <li>${icon('check', 14)} Проверка задания преподавателем</li>
               <li>${icon('check', 14)} Электронный договор</li>
               <li>${icon('check', 14)} Сертификат с верификацией</li>
             </ul>
             <button class="btn btn-primary btn-block" data-buy-course="${course.id}">Открыть доступ ${icon('arrow-right', 15)}</button>
             ${program ? `<a class="small muted center" style="display:block;margin-top:12px" href="#/program/${program.slug || 'mba-digital-transformation'}">Выгоднее в составе программы MBA →</a>` : ''}`
        }
        <div class="divider"></div>
        <div class="tiny muted" style="line-height:1.6">${icon('shield', 13)} Доступ навсегда · документы в личном кабинете · поддержка куратора в чате</div>
      </aside>
    </div>`;

  root.querySelectorAll('[data-buy-course]').forEach((btn) =>
    btn.addEventListener('click', () => purchaseCourse(course))
  );
}
