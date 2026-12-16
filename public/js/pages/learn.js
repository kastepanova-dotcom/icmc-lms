import { get, post, refreshMe } from '../api.js';
import {
  businessTaskHtml, courseIcon, emptyState, esc, fmtDate, fmtMoney, fmtTime, icon, kindIcon, kindLabel, plural, progressRing, qs, qsa, toast
} from '../ui.js';
import { purchaseCourse } from '../purchase.js';

function blocksHtml(blocks) {
  return (blocks || [])
    .map((b) => {
      if (b.t === 'h') return `<h2>${esc(b.text)}</h2>`;
      if (b.t === 'p') return `<p>${esc(b.text)}</p>`;
      if (b.t === 'list') return `<ul>${(b.items || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
      if (b.t === 'quote') return `<blockquote>«${esc(b.text)}»${b.author ? `<span class="author">— ${esc(b.author)}</span>` : ''}</blockquote>`;
      if (b.t === 'note') return `<div class="lesson-note"><div class="t">${esc(b.title)}</div><div class="x">${esc(b.text)}</div></div>`;
      if (b.t === 'stats') return `<div class="stats">${(b.items || []).map((s) => `<div class="stat"><div class="v">${esc(s.v)}</div><div class="l">${esc(s.l)}</div></div>`).join('')}</div>`;
      if (b.t === 'link') {
        let host = '';
        try { host = new URL(b.url).hostname.replace(/^www\./, ''); } catch {}
        return `<a class="lesson-resource" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">
          <span class="resource-icon">${icon('link', 18)}</span>
          <span class="grow"><span class="resource-title">${esc(b.title || host || 'Материал')}</span>${b.text ? `<span class="resource-text">${esc(b.text)}</span>` : ''}<span class="resource-url">${esc(host || b.url)}</span></span>
          ${icon('external', 15)}
        </a>`;
      }
      return '';
    })
    .join('');
}

function videoBlock(url, lesson) {
  const safe = esc(url);
  let parsed;
  try { parsed = new URL(url); } catch { parsed = null; }
  if (!parsed) {
    return `<div class="video-link-card"><div class="row"><span class="resource-icon">${icon('video', 18)}</span><div class="grow"><b>Видеоматериал</b><div class="tiny muted">Ссылка на видео</div></div><a class="btn btn-sm btn-primary" href="${safe}" target="_blank" rel="noopener">Открыть</a></div></div>`;
  }
  const host = parsed.hostname.replace(/^www\./, '');
  const path = parsed.pathname;
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(path)) {
    return `<div class="video-shell native"><video controls preload="metadata" src="${safe}"></video></div>`;
  }
  let embed = null;
  if (host === 'youtu.be') embed = `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
  else if (host.endsWith('youtube.com')) {
    embed = parsed.pathname.startsWith('/embed/') ? url : parsed.searchParams.get('v') ? `https://www.youtube.com/embed/${parsed.searchParams.get('v')}` : null;
  } else if (host.endsWith('vk.com') || host.endsWith('vkvideo.ru') || host.endsWith('vk.ru')) {
    if (parsed.pathname.startsWith('/video_ext')) embed = url;
    else {
      const m = parsed.pathname.match(/^\/video(-?\d+)_(\d+)/);
      if (m) embed = `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2`;
    }
  } else if (host === 'kinescope.io') {
    const id = parsed.pathname.split('/').filter(Boolean).pop();
    if (id) embed = `https://kinescope.io/embed/${id}`;
  } else if (host.endsWith('rutube.ru')) {
    const m = parsed.pathname.match(/\/video\/([a-z0-9]+)/i);
    if (m) embed = `https://rutube.ru/play/embed/${m[1]}`;
  }
  if (embed) {
    return `<div class="video-shell video-facade" data-video-facade data-embed="${esc(embed)}" data-title="${esc(lesson.title)}" role="button" tabindex="0" aria-label="Смотреть видео">
      <div class="video-canvas"><div class="grid-lines"></div></div>
      <div class="video-center">
        <div class="tag">${esc(host)} · видео</div>
        <button class="play-btn" aria-label="Смотреть видео">${icon('play', 30)}</button>
        <div class="cap">Смотреть видео${lesson.duration ? ' · ' + lesson.duration + ' мин' : ''}</div>
      </div>
    </div>
    <div class="tiny muted" style="margin-top:6px">${icon('video', 12)} ${esc(host)} · <a href="${safe}" target="_blank" rel="noopener">открыть в новом окне</a></div>`;
  }
  return `<div class="video-link-card"><div class="row"><span class="resource-icon">${icon('video', 18)}</span><div class="grow"><b>Видеоматериал</b><div class="tiny muted">${esc(host)}</div></div><a class="btn btn-sm btn-primary" href="${safe}" target="_blank" rel="noopener">Открыть видео ${icon('external', 13)}</a></div></div>`;
}

function demoVideoBlock(lesson) {
  return `<div class="video-shell" data-player>
    <div class="video-canvas"><div class="grid-lines"></div></div>
    <div class="video-center" data-video-center>
      <div class="tag">ICMC · видеолекция</div>
      <button class="play-btn" data-play aria-label="Воспроизвести">${icon('play', 30)}</button>
      <div class="cap">Демо-плеер · ${lesson.duration} мин · запись лекции</div>
    </div>
    <div class="video-bar">
      <span class="time" data-current>00:00</span>
      <div class="track"><i data-track style="width:0%"></i></div>
      <span class="time" data-total>${String(Math.floor((lesson.duration * 60) / 60)).padStart(2, '0')}:00</span>
    </div>
  </div>`;
}

function sidebarHtml(course, modules, activeId) {
  const flat = modules.flatMap((m) => m.lessons);
  const completed = flat.filter((l) => l.completed).length;
  return `<aside class="card learn-side">
    <a class="row small muted" href="#/learn/${course.slug}" style="margin-bottom:14px">${icon('arrow-left', 14)} К курсу</a>
    <div class="course-line">${courseIcon(course.icon, course.color, 'sm')}<div class="name grow">${esc(course.title)}</div></div>
    <div class="between tiny muted"><span>Прогресс</span><span>${completed}/${flat.length}</span></div>
    <div class="progress"><i style="width:${course.enrollment?.progress || 0}%"></i></div>
    <div style="margin-top:16px">
      ${modules.map((m) => `<div class="learn-mod">
        <div class="learn-mod-title">${esc(m.title)}</div>
        ${m.lessons.map((l, i) => `<a class="lesson-link ${l.id === activeId ? 'active' : ''} ${l.completed ? 'done' : ''} ${l.locked ? 'locked' : ''}" href="#/lesson/${l.id}">
          <span class="idx">${l.completed ? icon('check', 11) : i + 1}</span>
          <span class="t grow">${esc(l.title)}</span>
          ${l.locked ? icon('lock', 12) : ''}
        </a>`).join('')}
      </div>`).join('')}
    </div>
    <div class="divider"></div>
    <div class="tiny muted" style="line-height:1.6">${icon('help', 13)} Вопрос по уроку — задайте куратору в чате курса.</div>
    <a class="btn btn-ghost btn-sm btn-block" style="margin-top:9px" href="#/chats">${icon('chat', 14)} Открыть чат</a>
  </aside>`;
}

export async function render(root, ctx) {
  const action = ctx?.action;
  const param = ctx?.params?.[0];
  if (action === 'lesson') return renderLesson(root, ctx, Number(param));
  if (action === 'preview') return renderLesson(root, ctx, Number(param), { preview: true });
  return renderOverview(root, ctx, param);
}

async function renderOverview(root, ctx, slug) {
  let data;
  try {
    data = await get(`/api/learn/${encodeURIComponent(slug)}`);
  } catch (err) {
    if (err.status === 402) {
      return paywall(root, err, slug);
    }
    throw err;
  }
  const { course, modules, enrollment, nextLessonId } = data;
  const flat = modules.flatMap((m) => m.lessons);
  const completed = flat.filter((l) => l.completed).length;
  ctx?.setTitle(course.title, 'Курс');
  root.innerHTML = `
    <div class="row" style="margin-bottom:18px"><a class="btn btn-ghost btn-sm" href="#/learning">${icon('arrow-left', 14)} Мои курсы</a></div>
    <div class="card course-banner" style="--c:${esc(course.color)}">
      <div class="between wrap" style="gap:24px">
        <div class="grow" style="min-width:260px">
          <div class="row wrap" style="gap:8px"><span class="chip violet">${esc(course.category)}</span><span class="chip">${esc(course.level)}</span>${enrollment?.status === 'completed' ? '<span class="chip green">Курс завершён</span>' : '<span class="chip gold">В процессе</span>'}</div>
          <h1 style="margin-top:14px">${esc(course.title)}</h1>
          <p class="desc">${esc(course.subtitle || '')}</p>
          <div class="meta">
            <div class="meta-item">${icon('book-open', 15)} ${completed} из ${flat.length} уроков</div>
            <div class="meta-item">${icon('clock', 15)} ${course.hours} часов</div>
            ${enrollment?.grade ? `<div class="meta-item">${icon('award', 15)} оценка ${enrollment.grade}/5</div>` : ''}
          </div>
          <div class="row wrap" style="margin-top:20px">
            ${nextLessonId ? `<a class="btn btn-primary" href="#/lesson/${nextLessonId}">${icon('play', 15)} ${completed ? 'Продолжить курс' : 'Начать обучение'}</a>` : `<a class="btn btn-primary" href="#/documents">${icon('certificate', 15)} Документы</a>`}
            <a class="btn btn-ghost" href="#/chats">${icon('chat', 15)} Чат</a>
          </div>
        </div>
        <div class="center">${progressRing(enrollment?.progress || 0, 132, course.color || '#8b5cf6')}</div>
      </div>
    </div>

    <div class="dash-grid" style="margin-top:20px">
      <div class="card card-pad">
        <div class="card-head"><div><div class="card-title">${icon('list', 18)} Программа курса</div><div class="card-sub">${modules.length} модулей · ${flat.length} уроков</div></div></div>
        <div class="syllabus">
          ${modules.map((m, mi) => `<div class="module-block">
            <div class="module-head"><div class="num">${String(mi + 1).padStart(2, '0')}</div><div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${esc(m.summary || '')}</div></div></div>
            ${m.lessons.map((l) => `<a class="lesson-row" href="#/lesson/${l.id}">
              <span class="kind">${icon(kindIcon(l.kind), 15)}</span>
              <span class="grow">${esc(l.title)} <span class="tiny muted" style="margin-left:6px">${kindLabel(l.kind)}${l.submission?.status === 'pending' ? ' · на проверке' : ''}</span></span>
              ${l.completed ? `<span class="chip green">${icon('check', 11)} пройден</span>` : l.locked ? `<span class="lock">${icon('lock', 14)}</span>` : `<span class="chip">${l.duration} мин</span>`}
              <span class="small muted">${icon('chevron-right', 14)}</span>
            </a>`).join('')}
          </div>`).join('')}
        </div>
      </div>
      <div class="dash-col">
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:14px">${icon('award', 18)} Итоги курса</div>
          <div class="between small" style="padding:9px 0"><span class="muted">Оценка</span><b>${enrollment?.grade ? enrollment.grade + ' / 5' : '—'}</b></div>
          <div class="between small" style="padding:9px 0"><span class="muted">Кэшбэк</span><b class="gold">${enrollment?.cashback_paid ? fmtMoney(enrollment.cashback_paid) : 'после завершения'}</b></div>
          <div class="between small" style="padding:9px 0"><span class="muted">Документ</span><b>${enrollment?.status === 'completed' ? 'сертификат' : 'после завершения'}</b></div>
          <div class="between small" style="padding:9px 0"><span class="muted">Доступ</span><b>бессрочный</b></div>
          ${enrollment?.status === 'completed' ? `<a class="btn btn-gold btn-block" style="margin-top:14px" href="#/documents">${icon('certificate', 15)} Открыть документы</a>` : `<div class="tiny muted" style="margin-top:12px;line-height:1.6">Сертификат и кэшбэк начисляются после прохождения всех уроков и проверки итогового проекта.</div>`}
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px">${icon('users', 18)} Поток и куратор</div>
          <div class="small muted" style="line-height:1.65">Вы учитесь в потоке Бизнес-школы ICMC. Куратор ответит на вопросы по программе в чате, преподаватель проверит итоговый проект.</div>
          <a class="btn btn-ghost btn-sm btn-block" style="margin-top:12px" href="#/chats">${icon('chat', 14)} Написать куратору</a>
        </div>
      </div>
    </div>`;
}

function paywall(root, err, slug) {
  root.innerHTML = `<div class="card card-pad" style="max-width:560px;margin:60px auto;text-align:center">
    <div style="width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:rgba(139,92,246,.14);color:#c4b5fd;margin:0 auto 16px">${icon('lock', 30)}</div>
    <div class="h2">Курс ещё не открыт</div>
    <p class="muted small" style="margin:10px 0 20px">${esc(err.message)}. Откройте доступ в каталоге — после оплаты все уроки и чат курса станут доступны.</p>
    <a class="btn btn-primary" href="#/catalog">Перейти в каталог</a>
  </div>`;
}

function testPreviewHtml(test) {
  return `<div class="test-shell" data-test-preview>
    <div class="between" style="margin-bottom:6px">
      <div class="h3">${icon('target', 18)} Проверочный тест</div>
      <span class="chip">порог ${test.passScore}% · попыток ${test.attempts}${test.timeLimit ? ' · ' + test.timeLimit + ' мин' : ''}</span>
    </div>
    <div class="small muted" style="margin-bottom:8px">Предпросмотр теста. Ответы и проверка станут доступны студенту после публикации.</div>
    ${test.questions.map((q, qi) => `<div class="test-q">
      <div class="qh"><span class="num">${qi + 1}</span><span>${esc(q.q)}${q.type === 'multiple' ? ' <span class="tiny muted">(несколько вариантов)</span>' : ''}</span></div>
      ${q.type === 'text'
        ? `<textarea class="textarea" rows="3" disabled placeholder="Развёрнутый ответ…"></textarea>`
        : q.options.map((opt, oi) => `<label class="option"><input type="${q.type === 'multiple' ? 'checkbox' : 'radio'}" disabled /><span>${esc(opt)}</span></label>`).join('')}
    </div>`).join('')}
  </div>`;
}

async function renderLesson(root, ctx, lessonId, { preview = false } = {}) {
  let data;
  try {
    data = await get(`/api/lessons/${lessonId}`);
  } catch (err) {
    if (err.status === 402) return paywall(root, err);
    throw err;
  }
  const { lesson, course, module, completed, submission, attempts, prevLessonId, nextLessonId, index, total, personalAssignment, businessTask } = data;
  const learn = await get(`/api/learn/${course.slug}`);
  const activeModule = learn.modules.find((m) => m.id === lesson.moduleId);
  ctx?.setTitle(lesson.title, course.title);

  const transcript = lesson.transcript || [];
  const test = lesson.test;
  const assignment = lesson.assignment;
  const testPassed = completed && !!test;

  root.innerHTML = `
  <div class="learn-shell">
    ${sidebarHtml(course, learn.modules, lesson.id)}
    <div class="learn-main">
      ${preview ? `<div class="preview-banner">
        ${icon('eye', 17)}
        <div class="grow"><b>Предпросмотр урока</b><span>Так урок увидят студенты после публикации. Проверка теста, отправка задания и завершение урока отключены.</span></div>
        <a class="btn btn-sm btn-ghost" href="#/teacher/lesson/${lesson.id}">Вернуться в конструктор</a>
      </div>` : ''}
      <div class="lesson-head">
        <div class="row small muted">
          <span>${esc(course.title)}</span>${icon('chevron-right', 13)}<span>${esc(activeModule?.title || '')}</span>
        </div>
        <div class="row">
          <span class="chip">Урок ${index} из ${total}</span>
          ${completed ? `<span class="chip green">${icon('check', 11)} завершён</span>` : ''}
        </div>
      </div>

      <article class="card lesson-body">
        <div class="lesson-kicker">
          <span class="chip violet">${icon(kindIcon(lesson.kind), 13)} ${kindLabel(lesson.kind)}</span>
          <span class="chip">${icon('clock', 13)} ${lesson.duration} мин</span>
          ${lesson.isFree ? '<span class="chip green">Открытый урок</span>' : ''}
        </div>
        <h1>${esc(lesson.title)}</h1>
        <div class="small muted" style="margin-top:10px">${esc(lesson.summary || '')}</div>

        ${lesson.videoUrl ? videoBlock(lesson.videoUrl, lesson) : lesson.kind === 'video' ? demoVideoBlock(lesson) : ''}
        ${transcript.length ? `<div class="transcript">
          <div class="transcript-head"><div class="row small"><b>${icon('document', 14)} Транскрипт лекции</b><span class="tiny muted">автоматическая расшифровка</span></div><a class="tiny muted" href="#/lesson/${lesson.id}" data-download-transcript>${icon('download', 13)} TXT</a></div>
          <div class="transcript-body">${transcript.map((cue) => `<div class="transcript-cue" data-seek="${cue.sec}"><span class="tm">${esc(cue.time)}</span><span>${esc(cue.text)}</span></div>`).join('')}</div>
        </div>` : ''}

        <div class="lesson-content">${blocksHtml(lesson.content)}</div>
        ${attachmentsHtml(lesson.attachments)}

        ${test ? (preview ? testPreviewHtml(test) : `
        <div class="test-shell" data-test data-passed="${testPassed ? '1' : '0'}">
          <div class="between" style="margin-bottom:6px">
            <div class="h3">${icon('target', 18)} Проверочный тест</div>
            <span class="chip">порог ${test.passScore}% · попыток ${test.attempts}${test.timeLimit ? ' · ' + test.timeLimit + ' мин' : ''}</span>
          </div>
          <div class="small muted" style="margin-bottom:8px">${testPassed ? 'Тест уже сдан.' : 'Ответьте на вопросы и нажмите «Проверить». Результат — сразу.'}</div>
          ${testPassed ? `<div class="test-result"><div class="row"><span class="chip green">${icon('check', 12)} тест сдан</span><span class="small muted">Повторная попытка не требуется</span></div></div>` : `
          <form id="test-form">
            ${test.questions.map((q, qi) => `<div class="test-q" data-q="${esc(q.id)}" data-type="${esc(q.type)}">
              <div class="qh"><span class="num">${qi + 1}</span><span>${esc(q.q)}${q.type === 'multiple' ? ' <span class="tiny muted">(несколько вариантов)</span>' : ''}</span></div>
              ${q.type === 'text'
                ? `<textarea class="textarea" name="q-${esc(q.id)}" placeholder="Развёрнутый ответ…"></textarea>`
                : q.options.map((opt, oi) => `<label class="option" data-option="${oi}">
                    <input type="${q.type === 'multiple' ? 'checkbox' : 'radio'}" name="q-${esc(q.id)}" value="${oi}" />
                    <span>${esc(opt)}</span>
                  </label>`).join('')}
            </div>`).join('')}
            <div class="between" style="margin-top:16px">
              <span class="tiny muted">${attempts} ${plural(attempts, ['попытка', 'попытки', 'попыток'])} использовано</span>
              <button class="btn btn-primary" type="submit">Проверить результат</button>
            </div>
          </form>
          <div id="test-result"></div>`}
        </div>`) : ''}

        ${assignment ? renderAssignment(assignment, submission, course, preview, personalAssignment, businessTask) : ''}

        ${!preview && !test && !assignment ? `<div class="divider"></div>
        <div class="between wrap">
          <div class="small muted">${completed ? 'Урок отмечен как пройденный.' : 'Изучили материал? Отметьте урок пройденным — прогресс обновится сразу.'}</div>
          <button class="btn ${completed ? 'btn-ghost' : 'btn-primary'}" id="complete-btn" ${completed ? 'disabled' : ''}>${completed ? icon('check', 15) + ' Урок пройден' : 'Завершить урок'}</button>
        </div>` : ''}
      </article>

      <div class="lesson-nav">
        ${preview
          ? `<a class="btn btn-ghost" href="#/teacher/lesson/${lesson.id}">${icon('arrow-left', 15)} В конструктор</a><a class="btn" href="#/teacher/course/${course.id}">К конструктору курса ${icon('arrow-right', 15)}</a>`
          : `${prevLessonId ? `<a class="btn btn-ghost" href="#/lesson/${prevLessonId}">${icon('arrow-left', 15)} Предыдущий</a>` : '<span></span>'}
        ${nextLessonId ? `<a class="btn" href="#/lesson/${nextLessonId}">Следующий урок ${icon('arrow-right', 15)}</a>` : `<a class="btn" href="#/learn/${course.slug}">К программе курса ${icon('arrow-right', 15)}</a>`}`}
      </div>
    </div>
  </div>`;

  bindVideo(root, lesson);
  bindVideoFacade(root);
  if (!preview) {
    bindTest(root, lesson, ctx, testPassed, attempts);
    bindAssignment(root, lesson, ctx, submission);
    qs('#complete-btn', root)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.setAttribute('aria-busy', 'true');
    try {
      await post(`/api/lessons/${lesson.id}/complete`, {});
      await refreshMe();
      toast('+60 XP. Урок завершён.', 'success');
      if (nextLessonId) location.hash = `#/lesson/${nextLessonId}`;
      else await renderLesson(root, ctx, lesson.id);
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
  }
  qs('[data-download-transcript]', root)?.addEventListener('click', (e) => {
    e.preventDefault();
    const text = transcript.map((c) => `[${c.time}] ${c.text}`).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${lesson.title}-transcript.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

function bindVideoFacade(root) {
  qsa('[data-video-facade]', root).forEach((facade) => {
    const open = () => {
      const embed = facade.dataset.embed;
      if (!embed) return;
      const title = facade.dataset.title || 'Видео урока';
      facade.outerHTML = `<div class="video-shell native"><iframe src="${esc(embed)}" title="${esc(title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>`;
    };
    facade.addEventListener('click', open);
    facade.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
  });
}

function bindVideo(root, lesson) {
  const player = qs('[data-player]', root);
  if (!player) return;
  const play = qs('[data-play]', root);
  const track = qs('[data-track]', root);
  const cur = qs('[data-current]', root);
  const center = qs('[data-video-center]', root);
  const total = Math.max(60, (lesson.duration || 10) * 60);
  let seconds = 0;
  let timer = null;
  const renderTime = () => {
    const m = String(Math.floor(seconds / 60)).padStart(2, '0');
    const s = String(Math.floor(seconds % 60)).padStart(2, '0');
    if (cur) cur.textContent = `${m}:${s}`;
    if (track) track.style.width = `${Math.min(100, (seconds / total) * 100)}%`;
  };
  const toggle = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      play.innerHTML = icon('play', 30);
      return;
    }
    play.innerHTML = icon('pause', 30);
    timer = setInterval(() => {
      seconds += 4;
      if (seconds >= total) {
        seconds = total;
        clearInterval(timer);
        timer = null;
        play.innerHTML = icon('play', 30);
        toast('Видеолекция просмотрена. Отметьте урок пройденным.', 'success');
      }
      renderTime();
    }, 400);
  };
  play?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle();
  });
  qsa('[data-seek]', root).forEach((cue) => {
    cue.addEventListener('click', () => {
      seconds = Number(cue.dataset.seek) || 0;
      renderTime();
      toast(`Переход к ${cue.querySelector('.tm').textContent}`, 'info');
    });
  });
  renderTime();
}

function bindTest(root, lesson, ctx, passed, attempts) {
  const form = qs('#test-form', root);
  if (!form || passed) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const answers = [];
    let empty = false;
    qsa('[data-q]', form).forEach((qEl) => {
      const id = qEl.dataset.q;
      const type = qEl.dataset.type;
      if (type === 'text') {
        const value = qEl.querySelector('textarea')?.value.trim() || '';
        if (!value) empty = true;
        answers.push({ id, value });
      } else if (type === 'multiple') {
        const values = qsa('input:checked', qEl).map((i) => Number(i.value));
        if (!values.length) empty = true;
        answers.push({ id, value: values });
      } else {
        const checked = qEl.querySelector('input:checked');
        if (!checked) empty = true;
        answers.push({ id, value: checked ? Number(checked.value) : -1 });
      }
    });
    if (empty) return toast('Ответьте на все вопросы', 'error');
    const btn = form.querySelector('button[type=submit]');
    btn.setAttribute('aria-busy', 'true');
    try {
      const result = await post(`/api/lessons/${lesson.id}/complete`, { answers });
      const box = qs('#test-result', root);
      if (result.passed) {
        box.innerHTML = `<div class="test-result" style="border-color:rgba(52,211,153,.35);background:rgba(52,211,153,.06)">
          <div class="row"><span class="chip green">${icon('check', 12)} Тест сдан</span><b>${result.score}%</b><span class="small muted">+120 XP</span></div>
        </div>`;
        await refreshMe();
        toast('Тест сдан! Прогресс обновлён.', 'success');
        setTimeout(() => renderLesson(root, ctx, lesson.id), 900);
      } else {
        const failed = (result.details || []).filter((d) => d.correct === false).length;
        box.innerHTML = `<div class="test-result" style="border-color:rgba(251,113,133,.35);background:rgba(251,113,133,.06)">
          <div class="row"><span class="chip red">${icon('x-circle', 12)} Тест не сдан</span><b>${result.score}%</b><span class="small muted">ошибок: ${failed} · осталось попыток: ${result.attemptsLeft}</span></div>
          ${(result.details || []).filter((d) => d.correct === false).map((d) => `<div class="tiny muted" style="margin-top:8px">${esc(d.explanation || 'Проверьте материал урока и попробуйте снова.')}</div>`).join('')}
          <button class="btn btn-sm" style="margin-top:10px" id="test-retry">Пройти заново</button>
        </div>`;
        qs('#test-retry', box)?.addEventListener('click', () => renderLesson(root, ctx, lesson.id));
        btn.removeAttribute('aria-busy');
      }
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
}

function attachmentsHtml(files) {
  if (!files || !files.length) return '';
  return `<div class="lesson-attachments">
    <div class="h3" style="margin-bottom:10px">${icon('paperclip', 17)} Материалы урока</div>
    ${files.map((file) => `<a class="file-row" href="${esc(file.url)}" target="_blank" rel="noopener">
      <span class="file-icon">${icon('document', 16)}</span>
      <span class="grow" style="min-width:0"><span class="file-name truncate">${esc(file.name)}</span><span class="file-meta">${Math.max(1, Math.round(file.size / 1024))} КБ</span></span>
      ${icon('download', 15)}
    </a>`).join('')}
  </div>`;
}

function submissionFilesHtml(files) {
  if (!files || !files.length) return '';
  return `<div class="lesson-attachments" style="margin-top:12px">
    <div class="tiny muted" style="margin-bottom:6px">Прикреплённые файлы</div>
    ${files.map((file) => `<a class="file-row" href="${esc(file.url)}" target="_blank" rel="noopener">
      <span class="file-icon">${icon('document', 16)}</span>
      <span class="grow" style="min-width:0"><span class="file-name truncate">${esc(file.name)}</span><span class="file-meta">${Math.max(1, Math.round(file.size / 1024))} КБ</span></span>
      ${icon('download', 15)}
    </a>`).join('')}
  </div>`;
}

function renderAssignment(assignment, submission, course, preview = false, personalAssignment = null, businessTask = null) {
  const promptText = personalAssignment?.prompt || assignment.prompt;
  if (preview) {
    return `<div class="assignment-box">
      <div class="between" style="margin-bottom:6px"><div class="h3">${icon('edit', 18)} Итоговое задание</div><span class="chip">предпросмотр</span></div>
      <div class="prompt">${esc(assignment.prompt)}</div>
      <div class="tiny muted" style="margin-top:10px">Чек-лист проверки</div>
      <div class="criteria">${(assignment.criteria || []).map((c) => `<div>${icon('check-circle', 14)} ${esc(c)}</div>`).join('')}</div>
      <div class="tiny muted">Минимум ${assignment.minWords || 200} слов · максимум ${assignment.maxScore || 100} баллов · срок ${assignment.deadlineDays || 14} дней</div>
      <div class="tiny muted" style="margin-top:12px">Форма отправки и загрузки файлов появится у студента после публикации.</div>
    </div>`;
  }
  const status = submission?.status;
  const existingFiles = submissionFilesHtml(submission?.files);
  const fileField = `<div class="field" style="margin-top:12px"><label>Файлы работы (до 5, необязательно)</label>
      <input class="input" type="file" id="assignment-file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.zip" />
      <div id="assignment-file-list" class="tiny muted" style="margin-top:6px"></div>
      <div class="tiny muted">Файл загружается сразу и прикрепляется к работе при отправке. До 20 МБ.</div>
    </div>`;
  return `<div class="assignment-box">
    <div class="between" style="margin-bottom:6px"><div class="h3">${icon('edit', 18)} Итоговое задание</div>${status ? `<span class="chip ${status === 'graded' ? 'green' : status === 'revision' ? 'red' : 'gold'}">${status === 'graded' ? 'проверено' : status === 'revision' ? 'на доработке' : 'на проверке'}</span>` : ''}</div>
    ${personalAssignment ? `<div class="row wrap" style="margin-bottom:8px"><span class="chip cyan">бизнес-задача по данным анкеты</span></div>` : ''}
    ${businessTask ? businessTaskHtml(businessTask) : `<div class="prompt">${esc(promptText)}</div>`}
    <div class="tiny muted" style="margin-top:10px">Чек-лист проверки</div>
    <div class="criteria">${(assignment.criteria || []).map((c) => `<div>${icon('check-circle', 14)} ${esc(c)}</div>`).join('')}</div>
    <div class="tiny muted">Минимум ${assignment.minWords || 200} слов · максимум ${assignment.maxScore || 100} баллов · срок ${assignment.deadlineDays || 14} дней</div>
    ${submission ? `<div class="submission-box">
      <div class="divider"></div>
      <div class="between"><b class="small">Ваша работа</b><span class="tiny muted">${fmtDate(submission.created_at)} ${fmtTime(submission.created_at)}</span></div>
      <div class="work-text" style="margin-top:10px">${esc(submission.text)}</div>
      ${existingFiles}
      ${submission.status === 'graded' ? `<div class="test-result" style="margin-top:12px"><div class="row"><span class="chip green">Оценка ${submission.grade}/5</span></div><div class="small muted" style="margin-top:8px">${esc(submission.feedback || '')}</div></div>` : ''}
      ${submission.status === 'revision' ? `<div class="test-result" style="margin-top:12px;border-color:rgba(251,113,133,.3)"><div class="small" style="color:#fda4af"><b>Комментарий преподавателя:</b> ${esc(submission.feedback || '')}</div></div>
        <form id="submit-form" style="margin-top:14px"><div class="field"><label>Доработанная работа</label><textarea class="textarea" name="text" required>${esc(submission.text)}</textarea></div>${fileField}<button class="btn btn-primary" type="submit" style="margin-top:12px">Отправить повторно</button></form>` : ''}
    </div>` : `<form id="submit-form" style="margin-top:14px"><div class="field"><label>Текст работы</label><textarea class="textarea" name="text" rows="7" placeholder="Опишите проект, расчёты и выводы…" required></textarea></div>${fileField}<div class="between" style="margin-top:12px"><span class="tiny muted">Можно приложить ссылку на файл в тексте работы</span><button class="btn btn-primary" type="submit">Отправить на проверку</button></div></form>`}
  </div>`;
}

function bindAssignment(root, lesson, ctx, submission) {
  const form = qs('#submit-form', root);
  const uploaded = [];
  const fileInput = qs('#assignment-file', root);
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return toast('Файл больше 20 МБ', 'error');
    if (uploaded.length >= 5) return toast('Не больше 5 файлов', 'error');
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/files`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': file.type || 'application/octet-stream' },
        body: file
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Не удалось загрузить файл');
      uploaded.push(data.file);
      const list = qs('#assignment-file-list', root);
      list.innerHTML = uploaded.map((f) => `${icon('document', 12)} ${esc(f.name)}`).join('<br>');
      toast('Файл прикреплён', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = form.querySelector('textarea')?.value.trim();
    if (!text || text.length < 20) return toast('Опишите работу подробнее', 'error');
    const btn = form.querySelector('button[type=submit]');
    btn.setAttribute('aria-busy', 'true');
    try {
      await post(`/api/lessons/${lesson.id}/submit`, { text, fileIds: uploaded.map((f) => f.id) });
      toast('Работа отправлена на проверку. Оценка появится в разделе «Мои курсы».', 'success');
      await refreshMe();
      await renderLesson(root, ctx, lesson.id);
    } catch (err) {
      toast(err.message, 'error');
      btn.removeAttribute('aria-busy');
    }
  });
}
