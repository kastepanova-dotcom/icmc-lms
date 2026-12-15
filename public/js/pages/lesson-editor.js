import { get, post, patch, del } from '../api.js';
import { confirmDialog, esc, icon, kindLabel, qs, qsa, toast } from '../ui.js';

let questionSeq = 0;

function newQuestion(type = 'single') {
  questionSeq++;
  return {
    id: `q${Date.now().toString(36)}${questionSeq}`,
    type,
    q: '',
    options: type === 'text' ? [] : ['', ''],
    answer: type === 'multiple' ? [] : 0,
    explanation: '',
    points: 1
  };
}

function defaultTest() {
  return { passScore: 70, attempts: 3, timeLimit: 0, showAnswers: true, questions: [newQuestion('single')] };
}

function defaultAssignment() {
  return { prompt: '', criteria: [], maxScore: 100, minWords: 200, deadlineDays: 14 };
}

function blankLesson() {
  return {
    title: '',
    kind: 'text',
    summary: '',
    duration: 15,
    content: [{ t: 'p', text: '' }],
    videoUrl: '',
    test: null,
    assignment: null,
    isFree: false
  };
}

function normalizeLesson(raw) {
  const test = raw.test
    ? {
        passScore: Number(raw.test.passScore) || 70,
        attempts: Number(raw.test.attempts) || 3,
        timeLimit: Number(raw.test.timeLimit) || 0,
        showAnswers: raw.test.showAnswers !== false,
        questions: (raw.test.questions || []).map((q) => ({
          id: q.id || newQuestion(q.type).id,
          type: ['single', 'multiple', 'text'].includes(q.type) ? q.type : 'single',
          q: q.q || '',
          options: Array.isArray(q.options) ? q.options : [],
          answer: q.type === 'multiple' ? (Array.isArray(q.answer) ? q.answer : []) : q.answer ?? 0,
          explanation: q.explanation || '',
          points: Number(q.points) || 1
        }))
      }
    : null;
  const assignment = raw.assignment
    ? {
        prompt: raw.assignment.prompt || '',
        criteria: Array.isArray(raw.assignment.criteria) ? raw.assignment.criteria : [],
        maxScore: Number(raw.assignment.maxScore) || 100,
        minWords: Number(raw.assignment.minWords) || 200,
        deadlineDays: Number(raw.assignment.deadlineDays) || 14
      }
    : null;
  return {
    title: raw.title || '',
    kind: raw.kind || 'text',
    summary: raw.summary || '',
    duration: Number(raw.duration) || 15,
    content: Array.isArray(raw.content) && raw.content.length ? raw.content : [{ t: 'p', text: '' }],
    videoUrl: raw.videoUrl || '',
    test,
    assignment,
    isFree: !!raw.isFree
  };
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let cursor = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (cursor[key] === undefined || cursor[key] === null) cursor[key] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    cursor = cursor[key];
  }
  cursor[parts[parts.length - 1]] = value;
}

function providerLabel(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be' || host.endsWith('youtube.com')) return 'YouTube';
    if (host.endsWith('vk.com') || host.endsWith('vkvideo.ru') || host.endsWith('vk.ru')) return 'VK Video';
    if (host === 'kinescope.io') return 'Kinescope';
    if (host.endsWith('rutube.ru')) return 'Rutube';
    if (/\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(u.pathname)) return 'Видеофайл';
    return host;
  } catch {
    return '';
  }
}

function blockLabel(type) {
  return { p: 'Абзац', h: 'Заголовок', list: 'Список', quote: 'Цитата', note: 'Заметка', link: 'Материал', stats: 'Статистика' }[type] || 'Блок';
}

function blockIcon(type) {
  return { p: 'edit', h: 'heading', list: 'list', quote: 'quote', note: 'info', link: 'link', stats: 'chart' }[type] || 'edit';
}

function blankBlock(type) {
  if (type === 'p') return { t: 'p', text: '' };
  if (type === 'h') return { t: 'h', text: '' };
  if (type === 'list') return { t: 'list', items: [''] };
  if (type === 'quote') return { t: 'quote', text: '', author: '' };
  if (type === 'note') return { t: 'note', title: '', text: '' };
  if (type === 'link') return { t: 'link', title: '', url: '', text: '' };
  return { t: 'p', text: '' };
}

