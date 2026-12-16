import { get } from '../api.js';
import { businessAnalysisHtml, businessTaskHtml, emptyState, esc, fmtDate, icon, openModal } from '../ui.js';

const SEGMENTS = {
  A: 'Сегмент A · Операционщик',
  B: 'Сегмент B · Рост',
  C: 'Сегмент C · Трансформатор',
  hybrid: 'Гибрид · нужен разбор куратора'
};

function row(label, value) {
  return `<div class="curator-row"><span>${esc(label)}</span><b>${value ? esc(value) : '<span class="muted">—</span>'}</b></div>`;
}

function curatorModal(survey) {
  const d = survey.display || {};
  return `<div class="modal-head">
      <div><div class="modal-title">${esc(survey.name)}</div><div class="modal-sub">${esc(survey.segmentLabel)} · ${esc(survey.email)}</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <div class="curator-body">
      <div class="curator-segment">
        <span class="chip cyan">${esc(survey.segmentLabel)}</span>
        ${survey.programTitle ? `<span class="chip">${esc(survey.programTitle)}</span>` : ''}
        <span class="tiny muted">Обновлена ${fmtDate(survey.updatedAt, { year: true })}</span>
      </div>
      <h4>Контактные данные</h4>
      ${row('ФИО', d.fullName)}${row('Телефон', d.phone)}${row('Email', d.email)}${row('Город', d.city)}${row('Предпочтительная связь', d.preferredContact)}
      <h4>О бизнесе</h4>
      ${row('Компания', d.companyName)}${row('Отрасль', d.industry)}${row('Возраст бизнеса', d.businessYears)}${row('Выручка', d.revenue)}${row('Сотрудники', d.headcount)}${row('Структура', d.structure)}${row('География', d.geography)}${row('Доля владения', d.ownership)}${row('Партнёры', d.partners)}
      <h4>Роль собственника</h4>
      ${row('Роль', d.ownerRole)}${row('Время на операционку', d.opsTime)}${row('Что делает сам / делегировано', d.delegation)}${row('Наёмный директор', d.hiredDirector)}${row('Ключевые решения', d.decisions)}
      <h4>Боли и вызовы</h4>
      ${row('Главные проблемы', d.pains)}${row('Главная проблема', d.mainProblem)}${row('Что уже пробовали', d.tried)}${row('Что мешает', d.obstacles)}
      <h4>Цифры и отчётность</h4>
      ${row('Управленческая отчётность', d.reporting)}${row('Что считается регулярно', d.regularCounts)}${row('Финмодель', d.financialModel)}${row('Кто ведёт финансы', d.financeOwner)}${row('Точка безубыточности', d.breakEven)}
      <h4>Цели 12–18 месяцев</h4>
      ${row('Что главное', d.mainGoal)}${row('Желаемый результат', d.goalResult)}${row('Подход', d.approach)}${row('Цель на 2027', d.goal2027)}${row('Первое изменение', d.firstChange)}
      <h4>Опыт обучения</h4>
      ${row('Предыдущее обучение', d.priorLearning)}${row('Что понравилось', d.liked)}${row('Что не понравилось', d.disliked)}${row('Формат', d.format)}${row('Часов в неделю', d.hours)}
      <h4>Специализация</h4>
      ${row('Выбранные модули', d.specializations)}${row('Не хочет проходить', d.moduleExclude)}${row('Согласие на набор по умолчанию', d.defaultSetConsent === 'yes' ? 'да' : 'нет')}
      <h4>Дополнительно</h4>
      ${row('Источник', d.referral)}${row('Вопросы куратору', d.curatorQuestions)}${row('Согласие на обработку ПД', d.consentPersonalData ? 'да' : 'нет')}${row('Рассылки', d.consentMarketing ? 'да' : 'нет')}
      <h4>Бизнес-анализ анкеты</h4>
      ${businessAnalysisHtml(survey.businessAnalysis)}
      <h4>Бизнес-задача по данным анкеты</h4>
      ${survey.businessTask ? businessTaskHtml(survey.businessTask) : `<div class="onboarding-prompt">${esc(survey.generalAssignment || '—')}</div>`}
      <h4>Предварительный набор модулей</h4>
      ${(survey.recommendedCourses || []).length ? `<div class="program-list">${survey.recommendedCourses.map((c) => `<div class="onboarding-rec"><div class="program-color" style="--c:#22D3EE">${icon('book-open', 17)}</div><div class="grow"><b>${esc(c.title)}</b><div class="tiny muted">${esc(c.reason)}</div></div></div>`).join('')}</div>` : '<div class="small muted">Курсы ещё не загружены</div>'}
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-close>Закрыть</button></div>`;
}

export async function render(root, ctx) {
  const data = await get('/api/admin/onboarding');
  ctx?.setTitle('Анкеты слушателей', 'Администрирование');
  const cards = Object.entries(SEGMENTS).map(([key, label]) => `<div class="kpi">
    <div class="k-icon">${icon('users', 17)}</div>
    <div class="k-val">${data.stats.bySegment[key] || 0}</div>
    <div class="k-lbl">${esc(label)}</div>
  </div>`).join('');
  root.innerHTML = `<div class="page-head">
      <div>
        <div class="eyebrow">${icon('clipboard', 13)} Сегментация слушателей</div>
        <div class="h1">Анкеты поступления</div>
        <div class="sub">Ответы слушателей, сегменты, предварительные наборы модулей и материалы для первого разговора куратора.</div>
      </div>
    </div>
    <div style="margin-bottom:18px"><div class="kpi-grid">${cards}</div></div>
    <div class="card">
      ${data.surveys?.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Слушатель</th><th>Сегмент</th><th>Бизнес</th><th>Главная проблема</th><th>Рекомендации</th><th></th></tr></thead>
        <tbody>${data.surveys.map((s) => `<tr>
          <td><div style="font-weight:700">${esc(s.name)}</div><div class="tiny muted">${esc(s.email)}</div></td>
          <td><span class="chip cyan">${esc(s.segmentLabel)}</span></td>
          <td><div>${esc(s.display?.companyName || '—')}</div><div class="tiny muted">${esc(s.display?.industry || '')}${s.display?.revenue ? ' · ' + esc(s.display.revenue) : ''}</div></td>
          <td><div class="small muted">${esc((s.display?.mainProblem || '').slice(0, 110))}${(s.display?.mainProblem || '').length > 110 ? '…' : ''}</div></td>
          <td><span class="small muted">${s.recommendedCount} модулей · ${s.personalCount} бизнес-задач</span></td>
          <td><button class="btn btn-sm btn-ghost" data-curator="${s.id}">${icon('chat', 14)} Карточка куратора</button></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('clipboard', 'Анкет пока нет', 'Слушатели заполнят анкету при поступлении или в личном кабинете.')}
    </div>`;
  root.querySelectorAll('[data-curator]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const survey = data.surveys.find((item) => String(item.id) === btn.dataset.curator);
      if (survey) openModal(curatorModal(survey), { wide: true });
    });
  });
}
