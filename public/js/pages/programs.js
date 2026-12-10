import { get, patch, post } from '../api.js';
import { emptyState, esc, fmtMoney, fmtNum, icon, openModal, plural, qs, qsa, statusChip, toast } from '../ui.js';

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
};

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .split('')
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export async function render(root, ctx) {
  if (ctx.action === 'program-builder') return renderBuilder(root, ctx);
  return renderList(root, ctx);
}

async function renderList(root, ctx) {
  const data = await get('/api/admin/programs');
  ctx?.setTitle('Программы', 'Администрирование');
  root.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Администрирование · конструктор</div>
        <div class="h1" style="margin-top:8px">Программы</div>
        <div class="sub">Объединяйте курсы в модульные программы: порядок модулей, цена, описание и публикация.</div>
      </div>
      <div class="row wrap" style="gap:8px">
        <a class="btn btn-ghost" href="#/admin/courses">${icon('arrow-left', 14)} Курсы</a>
        <button class="btn btn-primary" id="create-program">${icon('plus', 15)} Новая программа</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="k-icon">${icon('layers', 17)}</div><div class="k-val">${data.stats.total}</div><div class="k-lbl">всего программ</div><div class="k-sub">${data.stats.published} ${plural(data.stats.published, ['опубликована', 'опубликованы', 'опубликовано'])}</div></div>
      <div class="kpi"><div class="k-icon">${icon('book-open', 17)}</div><div class="k-val">${data.stats.courses}</div><div class="k-lbl">курсов в программах</div><div class="k-sub">${data.stats.drafts} ${plural(data.stats.drafts, ['черновик', 'черновика', 'черновиков'])}</div></div>
      <div class="kpi"><div class="k-icon">${icon('users', 17)}</div><div class="k-val">${data.stats.students}</div><div class="k-lbl">${plural(data.stats.students, ['студент', 'студента', 'студентов'])}</div><div class="k-sub">зачислено на программы</div></div>
      <div class="kpi"><div class="k-icon">${icon('archive', 17)}</div><div class="k-val">${data.stats.archived}</div><div class="k-lbl">в архиве</div><div class="k-sub">скрыты из каталога</div></div>
    </div>

    <div class="card card-pad" style="margin-top:18px">
      ${data.programs.length ? `<div class="program-list">${data.programs.map((p) => `<a class="program-row" href="#/admin/program/${p.id}">
        <div class="program-color" style="--c:${esc(p.color || '#8b5cf6')}">${icon('layers', 18)}</div>
        <div class="grow" style="min-width:0">
          <div class="row wrap" style="gap:8px"><b>${esc(p.title)}</b>${statusChip(p.status)}</div>
          <div class="tiny muted" style="margin-top:4px">${esc(p.subtitle || 'Без подзаголовка')} · ${p.courses} ${plural(p.courses, ['модуль', 'модуля', 'модулей'])} · ${p.lessons} ${plural(p.lessons, ['урок', 'урока', 'уроков'])}</div>
        </div>
        <div class="program-row-stat"><b>${p.students}</b><span>${plural(p.students, ['студент', 'студента', 'студентов'])}</span></div>
        <div class="program-row-stat"><b>${fmtMoney(p.price)}</b><span>цена</span></div>
        <span class="btn btn-sm btn-ghost">${icon('settings', 13)} Открыть</span>
      </a>`).join('')}</div>` : emptyState('layers', 'Программ пока нет', 'Создайте программу и добавьте в неё курсы как модули.')}
    </div>`;

  qs('#create-program', root).addEventListener('click', () => openCreate(root, ctx));
}

function openCreate(root, ctx) {
  const { el, close } = openModal(`<div class="modal-head">
      <div><div class="modal-title">Новая программа</div><div class="modal-sub">Сначала создайте карточку, затем добавьте курсы</div></div>
      <button class="icon-btn" data-close>${icon('close', 18)}</button>
    </div>
    <form id="program-create-form">
      <div class="form-grid">
        <div class="field span-2"><label>Название</label><input class="input" name="title" id="program-title" placeholder="Например, Executive MBA: Стратегия" required /></div>
        <div class="field"><label>Slug</label><input class="input" name="slug" id="program-slug" placeholder="executive-mba" required /></div>
        <div class="field"><label>Цена, ₽</label><input class="input" type="number" name="price" min="0" step="1000" value="0" /></div>
        <div class="field span-2"><label>Подзаголовок</label><input class="input" name="subtitle" placeholder="Короткое описание для каталога" /></div>
        <div class="field span-2"><label>Описание</label><textarea class="textarea" name="description" rows="4" placeholder="Чему учит программа, для кого, какой результат…"></textarea></div>
        <div class="field"><label>Часы</label><input class="input" type="number" name="hours" min="0" value="40" /></div>
        <div class="field"><label>Цвет</label><input class="input" type="color" name="color" value="#8b5cf6" style="height:42px;padding:5px" /></div>
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">Создать программу</button></div>
    </form>`);
  const title = el.querySelector('#program-title');
  const slug = el.querySelector('#program-slug');
  let slugTouched = false;
  slug.addEventListener('input', () => { slugTouched = true; });
  title.addEventListener('input', () => { if (!slugTouched) slug.value = slugify(title.value); });
  el.querySelector('#program-create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const res = await post('/api/admin/programs', {
        title: String(fd.get('title')),
        slug: String(fd.get('slug')),
        subtitle: String(fd.get('subtitle') || ''),
        description: String(fd.get('description') || ''),
        price: Number(fd.get('price')) || 0,
        hours: Number(fd.get('hours')) || null,
        color: String(fd.get('color') || '#8b5cf6')
      });
      close();
      toast('Программа создана. Добавьте курсы-модули.', 'success');
      location.hash = `#/admin/program/${res.id}`;
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function renderBuilder(root, ctx) {
  const programId = Number(ctx.params[0]);
  let data = await get(`/api/admin/programs/${programId}`);
  let courses = data.courses;
  let allCourses = data.allCourses;
  let stats = data.stats;
  ctx?.setTitle(data.program.title, 'Конструктор программы');

  const draw = () => {
    const p = data.program;
    root.innerHTML = `
      <div class="page-head">
        <div>
          <a href="#/admin/programs" class="small muted">${icon('arrow-left', 13)} Все программы</a>
          <div class="row wrap" style="gap:9px;margin-top:8px"><div class="h1" style="font-size:26px">${esc(p.title)}</div>${statusChip(p.status)}</div>
          <div class="sub">${esc(p.subtitle || 'Модульная программа')} · ${stats.courses} ${plural(stats.courses, ['модуль', 'модуля', 'модулей'])} · ${stats.lessons} ${plural(stats.lessons, ['урок', 'урока', 'уроков'])} · ${stats.students} ${plural(stats.students, ['студент', 'студента', 'студентов'])}</div>
        </div>
        <div class="row wrap" style="gap:8px">
          <a class="btn btn-ghost" href="#/program/${esc(p.slug)}" target="_blank" rel="noopener">${icon('eye', 14)} Предпросмотр</a>
          ${p.status === 'draft' ? `<button class="btn btn-primary" id="program-publish">${icon('upload', 14)} Опубликовать</button>` : `<button class="btn btn-ghost" id="program-draft">${icon('edit', 14)} В черновик</button>`}
        </div>
      </div>

      <div class="program-builder">
        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-head"><div><div class="card-title">${icon('settings', 18)} Параметры программы</div><div class="card-sub">Название, описание и цена в каталоге</div></div></div>
            <form id="program-form">
              <div class="form-grid">
                <div class="field span-2"><label>Название</label><input class="input" name="title" value="${esc(p.title)}" required /></div>
                <div class="field"><label>Slug</label><input class="input" name="slug" value="${esc(p.slug)}" required /></div>
                <div class="field"><label>Цена, ₽</label><input class="input" type="number" name="price" min="0" step="1000" value="${p.price}" /></div>
                <div class="field span-2"><label>Подзаголовок</label><input class="input" name="subtitle" value="${esc(p.subtitle || '')}" /></div>
                <div class="field span-2"><label>Описание</label><textarea class="textarea" name="description" rows="5">${esc(p.description || '')}</textarea></div>
                <div class="field"><label>Часы</label><input class="input" type="number" name="hours" min="0" value="${p.hours || ''}" /></div>
                <div class="field"><label>Цвет</label><input class="input" type="color" name="color" value="${esc(p.color || '#8b5cf6')}" style="height:42px;padding:5px" /></div>
              </div>
              <div class="modal-foot" style="justify-content:flex-start;padding-bottom:0"><button class="btn btn-primary" type="submit">${icon('check', 14)} Сохранить</button></div>
            </form>
          </div>
          <div class="card card-pad" style="margin-top:14px">
            <div class="card-title" style="margin-bottom:10px">${icon('chart', 18)} Сводка</div>
            <div class="between small" style="padding:7px 0"><span class="muted">Модулей</span><b>${stats.courses}</b></div>
            <div class="between small" style="padding:7px 0"><span class="muted">Уроков</span><b>${stats.lessons}</b></div>
            <div class="between small" style="padding:7px 0"><span class="muted">Студентов</span><b>${stats.students}</b></div>
            <div class="between small" style="padding:7px 0"><span class="muted">Завершили</span><b>${stats.completed}</b></div>
            <div class="between small" style="padding:7px 0"><span class="muted">Выручка</span><b>${fmtMoney(stats.revenue)}</b></div>
          </div>
        </div>

        <div class="dash-col">
          <div class="card card-pad">
            <div class="card-head">
              <div><div class="card-title">${icon('layers', 18)} Модули программы</div><div class="card-sub">Курсы идут сверху вниз — так они видны студенту</div></div>
              <button class="btn btn-sm btn-primary" id="add-program-course">${icon('plus', 13)} Добавить курс</button>
            </div>
            <div id="program-course-list">
              ${courses.length ? courses.map((c, index) => `<div class="program-course" data-course-id="${c.id}">
                <div class="program-course-num">${index + 1}</div>
                <div class="grow" style="min-width:0">
                  <div class="row wrap" style="gap:7px"><b>${esc(c.title)}</b>${c.status !== 'published' ? statusChip(c.status) : ''}</div>
                  <div class="tiny muted" style="margin-top:3px">${esc(c.category || 'Без категории')} · ${c.lessons} ${plural(c.lessons, ['урок', 'урока', 'уроков'])} · ${c.students} ${plural(c.students, ['студент', 'студента', 'студентов'])}</div>
                </div>
                <div class="program-course-actions">
                  <button class="icon-btn" data-move="-1" data-id="${c.id}" title="Выше" ${index === 0 ? 'disabled' : ''}>${icon('chevron-up', 14)}</button>
                  <button class="icon-btn" data-move="1" data-id="${c.id}" title="Ниже" ${index === courses.length - 1 ? 'disabled' : ''}>${icon('chevron-down', 14)}</button>
                  <button class="icon-btn" data-remove-course="${c.id}" title="Убрать">${icon('close', 14)}</button>
                </div>
              </div>`).join('') : `<div class="editor-empty">${icon('layers', 28)}<div class="small muted">Добавьте первый курс — он станет модулем программы.</div></div>`}
            </div>
          </div>
        </div>
      </div>`;

    qs('#program-form', root).addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        const res = await patch(`/api/admin/programs/${programId}`, {
          title: String(fd.get('title')),
          slug: String(fd.get('slug')),
          subtitle: String(fd.get('subtitle') || ''),
          description: String(fd.get('description') || ''),
          price: Number(fd.get('price')) || 0,
          hours: Number(fd.get('hours')) || null,
          color: String(fd.get('color') || '#8b5cf6')
        });
        data.program.title = String(fd.get('title'));
        data.program.slug = res.slug;
        data.program.subtitle = String(fd.get('subtitle') || '');
        data.program.description = String(fd.get('description') || '');
        data.program.price = Number(fd.get('price')) || 0;
        data.program.hours = Number(fd.get('hours')) || null;
        data.program.color = String(fd.get('color') || '#8b5cf6');
        toast('Программа сохранена', 'success');
        draw();
      } catch (err) { toast(err.message, 'error'); }
    });

    qs('#program-publish', root)?.addEventListener('click', async () => {
      if (!courses.length) return toast('Сначала добавьте хотя бы один курс', 'error');
      await setStatus('published');
    });
    qs('#program-draft', root)?.addEventListener('click', async () => setStatus('draft'));
    qs('#add-program-course', root).addEventListener('click', () => openCoursePicker());
    qsa('[data-move]', root).forEach((btn) => btn.addEventListener('click', () => moveCourse(Number(btn.dataset.id), Number(btn.dataset.move))));
    qsa('[data-remove-course]', root).forEach((btn) => btn.addEventListener('click', () => removeCourse(Number(btn.dataset.removeCourse))));
  };

  const setStatus = async (status) => {
    try {
      await patch(`/api/admin/programs/${programId}`, { status });
      data.program.status = status;
      toast(status === 'published' ? 'Программа опубликована' : 'Программа переведена в черновик', 'success');
      draw();
    } catch (err) { toast(err.message, 'error'); }
  };

  const saveCourses = async (next) => {
    const previous = courses;
    courses = next;
    try {
      await patch(`/api/admin/programs/${programId}/courses`, { courseIds: next.map((c) => c.id) });
      stats = { ...stats, courses: next.length, lessons: next.reduce((s, c) => s + Number(c.lessons || 0), 0) };
      draw();
    } catch (err) {
      courses = previous;
      toast(err.message, 'error');
      draw();
    }
  };

  const moveCourse = (id, direction) => {
    const index = courses.findIndex((c) => c.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= courses.length) return;
    const next = [...courses];
    [next[index], next[target]] = [next[target], next[index]];
    saveCourses(next);
  };

  const removeCourse = (id) => {
    if (data.program.status === 'published' && courses.length === 1) {
      return toast('В опубликованной программе должен остаться хотя бы один курс', 'error');
    }
    saveCourses(courses.filter((c) => c.id !== id));
  };

  const openCoursePicker = () => {
    const selected = new Set(courses.map((c) => c.id));
    const available = allCourses.filter((c) => !selected.has(c.id));
    const { el, close } = openModal(`<div class="modal-head">
        <div><div class="modal-title">Добавить курс</div><div class="modal-sub">Курс станет следующим модулем программы</div></div>
        <button class="icon-btn" data-close>${icon('close', 18)}</button>
      </div>
      ${available.length ? `<input class="input" id="course-picker-search" placeholder="Поиск курса" style="margin-bottom:10px" />
      <div class="course-picker" id="course-picker">${available.map((c) => `<button class="course-picker-row" data-add-course="${c.id}">
        <span class="grow" style="text-align:left"><b>${esc(c.title)}</b><span class="tiny muted" style="display:block">${esc(c.category || 'Без категории')} · ${c.lessons} уроков</span></span>
        ${icon('plus', 15)}
      </button>`).join('')}</div>` : `<div class="editor-empty">Все курсы уже добавлены в программу.</div>`}
      <div class="modal-foot"><button class="btn btn-ghost" data-close>Закрыть</button></div>`);
    el.querySelector('#course-picker-search')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      qsa('[data-add-course]', el).forEach((btn) => {
        const course = available.find((c) => c.id === Number(btn.dataset.addCourse));
        btn.classList.toggle('hidden', !!q && !course.title.toLowerCase().includes(q));
      });
    });
    qsa('[data-add-course]', el).forEach((btn) => btn.addEventListener('click', async () => {
      const course = available.find((c) => c.id === Number(btn.dataset.addCourse));
      if (!course) return;
      close();
      await saveCourses([...courses, course]);
    }));
  };

  draw();
}
