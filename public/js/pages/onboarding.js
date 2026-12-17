import { get, post, del } from '../api.js';
import { businessAnalysisHtml, businessTaskHtml, emptyState, esc, icon, qs, qsa, toast } from '../ui.js';

const CONTACTS = { phone: 'Телефон', email: 'Email', messenger: 'Мессенджер' };
const INDUSTRIES = {
  horeca: 'HoReCa',
  hotels: 'Отели и глэмпинги',
  retail: 'Ритейл',
  services: 'Услуги',
  manufacturing: 'Производство',
  other: 'Другое'
};
const YEARS = { lt1: 'менее 1 года', '1-3': '1–3 года', '3-5': '3–5 лет', '5-10': '5–10 лет', gt10: 'более 10 лет' };
const REVENUE = { lt30: 'до 30 млн ₽', '30-100': '30–100 млн ₽', '100-300': '100–300 млн ₽', '300-500': '300–500 млн ₽', gt500: 'более 500 млн ₽' };
const HEADCOUNT = { lt10: 'до 10', '10-50': '10–50', '50-100': '50–100', '100-200': '100–200', gt200: 'более 200' };
const STRUCTURE = { single: 'одна точка', multiple: 'несколько точек', network: 'сеть', directions: 'несколько направлений', other: 'другое' };
const GEOGRAPHY = { city: 'один город', cities: 'несколько городов', region: 'регион', regions: 'несколько регионов', international: 'международный рынок' };
const OWNERSHIP = { '100': '100%', more50: 'более 50%', '25-50': '25–50%', less25: 'менее 25%' };
const PARTNERS = { no: 'нет', one: 'да, один', several: 'да, несколько' };
const OWNER_ROLE = {
  operator: 'собственник-операционщик (управляю сам)',
  strategist: 'собственник-стратег (управляет наёмный директор)',
  investor: 'собственник-инвестор (не участвую в операционке)',
  other: 'другое (укажите)'
};
const OPS_TIME = { lt20: 'менее 20%', '20-50': '20–50%', '50-80': '50–80%', gt80: 'более 80%' };
const HIRED = { no: 'нет', control: 'да, но я контролирую каждый шаг', autonomous: 'да, работает самостоятельно' };
const DECISIONS = { intuition: 'на интуиции', reports: 'на основе отчётов', data: 'на основе данных и расчётов', other: 'другое (укажите)' };
const PAINS = {
  money_leak: 'не понимаю, куда уходят деньги',
  cannot_step_away: 'не могу отойти от бизнеса',
  scale: 'не знаю, как масштабироваться',
  managers: 'не могу найти и удержать руководителей',
  numbers: 'не понимаю цифр отчётности',
  old_model: 'бизнес-модель устарела',
  profit: 'не хватает прибыли',
  competition: 'высокая конкуренция',
  staff: 'кадровый дефицит',
  other: 'другое (укажите)'
};
const REPORTING = { none: 'нет', irregular: 'есть, но нерегулярная', regular: 'есть, регулярная', unclear: 'есть, но не понимаю её' };
const COUNTS = {
  revenue: 'выручка', profit: 'прибыль', cashflow: 'денежный поток', cost: 'себестоимость',
  margin: 'маржа', budget: 'бюджет', nothing: 'ничего не считаю регулярно', other: 'другое (укажите)'
};
const FIN_MODEL = { no: 'нет', excel: 'есть в Excel', software: 'есть в специальной программе', unknown: 'не знаю, что это' };
const FIN_OWNER = { self: 'я сам', accountant: 'бухгалтер', cfo: 'финансовый директор', external: 'внешняя компания', other: 'другое (укажите)' };
const BREAKEVEN = { yes: 'да', no: 'нет', approx: 'примерно' };
const MAIN_GOAL = { order: 'навести порядок в цифрах и процессах', scale: 'масштабироваться (новые точки, регионы, направления)', model: 'изменить бизнес-модель (цифра, экспорт, новое направление)', other: 'другое (укажите)' };
const GOAL_RESULT = { bottleneck: 'перестать быть узким горлышком', system: 'система управления, которая работает без меня', new_model: 'новая бизнес-модель, которая отвечает рынку', other: 'другое (укажите)' };
const APPROACH = { optimize: 'оптимизировать то, что есть', multiply: 'умножить то, что есть', rebuild: 'пересобрать то, что есть' };
const LEARNING = { none: 'нет', short: 'короткие курсы', long: 'длинные программы', mba: 'MBA', other: 'другое (укажите)' };
const FORMAT = { online: 'онлайн', offline: 'офлайн', hybrid: 'гибрид', intensives: 'короткие интенсивы', long: 'длительные программы' };
const HOURS = { '4-6': '4–6', '6-8': '6–8', '8-10': '8–10', gt10: 'более 10' };
const SPECIALIZATIONS = {
  growth: 'Масштабирование и рост',
  digital: 'Цифровая трансформация',
  export: 'Международный бизнес и экспорт',
  marketing: 'Маркетинг и продвижение',
  legal: 'Правовые аспекты бизнеса',
  product: 'Управление продуктом и запуск новых направлений',
  projects: 'Проектное управление',
  english: 'Деловой английский'
};
const REFERRAL = { recommendation: 'рекомендация', search: 'поиск', social: 'соцсети', ads: 'реклама', partner: 'партнёр', other: 'другое (укажите)' };

