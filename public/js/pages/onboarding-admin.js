import { get } from '../api.js';
import { emptyState, esc, fmtDate, icon } from '../ui.js';

const GOALS = {
  strategy: 'Стратегия и рост',
  finance: 'Финансы',
  marketing: 'Маркетинг и продажи',
  team: 'Команда и HR',
  operations: 'Операции',
  digital: 'Цифра и AI',
  product: 'Продукт',
  projects: 'Проекты',
  legal: 'Право',
  english: 'Английский'
};

const SEGMENTS = {
  owner_smb: 'Собственник малого бизнеса',
  owner_growth: 'Собственник растущего бизнеса',
  owner_transform: 'Собственник в трансформации',
  startup_founder: 'Основатель стартапа',
  top_manager: 'Топ-менеджер'
};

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
        <div class="sub">Ответы слушателей, определённые сегменты, рекомендации по модулям и персональные задания.</div>
      </div>
    </div>
    <div id="onboarding-stats" style="margin-bottom:18px"><div class="kpi-grid">${cards}</div></div>
    <div class="card">
      ${data.surveys?.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Слушатель</th><th>Сегмент</th><th>Цели</th><th>Программа</th><th>Рекомендации</th><th>Дата</th></tr></thead>
        <tbody>${data.surveys.map((s) => `<tr>
          <td><div style="font-weight:700">${esc(s.name)}</div><div class="tiny muted">${esc(s.email)}</div></td>
          <td><span class="chip cyan">${esc(s.segmentLabel)}</span></td>
          <td><div class="row wrap">${(s.answers.goals || []).map((g) => `<span class="chip">${esc(GOALS[g] || g)}</span>`).join('')}</div></td>
          <td>${s.programTitle ? esc(s.programTitle) : '<span class="muted">Не выбрана</span>'}</td>
          <td><span class="small muted">${s.recommendedCount} модулей · ${s.personalCount} заданий</span></td>
          <td><span class="tiny muted">${fmtDate(s.updatedAt, { year: true })}</span></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('clipboard', 'Анкет пока нет', 'Слушатели заполнят анкету при поступлении или в личном кабинете.')}
    </div>`;
}
