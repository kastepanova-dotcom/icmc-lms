import { get, post } from '../api.js';
import { emptyState, esc, icon, qs, qsa, toast } from '../ui.js';

const ROLES = {
  owner: 'Собственник бизнеса',
  coowner: 'Совладелец / партнёр',
  founder: 'Основатель стартапа',
  ceo: 'Генеральный директор',
  top_manager: 'Топ-менеджер / руководитель направления',
  other: 'Руководитель проекта'
};

const STAGES = {
  idea: 'Запуск / идея',
  launch: 'Выход на рынок',
  growth: 'Рост и масштабирование',
  transformation: 'Трансформация',
  maturity: 'Зрелый бизнес'
};

const GOALS = {
  strategy: 'Стратегия и рост',
  finance: 'Финансы и экономика',
  marketing: 'Маркетинг и продажи',
  team: 'Команда и HR',
  operations: 'Операции и процессы',
  digital: 'Цифровая трансформация и AI',
  product: 'Продукт',
  projects: 'Проектное управление',
  legal: 'Право и риски',
  english: 'Деловой английский'
};

const SEGMENT_ICON = {
  owner_smb: 'building',
  owner_growth: 'rocket',
  owner_transform: 'sparkles',
  startup_founder: 'rocket',
  top_manager: 'users'
};

export async function render(root, ctx) {
  const data = await get('/api/onboarding');
  ctx?.setTitle('Анкета поступления', 'Онбординг');
  const hasPurchaseContext = Boolean(Number(ctx?.query?.get('program')) || Number(ctx?.query?.get('course')));
  if (data.survey && !hasPurchaseContext) return renderResult(root, ctx, data, { canRetake: true });
  renderForm(root, ctx, data);
}

function prefill(data, ctx) {
  const queryProgram = Number(ctx?.query?.get('program')) || '';
  const queryCourse = Number(ctx?.query?.get('course')) || '';
  const survey = data.survey;
  return {
    programId: queryProgram || survey?.programId || '',
    courseId: queryCourse || survey?.courseId || '',
    answers: survey?.answers || { goals: [] }
  };
}

function fieldSelect(name, label, options, value, placeholder = 'Выберите') {
  return `<div class="field"><label>${label}</label><select class="select" name="${name}" required>
    <option value="">${placeholder}</option>
    ${Object.entries(options).map(([key, text]) => `<option value="${key}" ${value === key ? 'selected' : ''}>${esc(text)}</option>`).join('')}
  </select></div>`;
}