const STEP_TITLES = [
  'Контактные данные',
  'О бизнесе',
  'Ваша роль как собственника',
  'Боли и вызовы',
  'Цифры и отчётность',
  'Цели на 12–18 месяцев',
  'Опыт обучения',
  'Специализация',
  'Дополнительно',
  'Документы'
];

const ADMISSION_DOCS = {
  passport: { label: 'Копия паспорта РФ', hint: 'Все заполненные страницы паспорта', multiple: true },
  snils: { label: 'СНИЛС', hint: 'Страховое свидетельство или уведомление о регистрации', multiple: false },
  education_diploma: { label: 'Копия диплома о высшем образовании', hint: 'Диплом и приложение к диплому', multiple: true },
  education_other: { label: 'Иные документы об образовании', hint: 'Дипломы, удостоверения, сертификаты о дополнительном образовании', multiple: true }
};

const SEGMENT_ICON = {
  A: 'layers',
  B: 'rocket',
  C: 'sparkles',
  hybrid: 'compass'
};

export async function render(root, ctx) {
  const data = await get('/api/onboarding');
  ctx?.setTitle('Анкета поступления', 'Онбординг');
  const hasPurchaseContext = Boolean(Number(ctx?.query?.get('program')) || Number(ctx?.query?.get('course')));
  if (data.survey && !hasPurchaseContext) return renderResult(root, ctx, data, { canRetake: true });
  renderForm(root, ctx, data);
}

function optionsHtml(options, value) {
  return Object.entries(options).map(([key, label]) => `<option value="${esc(key)}" ${value === key ? 'selected' : ''}>${esc(label)}</option>`).join('');
}

function selectHtml(name, label, options, value, { required = true, placeholder = 'Выберите', hint = '' } = {}) {
  return `<div class="field"><label>${esc(label)}${required ? ' *' : ''}</label>
    <select class="select" name="${name}" ${required ? 'required' : ''}>
      <option value="">${placeholder}</option>${optionsHtml(options, value)}
    </select>${hint ? `<div class="tiny muted">${hint}</div>` : ''}</div>`;
}

function inputHtml(name, label, value, { type = 'text', required = true, placeholder = '', textarea = false, rows = 3, hint = '' } = {}) {
  return `<div class="field"><label>${esc(label)}${required ? ' *' : ''}</label>
    ${textarea ? `<textarea class="textarea" name="${name}" rows="${rows}" ${required ? 'required' : ''} placeholder="${esc(placeholder)}">${esc(value || '')}</textarea>` : `<input class="input" type="${type}" name="${name}" value="${esc(value || '')}" ${required ? 'required' : ''} placeholder="${esc(placeholder)}" />`}
    ${hint ? `<div class="tiny muted">${hint}</div>` : ''}</div>`;
}

function otherField(name, selectName, label, value, placeholder = 'Укажите') {
  return `<div class="field" data-other-field="${selectName}"><label>${esc(label)}</label><input class="input" name="${name}" value="${esc(value || '')}" placeholder="${esc(placeholder)}" data-other-for="${selectName}" /></div>`;
}

function otherCheckField(name, groupName, label, value, placeholder = 'Укажите') {
  return `<div class="field" data-other-check-field="${groupName}"><label>${esc(label)}</label><input class="input" name="${name}" value="${esc(value || '')}" placeholder="${esc(placeholder)}" data-other-check="${groupName}" /></div>`;
}

function checkGroup(name, options, selected, { min = 0, max = 99, label = '', hint = '' } = {}) {
  const chosen = Array.isArray(selected) ? selected : [];
  return `<div class="check-group" data-check-group data-min="${min}" data-max="${max}" data-label="${esc(label)}">
    ${hint ? `<div class="tiny muted" style="margin-bottom:8px">${esc(hint)}</div>` : ''}
    <div class="check-grid">${Object.entries(options).map(([key, text]) => `<label class="check-card">
      <input type="checkbox" name="${name}" value="${key}" ${chosen.includes(key) ? 'checked' : ''}>
      <span class="check-box">${icon('check', 12)}</span><span>${esc(text)}</span>
    </label>`).join('')}</div>
  </div>`;
}

