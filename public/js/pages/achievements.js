import { get } from '../api.js';
import { esc, icon, progressRing } from '../ui.js';

const BADGE_ICONS = { play: 'play', planet: 'planet', hammer: 'settings', compass: 'compass', wallet: 'wallet', target: 'target', flame: 'flame', cap: 'cap', medal: 'medal', chat: 'chat' };

export async function render(root, ctx) {
  const data = await get('/api/achievements');
  ctx?.setTitle('Достижения', '');
  const pct = Math.round((data.unlocked / Math.max(1, data.total)) * 100);
  const lv = data.level;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Геймификация</div>
        <div class="h1" style="margin-top:8px">Достижения и звания</div>
        <div class="sub">Бейджи выдаются за учебные действия, серии и завершённые программы. Часть бейджей открывает доступ к сообществу.</div>
      </div>
      <span class="chip gold">${icon('trophy', 14)} ${data.unlocked} из ${data.total}</span>
    </div>

    <div class="dash-hero" style="grid-template-columns:1.4fr .9fr">
      <div class="card card-pad" style="display:flex;gap:26px;align-items:center;flex-wrap:wrap">
        ${progressRing(pct, 128, '#f5c451', 'коллекция')}
        <div class="grow" style="min-width:220px">
          <div class="eyebrow">Текущее звание</div>
          <div class="h1" style="font-size:28px;margin-top:6px;color:${lv.color}">${esc(lv.name)}</div>
          <div class="small muted" style="margin-top:6px">${data.xp} XP · ${lv.next ? `до звания «${lv.next}» осталось ${lv.nextAt - data.xp} XP` : 'максимальное звание'}</div>
          <div class="progress" style="margin-top:12px"><i style="width:${lv.progress}%"></i></div>
        </div>
      </div>
      <div class="card card-pad">
        <div class="card-title" style="margin-bottom:12px">${icon('chart', 18)} Лестница званий</div>
        ${[
          { name: 'Курсант', min: 0, color: '#8FA3BF' },
          { name: 'Исследователь', min: 600, color: '#22D3EE' },
          { name: 'Капитан', min: 1600, color: '#8B5CF6' },
          { name: 'Командор', min: 3200, color: '#F5C451' },
          { name: 'Легенда', min: 6000, color: '#FF7AC6' }
        ].map((l, i) => `<div class="between" style="padding:7px 0;${data.xp >= l.min ? '' : 'opacity:.4'}">
          <span class="row small" style="gap:8px"><span style="width:8px;height:8px;border-radius:50%;background:${l.color}"></span>${l.name}</span>
          <span class="tiny muted">${l.min} XP</span>
        </div>`).join('')}
      </div>
    </div>

    <div class="ach-grid" style="margin-top:22px">
      ${data.items.map((a) => `<div class="ach-card ${a.unlocked ? 'unlocked' : 'locked'}">
        <div class="ach-medal">${icon(BADGE_ICONS[a.icon] || 'award', 28)}</div>
        <div class="t">${esc(a.title)}</div>
        <div class="d">${esc(a.description)}</div>
        <div class="xp">${a.unlocked ? `+${a.xp} XP` : `награда ${a.xp} XP`}</div>
      </div>`).join('')}
    </div>`;
}