function blockHtml(block, index) {
  const type = block.t;
  let body = '';
  if (type === 'p') {
    body = `<textarea class="textarea" data-model="content.${index}.text" rows="3" placeholder="Текст абзаца…">${esc(block.text || '')}</textarea>`;
  } else if (type === 'h') {
    body = `<input class="input" data-model="content.${index}.text" value="${esc(block.text || '')}" placeholder="Заголовок раздела" />`;
  } else if (type === 'list') {
    body = `<textarea class="textarea" data-list-model="content.${index}.items" rows="4" placeholder="Один пункт на строку">${esc((block.items || []).join('\n'))}</textarea><div class="editor-hint">Каждая строка — отдельный пункт списка.</div>`;
  } else if (type === 'quote') {
    body = `<textarea class="textarea" data-model="content.${index}.text" rows="3" placeholder="Текст цитаты">${esc(block.text || '')}</textarea>
      <div class="field" style="margin-top:8px"><label>Автор</label><input class="input" data-model="content.${index}.author" value="${esc(block.author || '')}" placeholder="Кто сказал" /></div>`;
  } else if (type === 'note') {
    body = `<div class="field"><label>Заголовок заметки</label><input class="input" data-model="content.${index}.title" value="${esc(block.title || '')}" placeholder="Например, Важно" /></div>
      <div class="field" style="margin-top:8px"><label>Текст</label><textarea class="textarea" data-model="content.${index}.text" rows="3" placeholder="Текст заметки">${esc(block.text || '')}</textarea></div>`;
  } else if (type === 'link') {
    body = `<div class="field"><label>Название материала</label><input class="input" data-model="content.${index}.title" value="${esc(block.title || '')}" placeholder="Например, шаблон финмодели" /></div>
      <div class="field" style="margin-top:8px"><label>Ссылка</label><input class="input" type="url" data-model="content.${index}.url" value="${esc(block.url || '')}" placeholder="https://…" /></div>
      <div class="field" style="margin-top:8px"><label>Короткое описание</label><input class="input" data-model="content.${index}.text" value="${esc(block.text || '')}" placeholder="Что внутри и зачем" /></div>`;
  } else if (type === 'stats') {
    body = `<div class="editor-hint">Блок статистики: ${(block.items || []).map((i) => `${esc(i.v)} — ${esc(i.l)}`).join(' · ')}</div>`;
  }
  return `<div class="editor-block" data-block-index="${index}">
    <div class="editor-block-head">
      <span class="label">${esc(blockLabel(type))}</span>
      <div class="row">
        <button class="editor-mini" data-block-move="-1" data-index="${index}" title="Выше">${icon('chevron-up', 13)}</button>
        <button class="editor-mini" data-block-move="1" data-index="${index}" title="Ниже">${icon('chevron-down', 13)}</button>
        <button class="editor-mini danger" data-block-remove="${index}" title="Удалить">${icon('trash', 13)}</button>
      </div>
    </div>
    <div class="editor-block-body">${body}</div>
  </div>`;
}

function fileRowHtml(file) {
  const size = file.size > 1024 * 1024 ? `${(file.size / 1024 / 1024).toFixed(1)} МБ` : `${Math.max(1, Math.round(file.size / 1024))} КБ`;
  return `<div class="file-row">
    <span class="file-icon">${icon('document', 16)}</span>
    <div class="grow" style="min-width:0"><div class="file-name truncate">${esc(file.name)}</div><div class="file-meta">${size}</div></div>
    <a class="icon-btn" style="width:30px;height:30px" href="${esc(file.url)}" target="_blank" rel="noopener" title="Скачать">${icon('download', 14)}</a>
    <button class="editor-mini danger" data-delete-lesson-file="${file.id}" title="Удалить">${icon('trash', 13)}</button>
  </div>`;
}

function attachmentsEditorHtml(editor) {
  if (editor.isNew) {
    return `<div class="editor-attachments" style="margin-top:22px">
      <div class="between"><div class="h3">${icon('paperclip', 17)} Материалы урока</div></div>
      <div class="editor-hint" style="margin-top:6px">Сохраните урок, чтобы прикреплять PDF, документы, таблицы и изображения.</div>
    </div>`;
  }
  return `<div class="editor-attachments" style="margin-top:22px">
    <div class="between wrap" style="gap:10px">
      <div><div class="h3">${icon('paperclip', 17)} Материалы урока</div><div class="editor-hint">PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV, PNG/JPG, ZIP · до 20 МБ</div></div>
      <label class="btn btn-sm btn-ghost" style="cursor:pointer">${icon('upload', 14)} Прикрепить файл
        <input type="file" id="lesson-file-input" hidden accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.zip" />
      </label>
    </div>
    <div id="lesson-files" style="margin-top:10px">${(editor.files || []).map(fileRowHtml).join('') || '<div class="editor-hint">Файлов пока нет.</div>'}</div>
  </div>`;
}

function renderAttachments(container, editor) {
  const host = qs('#lesson-files', container);
  if (host) host.innerHTML = (editor.files || []).map(fileRowHtml).join('') || '<div class="editor-hint">Файлов пока нет.</div>';
}