function stepHtml(step, title, body) {
  return `<section class="survey-step ${step === 1 ? '' : 'hidden'}" data-step="${step}">
    <div class="survey-step-head"><span class="survey-step-num">${String(step).padStart(2, '0')}</span><div><div class="survey-step-title">${esc(title)}</div><div class="tiny muted">Шаг ${step} из ${STEP_TITLES.length}</div></div></div>
    ${body}
  </section>`;
}

function admissionDocsHtml(data) {
  const docs = data.documents || [];
  const cards = Object.entries(ADMISSION_DOCS).map(([kind, meta]) => {
    const uploaded = docs.filter((doc) => doc.kind === kind);
    return `<div class="admission-upload-card" data-admission-upload data-admission-kind="${kind}" data-admission-required="1">
      <div class="between" style="gap:10px;align-items:flex-start">
        <div><div class="admission-upload-title">${esc(meta.label)} <span class="req-star">*</span></div><div class="tiny muted">${esc(meta.hint)}</div></div>
        <span class="chip ${uploaded.length ? 'green' : 'gold'}">${uploaded.length ? 'загружено' : 'обязательно'}</span>
      </div>
      <div class="admission-file-list">
        ${uploaded.map((doc) => `<div class="admission-file" data-admission-file="${doc.id}">
          <a href="${esc(doc.fileUrl)}" target="_blank" rel="noopener">${icon('document', 13)} ${esc(doc.name)}</a>
          <button type="button" class="file-remove" data-remove-admission="${doc.id}" aria-label="Удалить документ">${icon('close', 14)}</button>
        </div>`).join('')}
      </div>
      <label class="btn btn-sm btn-ghost upload-label">${icon('upload', 14)} Загрузить ${meta.multiple ? 'файлы' : 'файл'}
        <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" ${meta.multiple ? 'multiple' : ''} data-admission-input="${kind}" />
      </label>
    </div>`;
  }).join('');
  return `<div class="admission-upload-grid">${cards}</div>
    <div class="tiny muted" style="margin-top:14px">Форматы: PDF, JPG, PNG. До 20 МБ на файл. Документы можно загрузить несколько раз для паспорта и дополнительных документов.</div>`;
}