function formHtml(data, ctx) {
  const pre = prefill(data, ctx);
  const a = pre.answers;
  const programs = data.programs || [];
  const courses = data.courses || [];
  const goalButtons = Object.entries(GOALS).map(([key, label]) => `<label class="check-card">
      <input type="checkbox" name="goals" value="${key}" ${(a.goals || []).includes(key) ? 'checked' : ''}>
      <span class="check-box">${icon('check', 12)}</span><span>${esc(label)}</span>
    </label>`).join('');
  return `<div class="page-head">
      <div>
        <div class="eyebrow">${icon('clipboard', 13)} Поступление в ICMC</div>
        <div class="h1">Анкета слушателя</div>
        <div class="sub">Программы ICMC созданы для собственников бизнеса. Ответьте на несколько вопросов о бизнесе — мы определим ваш сегмент, подберём модули и сформируем персональное задание для старта.</div>
      </div>
      <div class="row wrap"><a class="btn btn-ghost" href="#/dashboard">${icon('arrow-left', 14)} В кабинет</a></div>
    </div>
    <div class="onboarding-layout">
      <form class="card card-pad onboarding-form" id="onboarding-form">
        <div class="onboarding-step"><span>01</span><div><b>Вы и бизнес</b><div class="tiny muted">Сегмент определяется по роли, стадии и целям.</div></div></div>
        <div class="form-grid">
          ${fieldSelect('role', 'Ваша роль', ROLES, a.role, 'Выберите роль')}
          ${fieldSelect('stage', 'Стадия бизнеса', STAGES, a.stage, 'Выберите стадию')}
          <div class="field"><label>Сфера бизнеса</label><input class="input" name="industry" value="${esc(a.industry || '')}" placeholder="Например, услуги, производство, IT" /></div>
          <div class="field"><label>Размер команды</label><select class="select" name="teamSize">
            <option value="">Выберите</option>
            ${[['1', '1 человек'], ['2-10', '2–10 человек'], ['11-50', '11–50 человек'], ['51-200', '51–200 человек'], ['200+', '200+ человек']].map(([v, t]) => `<option value="${v}" ${a.teamSize === v ? 'selected' : ''}>${t}</option>`).join('')}
          </select></div>
          <div class="field"><label>Сколько лет бизнесу</label><select class="select" name="businessAge">
            <option value="">Выберите</option>
            ${['до 1 года', '1–3 года', '3–5 лет', 'более 5 лет'].map((v) => `<option value="${v}" ${a.businessAge === v ? 'selected' : ''}>${v}</option>`).join('')}
          </select></div>
        </div>

        <div class="onboarding-step" style="margin-top:24px"><span>02</span><div><b>Цели обучения</b><div class="tiny muted">Можно выбрать несколько — от них зависят рекомендации по модулям.</div></div></div>
        <div class="check-grid">${goalButtons}</div>

        <div class="onboarding-step" style="margin-top:24px"><span>03</span><div><b>Контекст и программа</b><div class="tiny muted">Это поможет сгенерировать индивидуальное задание.</div></div></div>
        <div class="form-grid">
          <div class="field span-2"><label>Что важно изменить в бизнесе?</label><textarea class="textarea" name="pain" rows="3" placeholder="Коротко опишите главный вызов или задачу на ближайшие месяцы">${esc(a.pain || '')}</textarea></div>
          <div class="field"><label>Программа</label><select class="select" name="programId">
            <option value="">Без привязки к программе</option>
            ${programs.map((p) => `<option value="${p.id}" ${String(pre.programId) === String(p.id) ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}
          </select></div>
          <div class="field"><label>Курс (если поступаете на отдельный курс)</label><select class="select" name="courseId">
            <option value="">Не выбран</option>
            ${courses.map((c) => `<option value="${c.id}" ${String(pre.courseId) === String(c.id) ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}
          </select></div>
        </div>
        <div class="between wrap" style="margin-top:20px">
          <span class="tiny muted">Данные видны только вам и команде школы.</span>
          <button class="btn btn-primary" type="submit">${icon('sparkles', 15)} Сформировать маршрут</button>
        </div>
      </form>
      <aside class="onboarding-side">
        <div class="card card-pad">
          <div class="card-title">${icon('layers', 18)} Что вы получите</div>
          <div class="onboarding-benefit">${icon('users', 16)}<div><b>Ваш сегмент</b><span>Школа увидит, кто вы: собственник, основатель, топ-менеджер или руководитель трансформации.</span></div></div>
          <div class="onboarding-benefit">${icon('book-open', 16)}<div><b>Подбор модулей</b><span>Рекомендации по курсам и порядку обучения под ваши цели.</span></div></div>
          <div class="onboarding-benefit">${icon('edit', 16)}<div><b>Персональное задание</b><span>Практика на вашем бизнесе — с учётом отрасли, стадии и целей.</span></div></div>
        </div>
        <div class="card card-pad" style="margin-top:14px">
          <div class="small muted" style="line-height:1.65">Анкета — часть поступления. Заполните её один раз; позже можно изменить ответы и пересобрать маршрут.</div>
        </div>
      </aside>
    </div>`;
}

function renderForm(root, ctx, data) {
  root.innerHTML = formHtml(data, ctx);
  qs('#onboarding-form', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const goals = [...form.querySelectorAll('input[name=goals]:checked')].map((input) => input.value);
    if (!fd.get('role') || !fd.get('stage')) return toast('Выберите роль и стадию бизнеса', 'error');
    if (!goals.length) return toast('Выберите хотя бы одну цель обучения', 'error');
    const btn = form.querySelector('button[type=submit]');
    btn.setAttribute('aria-busy', 'true');
    try {
      const result = await post('/api/onboarding', {
        programId: fd.get('programId') ? Number(fd.get('programId')) : null,
        courseId: fd.get('courseId') ? Number(fd.get('courseId')) : null,
        answers: {
          role: fd.get('role'),
          stage: fd.get('stage'),
          industry: fd.get('industry'),
          teamSize: fd.get('teamSize'),
          businessAge: fd.get('businessAge'),
          goals,
          pain: fd.get('pain')
        }
      });
      toast('Сегмент определён, рекомендации готовы', 'success');
      renderResult(root, ctx, { ...data, ...result });
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
}

function renderResult(root, ctx, data, { canRetake = false } = {}) {
  const s = data.survey;
  const answers = s.answers || {};
  const program = (data.programs || []).find((p) => p.id === s.programId);
  const course = (data.courses || []).find((c) => c.id === s.courseId);
  const goalLabels = (answers.goals || []).map((goal) => GOALS[goal]).filter(Boolean);
  root.innerHTML = `<div class="page-head">
      <div>
        <div class="eyebrow">${icon('sparkles', 13)} Маршрут сформирован</div>
        <div class="h1">Ваш сегмент и рекомендации</div>
        <div class="sub">Ответы сохранены. На основе анкеты школа подобрала модули и персональные задания.</div>
      </div>
      <div class="row wrap"><a class="btn btn-ghost" href="#/dashboard">${icon('arrow-left', 14)} В кабинет</a>${canRetake ? `<button class="btn btn-ghost" id="retake-survey">${icon('edit', 14)} Изменить анкету</button>` : ''}</div>
    </div>
    <div class="onboarding-result">
      <div class="card card-pad segment-card">
        <div class="segment-icon">${icon(SEGMENT_ICON[s.segment] || 'user', 24)}</div>
        <div class="grow">
          <div class="eyebrow">Ваш сегмент</div>
          <div class="h2" style="margin-top:8px">${esc(s.segmentLabel)}</div>
          <div class="small muted" style="margin-top:8px;line-height:1.65">${esc(s.segmentDescription || '')}</div>
          <div class="row wrap" style="margin-top:14px">${goalLabels.map((goal) => `<span class="chip cyan">${esc(goal)}</span>`).join('')}${answers.stage ? `<span class="chip">${esc(STAGES[answers.stage] || answers.stage)}</span>` : ''}${answers.industry ? `<span class="chip">${esc(answers.industry)}</span>` : ''}</div>
        </div>
      </div>

      <div class="dash-grid" style="margin-top:18px">
        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-head"><div><div class="card-title">${icon('book-open', 18)} Рекомендованные модули</div><div class="card-sub">${s.recommendedCourses.length ? 'Начните с этих курсов — они ближе всего к вашим целям' : 'В каталоге пока нет опубликованных курсов'}</div></div></div>
            ${s.recommendedCourses.length ? `<div class="program-list">${s.recommendedCourses.map((c) => `<a class="onboarding-rec" href="#/course/${esc(c.slug)}">
              <div class="program-color" style="--c:#22D3EE">${icon('book-open', 17)}</div>
              <div class="grow"><b>${esc(c.title)}</b><div class="tiny muted" style="margin-top:3px">${esc(c.category || 'Курс')} · ${esc(c.reason)}</div></div>
              ${icon('chevron-right', 16)}
            </a>`).join('')}</div>` : emptyState('book-open', 'Курсы ещё загружаются', 'После публикации новых курсов рекомендации появятся здесь.')}
          </div>
        </div>
        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-title">${icon('edit', 18)} Ваше персональное задание</div>
            <div class="onboarding-prompt">${esc(s.generalAssignment || '')}</div>
            ${s.personalAssignments?.length ? `<div class="tiny muted" style="margin-top:14px">Персональные версии заданий уже привязаны к рекомендованным модулям — они появятся внутри курсов.</div>` : ''}
          </div>
          <div class="card card-pad" style="margin-top:14px">
            <div class="card-title">${icon('compass', 18)} Следующий шаг</div>
            ${program ? `<a class="btn btn-primary btn-block" href="#/program/${esc(program.slug)}">${icon('layers', 15)} Открыть программу</a>` : course ? `<a class="btn btn-primary btn-block" href="#/course/${esc(course.slug)}">${icon('book-open', 15)} Открыть курс</a>` : `<a class="btn btn-primary btn-block" href="#/catalog">${icon('compass', 15)} Перейти в каталог</a>`}
            <div class="tiny muted" style="margin-top:10px">Если хотите изменить ответы — нажмите «Изменить анкету».</div>
          </div>
        </div>
      </div>
    </div>`;
  qs('#retake-survey', root)?.addEventListener('click', () => {
    ctx?.query?.delete('program');
    ctx?.query?.delete('course');
    renderForm(root, ctx, data);
  });
}