async function uploadLessonFile(container, editor, file) {
  if (!editor.lessonId) return toast('Сначала сохраните урок', 'error');
  if (file.size > 20 * 1024 * 1024) return toast('Файл больше 20 МБ', 'error');
  try {
    const res = await fetch(`/api/teacher/lessons/${editor.lessonId}/files`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'X-File-Name': encodeURIComponent(file.name),
        'Content-Type': file.type || 'application/octet-stream'
      },
      body: file
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error || 'Не удалось загрузить файл');
    editor.files.push(data.file);
    renderAttachments(container, editor);
    toast('Файл прикреплён', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function contentPanelHtml(editor) {
  const blocks = editor.lesson.content.map(blockHtml).join('');
  return `<div class="editor-section-head">
      <div><h3>Содержание урока</h3><p>Соберите текст из блоков: абзацы, заголовки, списки, цитаты, заметки и ссылки на материалы.</p></div>
      <span class="chip">${editor.lesson.content.length} ${editor.lesson.content.length === 1 ? 'блок' : 'блоков'}</span>
    </div>
    <div class="block-toolbar">
      ${[
        ['p', 'Абзац', 'edit'],
        ['h', 'Заголовок', 'heading'],
        ['list', 'Список', 'list'],
        ['quote', 'Цитата', 'quote'],
        ['note', 'Заметка', 'info'],
        ['link', 'Ссылка', 'link']
      ].map(([type, label, ico]) => `<button class="block-add" data-add-block="${type}">${icon(ico, 14)} ${label}</button>`).join('')}
      <span style="width:1px;background:var(--line);margin:0 3px"></span>
      <button class="block-add" data-tab="video">${icon('video', 14)} Видео</button>
      <button class="block-add" data-tab="test">${icon('target', 14)} Тест</button>
      <button class="block-add" data-tab="assignment">${icon('clipboard', 14)} Домашнее задание</button>
    </div>
    <div id="blocks">${blocks || '<div class="editor-empty">Добавьте первый блок урока.</div>'}</div>
    ${attachmentsEditorHtml(editor)}`;
}

function videoPreviewHtml(url) {
  if (!url.trim()) return `<div class="editor-empty">${icon('video', 26)}<div class="small">Вставьте ссылку на видео — плеер появится в уроке.</div></div>`;
  const safeUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : '';
  if (!safeUrl) return `<div class="editor-empty">${icon('alert', 26)}<div class="small">Ссылка должна начинаться с http:// или https://</div></div>`;
  const provider = providerLabel(safeUrl);
  return `<div class="video-preview-box">
    <div class="row"><span class="resource-icon" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center;background:rgba(139,92,246,.14);color:#c4b5fd">${icon('video', 18)}</span>
      <div class="grow"><b>Видео${provider ? ' · ' + esc(provider) : ''}</b><div class="url">${esc(safeUrl)}</div></div>
      <a class="btn btn-sm btn-ghost" href="${esc(safeUrl)}" target="_blank" rel="noopener">${icon('external', 13)} Открыть</a>
    </div>
    <div class="editor-hint">${provider === 'YouTube' || provider === 'VK Video' || provider === 'Kinescope' || provider === 'Rutube' ? 'Плеер будет встроен на странице урока.' : provider === 'Видеофайл' ? 'Видео будет воспроизводиться в нативном плеере.' : 'Плеер откроется по ссылке в новом окне.'}</div>
  </div>`;
}

function videoPanelHtml(editor) {
  return `<div class="editor-section-head">
      <div><h3>Видео к уроку</h3><p>Вставьте ссылку на Kinescope, VK Video, YouTube, Rutube или прямой MP4/WebM. Видео появится над текстом урока.</p></div>
      ${editor.lesson.videoUrl ? `<button class="btn btn-sm btn-ghost" data-clear-video>${icon('trash', 13)} Убрать видео</button>` : ''}
    </div>
    <div class="field"><label>Ссылка на видео</label><input class="input" type="url" data-model="videoUrl" value="${esc(editor.lesson.videoUrl)}" placeholder="https://kinescope.io/… или https://vk.com/video…" /></div>
    <div class="editor-hint">Поддерживаются YouTube, VK Video, Kinescope, Rutube и прямые файлы MP4/WebM/OGG. Загрузка файлов на сервер в демо не подключена.</div>
    <div id="video-preview">${videoPreviewHtml(editor.lesson.videoUrl)}</div>`;
}

function questionHtml(q, index) {
  const isText = q.type === 'text';
  const options = q.options || [];
  const singleAnswer = Number(q.answer);
  const multiAnswer = Array.isArray(q.answer) ? q.answer.map(Number) : [];
  return `<div class="test-editor-q" data-question-index="${index}">
    <div class="q-head">
      <b>Вопрос ${index + 1}</b>
      <select class="select" data-test-type="${index}" style="width:auto;padding:6px 28px 6px 10px;font-size:12px">
        <option value="single" ${q.type === 'single' ? 'selected' : ''}>Один ответ</option>
        <option value="multiple" ${q.type === 'multiple' ? 'selected' : ''}>Несколько ответов</option>
        <option value="text" ${q.type === 'text' ? 'selected' : ''}>Текстовый ответ</option>
      </select>
      <div class="row">
        <button class="editor-mini" data-test-move="-1" data-q="${index}" title="Выше">${icon('chevron-up', 12)}</button>
        <button class="editor-mini" data-test-move="1" data-q="${index}" title="Ниже">${icon('chevron-down', 12)}</button>
        <button class="editor-mini danger" data-test-remove-q="${index}" title="Удалить вопрос">${icon('trash', 12)}</button>
      </div>
    </div>
    <div class="field"><label>Вопрос</label><textarea class="textarea" data-model="test.questions.${index}.q" rows="2" placeholder="Сформулируйте вопрос">${esc(q.q || '')}</textarea></div>
    ${isText
      ? `<div class="field" style="margin-top:8px"><label>Эталонный ответ (необязательно)</label><input class="input" data-model="test.questions.${index}.answer" value="${esc(q.answer || '')}" placeholder="Пусто — проверяет преподаватель" /><div class="editor-hint">Если оставить пустым, ответ студента попадёт на ручную проверку.</div></div>`
      : `<div style="margin-top:10px">${options.map((opt, oi) => `<div class="option-edit">
          <input type="${q.type === 'multiple' ? 'checkbox' : 'radio'}" name="ans-${index}" value="${oi}" ${q.type === 'multiple' ? (multiAnswer.includes(oi) ? 'checked' : '') : singleAnswer === oi ? 'checked' : ''} ${q.type === 'multiple' ? `data-answer-multi="${index}"` : `data-answer-single="${index}"`} title="Правильный ответ" />
          <input class="input" data-model="test.questions.${index}.options.${oi}" value="${esc(opt)}" placeholder="Вариант ${oi + 1}" />
          <button class="editor-mini danger" data-test-remove-option="${index}" data-option="${oi}" title="Удалить вариант" ${options.length <= 2 ? 'disabled' : ''}>${icon('close', 12)}</button>
        </div>`).join('')}
        <button class="btn btn-sm btn-ghost" data-test-add-option="${index}" ${options.length >= 8 ? 'disabled' : ''}>${icon('plus', 12)} Вариант</button>
        <div class="editor-hint">Отметьте правильный ответ слева от варианта.</div>
      </div>`}
    <div class="editor-subgrid" style="margin-top:10px">
      <div class="field"><label>Баллы</label><input class="input" type="number" min="0.5" max="100" step="0.5" data-model="test.questions.${index}.points" value="${q.points || 1}" /></div>
      <div class="field" style="grid-column:span 2"><label>Пояснение к ответу</label><input class="input" data-model="test.questions.${index}.explanation" value="${esc(q.explanation || '')}" placeholder="Показывается после теста" /></div>
    </div>
  </div>`;
}

function testBodyHtml(test) {
  if (!test) {
    return `<div class="editor-empty">${icon('target', 28)}<div class="h3" style="margin-bottom:6px">Теста пока нет</div><div class="small">Добавьте вопросы с автоматической проверкой. Тест появится под текстом урока.</div><div style="margin-top:14px"><button class="btn btn-primary btn-sm" data-test-create>${icon('plus', 14)} Создать тест</button></div></div>`;
  }
  return `<div class="card" style="padding:16px;background:rgba(255,255,255,.02);margin-bottom:16px">
      <div class="editor-subgrid">
        <div class="field"><label>Проходной балл, %</label><input class="input" type="number" min="0" max="100" data-model="test.passScore" value="${test.passScore}" /></div>
        <div class="field"><label>Попыток</label><input class="input" type="number" min="1" max="20" data-model="test.attempts" value="${test.attempts}" /></div>
        <div class="field"><label>Таймер, мин (0 — без)</label><input class="input" type="number" min="0" max="240" data-model="test.timeLimit" value="${test.timeLimit || 0}" /></div>
      </div>
      <label class="row small muted" style="cursor:pointer;margin-top:12px"><input type="checkbox" data-model="test.showAnswers" ${test.showAnswers ? 'checked' : ''} style="accent-color:var(--violet)" /> Показывать правильные ответы и пояснения после попытки</label>
    </div>
    ${test.questions.map(questionHtml).join('')}
    <div class="row wrap" style="gap:8px;margin-top:6px">
      <button class="btn btn-ghost" data-test-add-q>${icon('plus', 14)} Добавить вопрос</button>
      <button class="btn btn-ghost" data-test-clear>${icon('trash', 14)} Удалить тест</button>
    </div>`;
}

function testPanelHtml(editor) {
  return `<div class="editor-section-head">
      <div><h3>Тест</h3><p>Вопросы с одним или несколькими ответами, а также открытые вопросы для ручной проверки.</p></div>
      <span class="chip">${editor.lesson.test ? editor.lesson.test.questions.length + ' вопр.' : 'не добавлен'}</span>
    </div><div data-test-panel>${testBodyHtml(editor.lesson.test)}</div>`;
}

function assignmentPanelHtml(editor) {
  const a = editor.lesson.assignment;
  if (!a) {
    return `<div class="editor-section-head"><div><h3>Домашнее задание</h3><p>Практическое задание с дедлайном и критериями оценки.</p></div></div>
      <div class="editor-empty">${icon('clipboard', 28)}<div class="h3" style="margin-bottom:6px">Задания пока нет</div><div class="small">Добавьте задание — студент отправит работу, преподаватель проверит и выставит оценку.</div><div style="margin-top:14px"><button class="btn btn-primary btn-sm" data-assignment-create>${icon('plus', 14)} Добавить домашнее задание</button></div></div>`;
  }
  return `<div class="editor-section-head">
      <div><h3>Домашнее задание</h3><p>Студент увидит задание в конце урока и сможет отправить текст работы.</p></div>
      <button class="btn btn-sm btn-ghost" data-assignment-remove>${icon('trash', 13)} Удалить</button>
    </div>
    <div class="field"><label>Формулировка задания</label><textarea class="textarea" data-model="assignment.prompt" rows="4" placeholder="Что нужно сделать, какой результат ожидается">${esc(a.prompt)}</textarea></div>
    <div class="field" style="margin-top:12px"><label>Критерии оценки</label><textarea class="textarea" data-list-model="assignment.criteria" rows="4" placeholder="Один критерий на строку">${esc(a.criteria.join('\n'))}</textarea><div class="editor-hint">По этим критериям преподаватель оценивает работу.</div></div>
    <div class="editor-subgrid" style="margin-top:12px">
      <div class="field"><label>Максимум баллов</label><input class="input" type="number" min="0" max="100" data-model="assignment.maxScore" value="${a.maxScore}" /></div>
      <div class="field"><label>Минимум слов</label><input class="input" type="number" min="0" max="10000" data-model="assignment.minWords" value="${a.minWords}" /></div>
      <div class="field"><label>Дедлайн, дней</label><input class="input" type="number" min="1" max="365" data-model="assignment.deadlineDays" value="${a.deadlineDays}" /></div>
    </div>`;
}

function settingsHtml(editor) {
  const l = editor.lesson;
  return `<div class="card card-pad">
      <div class="card-title" style="margin-bottom:14px">${icon('settings', 18)} Настройки урока</div>
      <div class="field"><label>Название урока</label><input class="input" data-model="title" value="${esc(l.title)}" placeholder="Например, Анализ стейкхолдеров" /></div>
      <div class="field" style="margin-top:12px"><label>Тип урока</label><select class="select" data-model="kind">${['video', 'text', 'test', 'assignment', 'webinar', 'file'].map((kind) => `<option value="${kind}" ${l.kind === kind ? 'selected' : ''}>${kindLabel(kind)}</option>`).join('')}</select></div>
      <div class="field" style="margin-top:12px"><label>Длительность, мин</label><input class="input" type="number" min="1" max="600" data-model="duration" value="${l.duration}" /></div>
      <div class="field" style="margin-top:12px"><label>Краткое описание</label><textarea class="textarea" data-model="summary" rows="2" placeholder="О чём урок">${esc(l.summary)}</textarea></div>
      <label class="row small muted" style="cursor:pointer;margin-top:14px"><input type="checkbox" data-model="isFree" ${l.isFree ? 'checked' : ''} style="accent-color:var(--violet)" /> Открытый урок (превью)</label>
      <div class="editor-save-row"><button class="btn btn-primary" data-save>${icon('check', 15)} Сохранить</button></div>
    </div>
    <div class="card card-pad">
      <div class="card-title" style="margin-bottom:10px">${icon('book-open', 18)} Куда входит урок</div>
      <div class="editor-meta"><b>${esc(editor.course.title)}</b><br>${esc(editor.module?.title || '')}<br>${editor.isNew ? 'Новый урок · черновик курса' : 'Урок №' + (editor.lessonId || '')}</div>
    </div>`;
}

function pageHtml(editor) {
  const l = editor.lesson;
  const tab = editor.tab;
  return `<div class="row small muted" style="margin-bottom:10px">
      <a href="#/teacher/course/${editor.course.id}" data-back>${icon('arrow-left', 14)} ${esc(editor.course.title)}</a>
    </div>
    <div class="page-head">
      <div>
        <div class="eyebrow">Конструктор урока</div>
        <div class="h1">${editor.isNew ? 'Новый урок' : esc(l.title || 'Урок')}</div>
        <div class="sub">${esc(editor.course.title)} · ${esc(editor.module?.title || '')} · ${editor.isNew ? 'создание' : 'редактирование'}</div>
      </div>
      <div class="row wrap">
        <button class="btn btn-ghost" data-back>Отмена</button>
        <button class="btn btn-ghost" data-preview title="Сохранит черновик и откроет урок глазами студента">${icon('eye', 15)} Предпросмотр</button>
        <button class="btn btn-primary" data-save>${icon('check', 15)} Сохранить урок</button>
      </div>
    </div>
    <div class="lesson-editor">
      <div class="card editor-main">
        <div class="tabs editor-tabs">
          <button class="tab ${tab === 'content' ? 'active' : ''}" data-tab="content">${icon('edit', 14)} Контент <span class="count">${l.content.length}</span></button>
          <button class="tab ${tab === 'video' ? 'active' : ''}" data-tab="video">${icon('video', 14)} Видео <span class="count">${l.videoUrl ? '✓' : '—'}</span></button>
          <button class="tab ${tab === 'test' ? 'active' : ''}" data-tab="test">${icon('target', 14)} Тест <span class="count">${l.test ? l.test.questions.length : '—'}</span></button>
          <button class="tab ${tab === 'assignment' ? 'active' : ''}" data-tab="assignment">${icon('clipboard', 14)} Домашнее задание <span class="count">${l.assignment ? '✓' : '—'}</span></button>
        </div>
        <div class="editor-panel ${tab === 'content' ? '' : 'hidden'}" data-panel="content">${contentPanelHtml(editor)}</div>
        <div class="editor-panel ${tab === 'video' ? '' : 'hidden'}" data-panel="video">${videoPanelHtml(editor)}</div>
        <div class="editor-panel ${tab === 'test' ? '' : 'hidden'}" data-panel="test">${testPanelHtml(editor)}</div>
        <div class="editor-panel ${tab === 'assignment' ? '' : 'hidden'}" data-panel="assignment">${assignmentPanelHtml(editor)}</div>
      </div>
      <aside class="editor-side">
        ${settingsHtml(editor)}
        ${editor.isNew ? '' : `<div class="card card-pad"><div class="card-title" style="margin-bottom:10px">${icon('alert', 18)} Опасная зона</div><div class="tiny muted" style="line-height:1.6">Удаление урока уберёт его из структуры курса. Прогресс студентов по этому уроку сохранится в истории.</div><button class="btn btn-danger btn-sm btn-block" style="margin-top:12px" data-delete-lesson>${icon('trash', 14)} Удалить урок</button></div>`}
      </aside>
    </div>`;
}

export async function render(root, ctx) {
  const isNew = ctx.action === 'lesson-new';
  let course;
  let module;
  let lesson;
  let lessonId = null;
  let data = null;
  if (isNew) {
    const courseId = Number(ctx.query.get('course'));
    const moduleId = Number(ctx.query.get('module'));
    if (!courseId || !moduleId) throw new Error('Не указан модуль для нового урока');
    data = await get(`/api/teacher/courses/${courseId}`);
    course = data.course;
    module = (data.modules || []).find((m) => m.id === moduleId);
    if (!module) throw new Error('Модуль не найден');
    lesson = blankLesson();
  } else {
    lessonId = Number(ctx.params[0]);
    data = await get(`/api/teacher/lessons/${lessonId}`);
    course = data.course;
    module = data.module;
    lesson = normalizeLesson(data.lesson);
  }
  const requestedTab = ctx.query.get('tab');
  const files = isNew ? [] : data.files || [];
  const editor = { isNew, lessonId, course, module, lesson, files, tab: ['content', 'video', 'test', 'assignment'].includes(requestedTab) ? requestedTab : 'content', dirty: false, saving: false };
  ctx?.setTitle(isNew ? 'Новый урок' : lesson.title, 'Конструктор урока');
  renderPage(root, ctx, editor);
}

function renderPage(root, ctx, editor) {
  root.innerHTML = `<div id="editor-app">${pageHtml(editor)}</div>`;
  attach(root.querySelector('#editor-app'), ctx, editor, root);
}

function switchTab(container, editor, tab) {
  editor.tab = tab;
  qsa('[data-tab]', container).forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  qsa('[data-panel]', container).forEach((panel) => panel.classList.toggle('hidden', panel.dataset.panel !== tab));
  const route = editor.isNew
    ? `/teacher/lesson/new?course=${editor.course.id}&module=${editor.module.id}`
    : `/teacher/lesson/${editor.lessonId}`;
  try {
    history.replaceState(null, '', `${location.pathname}${location.search}#${route}${route.includes('?') ? '&' : '?'}tab=${tab}`);
  } catch {}
}

function renderBlocks(container, editor) {
  const host = qs('#blocks', container);
  if (!host) return;
  host.innerHTML = editor.lesson.content.map(blockHtml).join('') || '<div class="editor-empty">Добавьте первый блок урока.</div>';
  const count = qs('[data-tab="content"] .count', container);
  if (count) count.textContent = editor.lesson.content.length;
}

function renderTestPanel(container, editor) {
  const host = qs('[data-test-panel]', container);
  if (host) host.innerHTML = testBodyHtml(editor.lesson.test);
  const count = qs('[data-tab="test"] .count', container);
  if (count) count.textContent = editor.lesson.test ? editor.lesson.test.questions.length : '—';
}

function updateVideoPreview(container, editor) {
  const host = qs('#video-preview', container);
  if (host) host.innerHTML = videoPreviewHtml(editor.lesson.videoUrl);
  const count = qs('[data-tab="video"] .count', container);
  if (count) count.textContent = editor.lesson.videoUrl ? '✓' : '—';
}

function markDirty(editor) {
  editor.dirty = true;
}

async function goBack(editor, ctx) {
  if (editor.dirty) {
    const ok = await confirmDialog({
      title: 'Выйти без сохранения?',
      text: 'Изменения урока не сохранены и будут потеряны.',
      confirmText: 'Выйти',
      danger: true
    });
    if (!ok) return;
  }
  location.hash = `#/teacher/course/${editor.course.id}`;
}

async function saveEditor(container, ctx, editor, { preview = false } = {}) {
  if (editor.saving) return;
  const l = editor.lesson;
  if (!String(l.title || '').trim()) {
    toast('Укажите название урока', 'error');
    return;
  }
  for (const [i, block] of l.content.entries()) {
    if (block.t === 'link' && (!block.url || !/^https?:\/\//i.test(block.url))) {
      editor.tab = 'content';
      switchTab(container, editor, 'content');
      toast(`Блок «Материал» №${i + 1}: укажите ссылку http(s)://`, 'error');
      return;
    }
  }
  if (l.test && !l.test.questions.length) l.test = null;
  editor.saving = true;
  qsa('[data-save]', container).forEach((btn) => btn.setAttribute('aria-busy', 'true'));
  try {
    const payload = {
      title: l.title.trim(),
      kind: l.kind,
      summary: l.summary,
      duration: Number(l.duration) || 15,
      content: l.content,
      videoUrl: l.videoUrl,
      test: l.test,
      assignment: l.assignment,
      isFree: !!l.isFree
    };
    if (editor.isNew) {
      const res = await post(`/api/teacher/modules/${editor.module.id}/lessons`, payload);
      toast(preview ? 'Черновик создан — открываю предпросмотр' : 'Урок создан', 'success');
      location.hash = preview ? `#/teacher/lesson/${res.id}/preview` : `#/teacher/course/${editor.course.id}`;
    } else {
      await patch(`/api/teacher/lessons/${editor.lessonId}`, payload);
      editor.dirty = false;
      editor.saving = false;
      if (preview) {
        location.hash = `#/teacher/lesson/${editor.lessonId}/preview`;
        return;
      }
      toast('Урок сохранён', 'success');
      renderPage(document.getElementById('view'), ctx, editor);
    }
  } catch (err) {
    toast(err.message, 'error');
    editor.saving = false;
    qsa('[data-save]', container).forEach((btn) => btn.removeAttribute('aria-busy'));
  }
}

async function deleteLesson(editor) {
  const ok = await confirmDialog({
    title: 'Удалить урок?',
    text: 'Урок и его содержимое будут удалены из курса. Действие нельзя отменить.',
    confirmText: 'Удалить',
    danger: true
  });
  if (!ok) return;
  try {
    await del(`/api/teacher/lessons/${editor.lessonId}`);
    toast('Урок удалён', 'success');
    location.hash = `#/teacher/course/${editor.course.id}`;
  } catch (err) {
    toast(err.message, 'error');
  }
}

function attach(container, ctx, editor, root) {
  container.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) {
      switchTab(container, editor, tab.dataset.tab);
      return;
    }
    const back = e.target.closest('[data-back]');
    if (back) {
      e.preventDefault();
      await goBack(editor, ctx);
      return;
    }
    if (e.target.closest('[data-preview]')) {
      await saveEditor(container, ctx, editor, { preview: true });
      return;
    }
    if (e.target.closest('[data-save]')) {
      await saveEditor(container, ctx, editor);
      return;
    }
    if (e.target.closest('[data-delete-lesson]')) {
      await deleteLesson(editor);
      return;
    }
    const addBlock = e.target.closest('[data-add-block]');
    if (addBlock) {
      editor.lesson.content.push(blankBlock(addBlock.dataset.addBlock));
      markDirty(editor);
      renderBlocks(container, editor);
      return;
    }
    const moveBlock = e.target.closest('[data-block-move]');
    if (moveBlock) {
      const index = Number(moveBlock.dataset.index);
      const target = index + Number(moveBlock.dataset.blockMove);
      if (target < 0 || target >= editor.lesson.content.length) return;
      const [block] = editor.lesson.content.splice(index, 1);
      editor.lesson.content.splice(target, 0, block);
      markDirty(editor);
      renderBlocks(container, editor);
      return;
    }
    const removeBlock = e.target.closest('[data-block-remove]');
    if (removeBlock) {
      editor.lesson.content.splice(Number(removeBlock.dataset.blockRemove), 1);
      if (!editor.lesson.content.length) editor.lesson.content.push(blankBlock('p'));
      markDirty(editor);
      renderBlocks(container, editor);
      return;
    }
    const removeFile = e.target.closest('[data-delete-lesson-file]');
    if (removeFile) {
      try {
        await fetch(`/api/teacher/files/${removeFile.dataset.deleteLessonFile}`, { method: 'DELETE', credentials: 'same-origin' });
        editor.files = editor.files.filter((file) => file.id !== Number(removeFile.dataset.deleteLessonFile));
        renderAttachments(container, editor);
        toast('Файл удалён', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }
    if (e.target.closest('[data-clear-video]')) {
      editor.lesson.videoUrl = '';
      markDirty(editor);
      const input = qs('[data-model="videoUrl"]', container);
      if (input) input.value = '';
      updateVideoPreview(container, editor);
      return;
    }
    if (e.target.closest('[data-test-create]')) {
      editor.lesson.test = defaultTest();
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    if (e.target.closest('[data-test-clear]')) {
      editor.lesson.test = null;
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    if (e.target.closest('[data-test-add-q]')) {
      editor.lesson.test.questions.push(newQuestion('single'));
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    const removeQ = e.target.closest('[data-test-remove-q]');
    if (removeQ) {
      editor.lesson.test.questions.splice(Number(removeQ.dataset.testRemoveQ), 1);
      if (!editor.lesson.test.questions.length) editor.lesson.test = null;
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    const moveQ = e.target.closest('[data-test-move]');
    if (moveQ) {
      const index = Number(moveQ.dataset.q);
      const target = index + Number(moveQ.dataset.testMove);
      if (target < 0 || target >= editor.lesson.test.questions.length) return;
      const [question] = editor.lesson.test.questions.splice(index, 1);
      editor.lesson.test.questions.splice(target, 0, question);
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    const addOption = e.target.closest('[data-test-add-option]');
    if (addOption) {
      const index = Number(addOption.dataset.testAddOption);
      const q = editor.lesson.test.questions[index];
      if (q.options.length < 8) q.options.push('');
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    const removeOption = e.target.closest('[data-test-remove-option]');
    if (removeOption) {
      const index = Number(removeOption.dataset.testRemoveOption);
      const option = Number(removeOption.dataset.option);
      const q = editor.lesson.test.questions[index];
      if (q.options.length <= 2) return;
      q.options.splice(option, 1);
      if (q.type === 'multiple') q.answer = q.answer.map(Number).filter((n) => n !== option).map((n) => (n > option ? n - 1 : n));
      else q.answer = q.answer === option ? 0 : q.answer > option ? q.answer - 1 : q.answer;
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    if (e.target.closest('[data-assignment-create]')) {
      editor.lesson.assignment = defaultAssignment();
      markDirty(editor);
      renderPage(root, ctx, editor);
      return;
    }
    if (e.target.closest('[data-assignment-remove]')) {
      editor.lesson.assignment = null;
      markDirty(editor);
      renderPage(root, ctx, editor);
      return;
    }
  });

  container.addEventListener('input', (e) => {
    const model = e.target.dataset.model;
    if (model) {
      let value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (e.target.type === 'number') value = Number(value);
      setPath(editor.lesson, model, value);
      markDirty(editor);
      if (model === 'videoUrl') updateVideoPreview(container, editor);
      return;
    }
    const listModel = e.target.dataset.listModel;
    if (listModel) {
      setPath(editor.lesson, listModel, String(e.target.value).split('\n').map((line) => line.trim()).filter(Boolean));
      markDirty(editor);
    }
  });

  container.addEventListener('change', (e) => {
    if (e.target.id === 'lesson-file-input') {
      const file = e.target.files?.[0];
      if (file) uploadLessonFile(container, editor, file);
      e.target.value = '';
      return;
    }
    const typeSelect = e.target.closest('[data-test-type]');
    if (typeSelect) {
      const index = Number(typeSelect.dataset.testType);
      const q = editor.lesson.test.questions[index];
      q.type = typeSelect.value;
      if (q.type === 'text') {
        q.options = [];
        q.answer = '';
      } else {
        q.options = q.options.length ? q.options : ['', ''];
        q.answer = q.type === 'multiple' ? [] : 0;
      }
      markDirty(editor);
      renderTestPanel(container, editor);
      return;
    }
    const single = e.target.closest('[data-answer-single]');
    if (single) {
      const index = Number(single.dataset.answerSingle);
      editor.lesson.test.questions[index].answer = Number(single.value);
      markDirty(editor);
      return;
    }
    const multi = e.target.closest('[data-answer-multi]');
    if (multi) {
      const index = Number(multi.dataset.answerMulti);
      const q = editor.lesson.test.questions[index];
      const values = qsa(`input[data-answer-multi="${index}"]:checked`, container).map((input) => Number(input.value));
      q.answer = values.sort((a, b) => a - b);
      markDirty(editor);
      return;
    }
    const model = e.target.dataset.model;
    if (model) {
      let value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (e.target.type === 'number') value = Number(value);
      setPath(editor.lesson, model, value);
      markDirty(editor);
      if (model === 'videoUrl') updateVideoPreview(container, editor);
    }
  });
}