function formHtml(data, ctx) {
  const survey = data.survey;
  const a = survey?.answers || {};
  const p = data.profile || {};
  const value = (key) => a[key] ?? '';
  const programs = data.programs || [];
  const courses = data.courses || [];
  const queryProgram = Number(ctx?.query?.get('program')) || '';
  const queryCourse = Number(ctx?.query?.get('course')) || '';
  const programId = queryProgram || survey?.programId || '';
  const courseId = queryCourse || survey?.courseId || '';
  const fullName = value('fullName') || p.fullName || '';
  const phone = value('phone') || p.phone || '';
  const email = value('email') || p.email || '';
  const city = value('city') || p.city || '';

  const sections = [
    stepHtml(1, STEP_TITLES[0], `<div class="form-grid">
      ${inputHtml('fullName', 'Фамилия, имя, отчество', fullName)}
      ${inputHtml('phone', 'Телефон', phone)}
      ${inputHtml('email', 'Email', email, { type: 'email' })}
      ${inputHtml('city', 'Город', city)}
      ${selectHtml('preferredContact', 'Предпочтительный способ связи', CONTACTS, value('preferredContact'), { required: false, placeholder: 'Не имеет значения' })}
      ${selectHtml('programId', 'Программа', Object.fromEntries(programs.map((item) => [String(item.id), item.title])), String(programId), { required: false, placeholder: 'Без привязки к программе' })}
      ${selectHtml('courseId', 'Отдельный курс', Object.fromEntries(courses.map((item) => [String(item.id), item.title])), String(courseId), { required: false, placeholder: 'Не выбран' })}
    </div>`),
    stepHtml(2, STEP_TITLES[1], `<div class="form-grid">
      ${inputHtml('companyName', 'Название компании', value('companyName'), { placeholder: 'Как называется ваш бизнес' })}
      ${selectHtml('industry', 'Отрасль', INDUSTRIES, value('industry'))}
      ${otherField('industryOther', 'industry', 'Другая отрасль', value('industryOther'))}
      ${selectHtml('businessYears', 'Сколько лет существует бизнес', YEARS, value('businessYears'))}
      ${selectHtml('revenue', 'Выручка за последний год', REVENUE, value('revenue'))}
      ${selectHtml('headcount', 'Численность сотрудников', HEADCOUNT, value('headcount'))}
      ${selectHtml('structure', 'Структура бизнеса', STRUCTURE, value('structure'))}
      ${otherField('structureOther', 'structure', 'Другая структура', value('structureOther'))}
      ${selectHtml('geography', 'География', GEOGRAPHY, value('geography'))}
      ${selectHtml('ownership', 'Ваша доля владения', OWNERSHIP, value('ownership'))}
      ${selectHtml('partners', 'Есть ли партнёры по бизнесу', PARTNERS, value('partners'))}
    </div>`),
    stepHtml(3, STEP_TITLES[2], `<div class="form-grid">
      ${selectHtml('ownerRole', 'Какую роль вы сейчас занимаете в бизнесе', OWNER_ROLE, value('ownerRole'))}
      ${otherField('ownerRoleOther', 'ownerRole', 'Другая роль', value('ownerRoleOther'))}
      ${selectHtml('opsTime', 'Сколько времени тратите на операционную деятельность', OPS_TIME, value('opsTime'))}
      ${selectHtml('hiredDirector', 'Есть ли наёмный директор / управляющий', HIRED, value('hiredDirector'))}
      ${selectHtml('decisions', 'Как вы принимаете ключевые решения', DECISIONS, value('decisions'))}
      ${otherField('decisionsOther', 'decisions', 'Другой способ принимать решения', value('decisionsOther'))}
      <div class="span-2">${inputHtml('delegation', 'Что вы делаете сами, а что делегировано', value('delegation'), { textarea: true, rows: 3, placeholder: '2–3 предложения' })}</div>
    </div>`),
    stepHtml(4, STEP_TITLES[3], `${checkGroup('pains', PAINS, a.pains, { min: 3, max: 5, label: 'Главные проблемы', hint: 'Выберите 3–5 главных проблем в бизнесе' })}
      <div class="form-grid" style="margin-top:14px">
        ${otherCheckField('painsOther', 'pains', 'Другая проблема', value('painsOther'))}
        <div class="span-2">${inputHtml('mainProblem', 'Опишите главную проблему своими словами', value('mainProblem'), { textarea: true, rows: 4, placeholder: '3–5 предложений' })}</div>
        <div class="span-2">${inputHtml('tried', 'Что вы уже пробовали, чтобы её решить', value('tried'), { textarea: true, rows: 3, placeholder: '2–3 предложения' })}</div>
        <div class="span-2">${inputHtml('obstacles', 'Что мешает решить её сейчас', value('obstacles'), { textarea: true, rows: 3, placeholder: '2–3 предложения' })}</div>
      </div>`),
    stepHtml(5, STEP_TITLES[4], `<div class="form-grid">
      ${selectHtml('reporting', 'Есть ли у вас управленческая отчётность', REPORTING, value('reporting'))}
      ${selectHtml('financialModel', 'Есть ли финансовая модель бизнеса', FIN_MODEL, value('financialModel'))}
      ${selectHtml('financeOwner', 'Кто ведёт финансы', FIN_OWNER, value('financeOwner'))}
      ${otherField('financeOther', 'financeOwner', 'Кто ещё ведёт финансы', value('financeOther'))}
      ${selectHtml('breakEven', 'Знаете ли вы точку безубыточности бизнеса', BREAKEVEN, value('breakEven'))}
    </div>
    <div style="margin-top:14px">${checkGroup('regularCounts', COUNTS, a.regularCounts, { min: 1, max: 10, label: 'Что вы считаете регулярно', hint: 'Можно выбрать несколько вариантов' })}</div>
    ${otherCheckField('countsOther', 'regularCounts', 'Другой регулярный показатель', value('countsOther'))}`),
    stepHtml(6, STEP_TITLES[5], `<div class="form-grid">
      ${selectHtml('mainGoal', 'Что для вас сейчас главное', MAIN_GOAL, value('mainGoal'))}
      ${otherField('mainGoalOther', 'mainGoal', 'Другая главная задача', value('mainGoalOther'))}
      ${selectHtml('goalResult', 'Какой результат хотите получить через 12–18 месяцев', GOAL_RESULT, value('goalResult'))}
      ${otherField('goalResultOther', 'goalResult', 'Другой результат', value('goalResultOther'))}
      ${selectHtml('approach', 'Что из перечисленного вам ближе', APPROACH, value('approach'), { required: true })}
      <div class="span-2">${inputHtml('goal2027', 'Есть ли у вас конкретная цель на 2027 год', value('goal2027'), { textarea: true, rows: 2, placeholder: '1–2 предложения' })}</div>
      <div class="span-2">${inputHtml('firstChange', 'Что вы хотите изменить в бизнесе в первую очередь', value('firstChange'), { textarea: true, rows: 3, placeholder: '2–3 предложения' })}</div>
    </div>`),
    stepHtml(7, STEP_TITLES[6], `<div class="form-grid">
      ${selectHtml('priorLearning', 'Проходили ли вы ранее бизнес-обучение', LEARNING, value('priorLearning'))}
      ${otherField('priorLearningOther', 'priorLearning', 'Другое обучение', value('priorLearningOther'))}
      ${selectHtml('format', 'Какой формат обучения вам подходит', FORMAT, value('format'))}
      ${selectHtml('hours', 'Сколько часов в неделю готовы уделять обучению', HOURS, value('hours'))}
      <div class="span-2">${inputHtml('liked', 'Что вам понравилось в предыдущем обучении', value('liked'), { required: false, textarea: true, rows: 2, placeholder: 'По желанию, 1–2 предложения' })}</div>
      <div class="span-2">${inputHtml('disliked', 'Что не понравилось', value('disliked'), { required: false, textarea: true, rows: 2, placeholder: 'По желанию, 1–2 предложения' })}</div>
    </div>`),
    stepHtml(8, STEP_TITLES[7], `${checkGroup('specializations', SPECIALIZATIONS, a.specializations, { min: 4, max: 4, label: 'Модули специализации', hint: 'Выберите ровно 4 модуля, которые вам интересны' })}
      <div class="form-grid" style="margin-top:14px">
        ${inputHtml('moduleExclude', 'Есть ли модуль, который вы точно НЕ хотите проходить', value('moduleExclude'), { required: false, textarea: true, rows: 2, placeholder: 'По желанию' })}
        ${selectHtml('defaultSetConsent', 'Готовы ли вы, чтобы куратор предложил вам набор по умолчанию', { yes: 'Да, предложите набор по умолчанию', no: 'Нет, я хочу выбрать сам' }, value('defaultSetConsent'))}
      </div>
      <div class="lesson-note" style="margin-top:14px"><div class="t">Как формируется набор</div><div class="x">Куратор сверит ваш предварительный выбор с матрицей сегментов и предложит финальный набор из 4 модулей специализации.</div></div>`),
    stepHtml(9, STEP_TITLES[8], `<div class="form-grid">
      ${selectHtml('referral', 'Как вы узнали о программе', REFERRAL, value('referral'), { required: false, placeholder: 'По желанию' })}
      ${otherField('referralOther', 'referral', 'Другой источник', value('referralOther'))}
      <div class="span-2">${inputHtml('curatorQuestions', 'Есть ли у вас вопросы к куратору', value('curatorQuestions'), { required: false, textarea: true, rows: 3, placeholder: 'По желанию' })}</div>
    </div>
    <label class="consent-line"><input type="checkbox" name="consentPersonalData" required ${a.consentPersonalData ? 'checked' : ''}><span>Согласен на обработку персональных данных *</span></label>
    <label class="consent-line"><input type="checkbox" name="consentMarketing" ${a.consentMarketing ? 'checked' : ''}><span>Согласен на получение информационных рассылок</span></label>`),
    stepHtml(10, STEP_TITLES[9], admissionDocsHtml(data))
  ];

  return `<div class="page-head">
      <div>
        <div class="eyebrow">${icon('clipboard', 13)} Поступление в ICMC</div>
        <div class="h1">Анкета при поступлении на программу MBA</div>
        <div class="sub">Программы ICMC созданы для собственников бизнеса. Анкета занимает 15–20 минут: она поможет определить сегмент, подобрать модули и сформировать бизнес-задачи по данным анкеты. В конце потребуется загрузить копии паспорта, СНИЛС и документов об образовании. Все вопросы со звёздочкой обязательны.</div>
      </div>
      <div class="row wrap"><a class="btn btn-ghost" href="#/dashboard">${icon('arrow-left', 14)} В кабинет</a></div>
    </div>
    <div class="onboarding-layout">
      <form class="card card-pad onboarding-form" id="onboarding-form" novalidate>
        <div class="survey-top">
          <div class="survey-progress"><i id="survey-progress-bar"></i></div>
          <div class="between small muted"><span id="survey-step-label">Шаг 1 из 10</span><span>Обязательные вопросы отмечены *</span></div>
        </div>
        ${sections.join('')}
        <div class="survey-nav">
          <button class="btn btn-ghost" type="button" data-survey-prev>${icon('arrow-left', 14)} Назад</button>
          <button class="btn btn-primary" type="button" data-survey-next>Далее ${icon('arrow-right', 14)}</button>
          <button class="btn btn-primary" type="submit" data-survey-submit hidden>${icon('sparkles', 15)} Сформировать маршрут</button>
        </div>
      </form>
      <aside class="onboarding-side">
        <div class="card card-pad">
          <div class="card-title">${icon('layers', 18)} Как используется анкета</div>
          <div class="onboarding-benefit">${icon('users', 16)}<div><b>Сегментация</b><span>Ответы 6.1, 6.2 и 6.3 определяют сегмент: операционщик, рост или трансформатор.</span></div></div>
          <div class="onboarding-benefit">${icon('book-open', 16)}<div><b>Подбор модулей</b><span>Выбор в блоке 8 и согласие на набор по умолчанию ложатся в основу финального набора из 4 модулей специализации.</span></div></div>
          <div class="onboarding-benefit">${icon('edit', 16)}<div><b>Бизнес-задачи по данным анкеты</b><span>Отрасль, выручка, структура, проблема и финансы используются в бизнес-задачах каждого модуля.</span></div></div>
          <div class="onboarding-benefit">${icon('chat', 16)}<div><b>Подготовка куратора</b><span>Ответы помогают куратору подготовиться к первому разговору.</span></div></div>
        </div>
        <div class="card card-pad" style="margin-top:14px">
          <div class="small muted" style="line-height:1.65">Данные не передаются третьим лицам и используются только для организации обучения. Анкету можно заполнить один раз и позже изменить.</div>
        </div>
      </aside>
    </div>`;
}

