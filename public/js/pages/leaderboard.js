import { get, patch, refreshMe, state } from '../api.js';
import { avatarHtml, esc, fmtNum, icon, qs, toast } from '../ui.js';

export async function render(root, ctx) {
  const data = await get('/api/leaderboard');
  ctx?.setTitle('Рейтинг студентов', '');
  const me = data.items.find((i) => i.id === state.user.id);
  const hidden = data.me.hideLeaderboard;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Сообщество ICMC</div>
        <div class="h1" style="margin-top:8px">Рейтинг студентов</div>
        <div class="sub">Опыт начисляется за уроки, тесты, проекты и активность в сообществе. Рейтинг обновляется в реальном времени.</div>
      </div>
      <button class="btn btn-ghost" id="toggle-hide">${icon(hidden ? 'eye' : 'eye', 15)} ${hidden ? 'Показывать меня в рейтинге' : 'Скрыть меня из рейтинга'}</button>
    </div>

    <div class="dash-grid" style="grid-template-columns:1.7fr 1fr">
      <div class="card card-pad">
        <div class="card-head"><div><div class="card-title">${icon('trophy', 18)} Топ-20 студентов</div><div class="card-sub">${data.items.length} участников</div></div><span class="chip gold">${data.me.xp} XP у вас</span></div>
        <div class="table-wrap">
          <table class="leader-table">
            <thead><tr><th>Место</th><th>Студент</th><th>Звание</th><th>Серия</th><th style="text-align:right">XP</th></tr></thead>
            <tbody>
              ${data.items.map((s) => `<tr class="${s.id === state.user.id ? 'me' : ''}">
                <td><div class="rank-medal ${s.rank <= 3 ? 'r' + s.rank : ''}">${s.rank}</div></td>
                <td><div class="row" style="gap:10px">${avatarHtml(s.name, s.avatar_hue, 'sm')}<div><div style="font-weight:700">${esc(s.name)}${s.id === state.user.id ? ' <span class="tiny muted">вы</span>' : ''}</div><div class="tiny muted">${esc(s.city || 'ICMC')} · ${s.certs} док.</div></div></div></td>
                <td><span class="chip" style="border-color:${s.level.color}55;color:${s.level.color}">${esc(s.level.name)}</span></td>
                <td><span class="small muted">${icon('flame', 12)} ${s.streak}</span></td>
                <td style="text-align:right;font-weight:800;font-variant-numeric:tabular-nums">${fmtNum(s.xp)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
        ${hidden ? `<div class="lesson-note" style="margin-top:16px"><div class="t">Вы скрыты из рейтинга</div><div class="x">Другие студенты не видят вас в таблице. Включите отображение, чтобы участвовать в рейтинге потока.</div></div>` : ''}
      </div>

      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px">${icon('user', 18)} Ваша позиция</div>
          <div class="center" style="padding:10px 0 16px">
            <div class="display" style="font-size:44px;color:var(--gold)">${data.me.rank ? '#' + data.me.rank : '—'}</div>
            <div class="small muted">${data.me.rank ? 'в общем рейтинге школы' : hidden ? 'рейтинг скрыт' : 'пока нет данных'}</div>
          </div>
          <div class="between small"><span class="muted">Опыт</span><b>${fmtNum(data.me.xp)} XP</b></div>
          <div class="between small" style="margin-top:8px"><span class="muted">Звание</span><b>${esc(state.user.level.name)}</b></div>
          <div class="between small" style="margin-top:8px"><span class="muted">Документов</span><b>${me ? me.certs : 0}</b></div>
          <a class="btn btn-primary btn-sm btn-block" style="margin-top:14px" href="#/learning">${icon('play', 14)} Заработать XP</a>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px">${icon('sparkles', 18)} За что дают XP</div>
          ${[
            ['Завершение урока', '+60'],
            ['Сданный тест', '+120'],
            ['Проверенный проект', '+100'],
            ['Завершение курса', '+300'],
            ['Достижение', '+50…1000']
          ].map(([l, v]) => `<div class="between small" style="padding:6px 0"><span class="muted">${l}</span><b class="gold">${v}</b></div>`).join('')}
        </div>
      </div>
    </div>`;

  qs('#toggle-hide', root)?.addEventListener('click', async () => {
    try {
      await patch('/api/me', { hideLeaderboard: !hidden });
      await refreshMe();
      toast(!hidden ? 'Вы скрыты из рейтинга' : 'Вы снова в рейтинге', 'success');
      await render(root, ctx);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}