function showStep(form, step) {
  const steps = qsa('.survey-step', form);
  steps.forEach((section) => section.classList.toggle('hidden', Number(section.dataset.step) !== step));
  const label = qs('#survey-step-label', form);
  const bar = qs('#survey-progress-bar', form);
  if (label) label.textContent = `Шаг ${step} из ${steps.length}`;
  if (bar) bar.style.width = `${Math.round((step / steps.length) * 100)}%`;
  const prev = qs('[data-survey-prev]', form);
  const next = qs('[data-survey-next]', form);
  const submit = qs('[data-survey-submit]', form);
  if (prev) prev.hidden = step === 1;
  if (next) next.hidden = step === steps.length;
  if (submit) submit.hidden = step !== steps.length;
  form.dataset.step = String(step);
  form.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function syncOtherFields(form) {
  qsa('[data-other-for]', form).forEach((input) => {
    const select = form.elements[input.dataset.otherFor];
    const active = select && select.value === 'other';
    input.required = active;
    const field = input.closest('[data-other-field]');
    if (field) field.classList.toggle('hidden', !active);
  });
  qsa('[data-other-check]', form).forEach((input) => {
    const checked = form.querySelector(`input[name="${input.dataset.otherCheck}"][value="other"]:checked`);
    input.required = !!checked;
    const field = input.closest('[data-other-check-field]');
    if (field) field.classList.toggle('hidden', !checked);
  });
}

function validateStep(form, stepEl, { silent = false } = {}) {
  for (const el of stepEl.querySelectorAll('input[required], select[required], textarea[required]')) {
    if (!el.checkValidity()) {
      el.reportValidity();
      if (!silent) toast('Заполните обязательные поля шага', 'error');
      return false;
    }
  }
  for (const group of stepEl.querySelectorAll('[data-check-group]')) {
    const checked = group.querySelectorAll('input[type=checkbox]:checked').length;
    const min = Number(group.dataset.min || 0);
    const max = Number(group.dataset.max || 99);
    if (checked < min || checked > max) {
      const label = group.dataset.label || 'поле';
      toast(`«${label}»: выберите ${min === max ? min : `от ${min} до ${max}`} вариантов`, 'error');
      return false;
    }
  }
  for (const block of stepEl.querySelectorAll('[data-admission-upload]')) {
    if (!block.querySelector('[data-admission-file]')) {
      const label = ADMISSION_DOCS[block.dataset.admissionKind]?.label || 'документ';
      toast(`Загрузите обязательный документ: ${label}`, 'error');
      return false;
    }
  }
  return true;
}

function answersFromForm(form) {
  const fd = new FormData(form);
  const list = (name) => fd.getAll(name);
  return {
    fullName: fd.get('fullName') || '',
    phone: fd.get('phone') || '',
    email: fd.get('email') || '',
    city: fd.get('city') || '',
    preferredContact: fd.get('preferredContact') || '',
    companyName: fd.get('companyName') || '',
    industry: fd.get('industry') || '',
    industryOther: fd.get('industryOther') || '',
    businessYears: fd.get('businessYears') || '',
    revenue: fd.get('revenue') || '',
    headcount: fd.get('headcount') || '',
    structure: fd.get('structure') || '',
    structureOther: fd.get('structureOther') || '',
    geography: fd.get('geography') || '',
    ownership: fd.get('ownership') || '',
    partners: fd.get('partners') || '',
    ownerRole: fd.get('ownerRole') || '',
    ownerRoleOther: fd.get('ownerRoleOther') || '',
    opsTime: fd.get('opsTime') || '',
    delegation: fd.get('delegation') || '',
    hiredDirector: fd.get('hiredDirector') || '',
    decisions: fd.get('decisions') || '',
    decisionsOther: fd.get('decisionsOther') || '',
    pains: list('pains'),
    painsOther: fd.get('painsOther') || '',
    mainProblem: fd.get('mainProblem') || '',
    tried: fd.get('tried') || '',
    obstacles: fd.get('obstacles') || '',
    reporting: fd.get('reporting') || '',
    regularCounts: list('regularCounts'),
    countsOther: fd.get('countsOther') || '',
    financialModel: fd.get('financialModel') || '',
    financeOwner: fd.get('financeOwner') || '',
    financeOther: fd.get('financeOther') || '',
    breakEven: fd.get('breakEven') || '',
    mainGoal: fd.get('mainGoal') || '',
    mainGoalOther: fd.get('mainGoalOther') || '',
    goalResult: fd.get('goalResult') || '',
    goalResultOther: fd.get('goalResultOther') || '',
    approach: fd.get('approach') || '',
    goal2027: fd.get('goal2027') || '',
    firstChange: fd.get('firstChange') || '',
    priorLearning: fd.get('priorLearning') || '',
    priorLearningOther: fd.get('priorLearningOther') || '',
    liked: fd.get('liked') || '',
    disliked: fd.get('disliked') || '',
    format: fd.get('format') || '',
    hours: fd.get('hours') || '',
    specializations: list('specializations'),
    moduleExclude: fd.get('moduleExclude') || '',
    defaultSetConsent: fd.get('defaultSetConsent') || '',
    referral: fd.get('referral') || '',
    referralOther: fd.get('referralOther') || '',
    curatorQuestions: fd.get('curatorQuestions') || '',
    consentPersonalData: form.elements.consentPersonalData?.checked === true,
    consentMarketing: form.elements.consentMarketing?.checked === true
  };
}

async function uploadAdmissionFiles(form, input) {
  const kind = input.dataset.admissionInput;
  const files = [...(input.files || [])];
  if (!files.length) return;
  const card = input.closest('[data-admission-upload]');
  const list = card?.querySelector('.admission-file-list');
  input.disabled = true;
  try {
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) throw new Error(`Файл «${file.name}» больше 20 МБ`);
      const response = await fetch(`/api/onboarding/documents?kind=${encodeURIComponent(kind)}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'X-File-Name': encodeURIComponent(file.name),
          'Content-Type': file.type || 'application/octet-stream'
        },
        body: file
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'Не удалось загрузить документ');
      list.insertAdjacentHTML(
        'beforeend',
        `<div class="admission-file" data-admission-file="${payload.document.id}">
          <a href="${esc(payload.document.fileUrl)}" target="_blank" rel="noopener">${icon('document', 13)} ${esc(payload.document.name)}</a>
          <button type="button" class="file-remove" data-remove-admission="${payload.document.id}" aria-label="Удалить документ">${icon('close', 14)}</button>
        </div>`
      );
    }
    toast('Документ загружен', 'success');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    input.value = '';
    input.disabled = false;
    updateAdmissionCardState(card);
  }
}

function updateAdmissionCardState(card) {
  if (!card) return;
  const count = card.querySelectorAll('[data-admission-file]').length;
  const chip = card.querySelector('.chip');
  if (chip) {
    chip.className = `chip ${count ? 'green' : 'gold'}`;
    chip.textContent = count ? 'загружено' : 'обязательно';
  }
}

function renderForm(root, ctx, data) {
  root.innerHTML = formHtml(data, ctx);
  const form = qs('#onboarding-form', root);
  showStep(form, 1);
  syncOtherFields(form);
  form.addEventListener('change', (e) => {
    if (e.target.matches('select, input[type="checkbox"]')) syncOtherFields(form);
    const input = e.target.closest('[data-admission-input]');
    if (input) uploadAdmissionFiles(form, input);
  });
  form.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-remove-admission]');
    if (!btn) return;
    try {
      await del(`/api/onboarding/documents/${btn.dataset.removeAdmission}`);
      const card = btn.closest('[data-admission-upload]');
      btn.closest('[data-admission-file]')?.remove();
      updateAdmissionCardState(card);
      toast('Документ удалён', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  qs('[data-survey-next]', form).addEventListener('click', () => {
    const current = Number(form.dataset.step);
    const stepEl = qs(`.survey-step[data-step="${current}"]`, form);
    if (!validateStep(form, stepEl)) return;
    showStep(form, current + 1);
  });
  qs('[data-survey-prev]', form).addEventListener('click', () => {
    const current = Number(form.dataset.step);
    if (current > 1) showStep(form, current - 1);
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const steps = qsa('.survey-step', form);
    for (const stepEl of steps) {
      if (!validateStep(form, stepEl, { silent: true })) {
        showStep(form, Number(stepEl.dataset.step));
        toast('Проверьте обязательные поля на этом шаге', 'error');
        return;
      }
    }
    const btn = qs('[data-survey-submit]', form);
    btn.setAttribute('aria-busy', 'true');
    try {
      const result = await post('/api/onboarding', {
        programId: Number(form.elements.programId?.value) || null,
        courseId: Number(form.elements.courseId?.value) || null,
        answers: answersFromForm(form)
      });
      toast('Анкета сохранена: сегмент и рекомендации сформированы', 'success');
      renderResult(root, ctx, { ...data, ...result });
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
}

function renderResult(root, ctx, data, { canRetake = false } = {}) {
  const s = data.survey;
  const d = s.display || {};
  const program = (data.programs || []).find((p) => p.id === s.programId);
  const course = (data.courses || []).find((c) => c.id === s.courseId);
  const specs = d.specializations || '';
  root.innerHTML = `<div class="page-head">
      <div>
        <div class="eyebrow">${icon('sparkles', 13)} Анкета заполнена</div>
        <div class="h1">Сегмент, рекомендации и материал для куратора</div>
        <div class="sub">Ответы сохранены. Рекомендованный набор предварительный: куратор сверит его с матрицей сегментов.</div>
      </div>
      <div class="row wrap"><a class="btn btn-ghost" href="#/dashboard">${icon('arrow-left', 14)} В кабинет</a>${canRetake ? `<button class="btn btn-ghost" id="retake-survey">${icon('edit', 14)} Изменить анкету</button>` : ''}</div>
    </div>
    <div class="onboarding-result">
      <div class="card card-pad segment-card">
        <div class="segment-icon">${icon(SEGMENT_ICON[s.segment] || 'compass', 24)}</div>
        <div class="grow">
          <div class="eyebrow">Ваш сегмент</div>
          <div class="h2" style="margin-top:8px">${esc(s.segmentLabel)}</div>
          <div class="small muted" style="margin-top:8px;line-height:1.65">${esc(s.segmentDescription || '')}</div>
          <div class="row wrap" style="margin-top:14px"><span class="chip cyan">${esc(d.mainGoal || '')}</span><span class="chip">${esc(d.revenue || '')}</span><span class="chip">${esc(d.industry || '')}</span></div>
        </div>
      </div>

      ${s.businessAnalysis ? `<div class="card card-pad analysis-card" style="margin-top:18px">
        <div class="between wrap"><div class="card-title">${icon('chart', 18)} Бизнес-анализ анкеты</div><span class="chip">предварительный</span></div>
        ${businessAnalysisHtml(s.businessAnalysis)}
      </div>` : ''}

      <div class="dash-grid" style="margin-top:18px">
        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-head"><div><div class="card-title">${icon('book-open', 18)} Рекомендованный набор модулей</div><div class="card-sub">${s.recommendedCourses.length ? 'Предварительный набор из 4 модулей специализации — куратор сверит его с сегментом' : 'В каталоге пока нет опубликованных курсов'}</div></div></div>
            ${specs ? `<div class="tiny muted" style="margin-bottom:10px">Ваш выбор: ${esc(specs)}</div>` : ''}
            ${s.recommendedCourses.length ? `<div class="program-list">${s.recommendedCourses.map((c) => `<a class="onboarding-rec" href="#/course/${esc(c.slug)}">
              <div class="program-color" style="--c:#22D3EE">${icon('book-open', 17)}</div>
              <div class="grow"><b>${esc(c.title)}</b><div class="tiny muted" style="margin-top:3px">${esc(c.reason)}</div></div>
              ${icon('chevron-right', 16)}
            </a>`).join('')}</div>` : emptyState('book-open', 'Курсы ещё загружаются', 'После публикации новых курсов рекомендации появятся здесь.')}
          </div>
        </div>
        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-title">${icon('edit', 18)} Бизнес-задача по данным анкеты</div>
            ${s.businessTask ? businessTaskHtml(s.businessTask) : `<div class="onboarding-prompt">${esc(s.generalAssignment || '')}</div>`}
            ${s.personalAssignments?.length ? `<div class="tiny muted" style="margin-top:14px">Бизнес-задачи по данным анкеты привязаны к модулям и появятся внутри курсов.</div>` : ''}
          </div>
          <div class="card card-pad" style="margin-top:14px">
            <div class="card-title">${icon('compass', 18)} Следующий шаг</div>
            ${program ? `<a class="btn btn-primary btn-block" href="#/program/${esc(program.slug)}">${icon('layers', 15)} Открыть программу</a>` : course ? `<a class="btn btn-primary btn-block" href="#/course/${esc(course.slug)}">${icon('book-open', 15)} Открыть курс</a>` : `<a class="btn btn-primary btn-block" href="#/catalog">${icon('compass', 15)} Перейти в каталог</a>`}
            <div class="tiny muted" style="margin-top:10px">Куратор подготовит рекомендации к первому разговору.</div>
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
