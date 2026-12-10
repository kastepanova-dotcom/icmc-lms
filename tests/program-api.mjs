const BASE = process.env.BASE_URL || 'http://127.0.0.1:4310';
let cookie = '';
const set = (res) => { const raw = res.headers.getSetCookie?.() || []; if (raw.length) cookie = raw[0].split(';')[0]; };
async function req(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  set(res);
  const data = await res.json().catch(() => null);
  console.log(res.status, method, path, res.ok ? '' : JSON.stringify(data));
  return { status: res.status, data };
}

await req('POST', '/api/auth/login', { email: 'admin@icmc.ru', password: 'demo1234' });
const slug = `test-modular-${Date.now().toString(36)}`;
const created = await req('POST', '/api/admin/programs', {
  title: 'Тестовая модульная программа',
  slug,
  subtitle: 'Проверка конструктора',
  description: 'Тестовое описание',
  price: 120000,
  hours: 80,
  color: '#8b5cf6'
});
if (!created.data.id) throw new Error('create failed');
const id = created.data.id;
const added = await req('PATCH', `/api/admin/programs/${id}/courses`, { courseIds: [1, 2, 3] });
if (added.status !== 200) throw new Error('add courses failed');
let detail = await req('GET', `/api/admin/programs/${id}`);
if (detail.data.courses.length !== 3) throw new Error('courses not saved');
if (detail.data.courses.map((c) => c.id).join(',') !== '1,2,3') throw new Error('course order wrong');
const reordered = await req('PATCH', `/api/admin/programs/${id}/courses`, { courseIds: [3, 1, 2] });
if (reordered.status !== 200) throw new Error('reorder failed');
detail = await req('GET', `/api/admin/programs/${id}`);
if (detail.data.courses.map((c) => c.id).join(',') !== '3,1,2') throw new Error('reorder not saved');
const published = await req('PATCH', `/api/admin/programs/${id}`, { status: 'published' });
if (published.status !== 200) throw new Error('publish failed');
const emptyPublished = await req('PATCH', `/api/admin/programs/${id}/courses`, { courseIds: [] });
if (emptyPublished.status !== 400) throw new Error('published empty program accepted');
const list = await req('GET', '/api/admin/programs');
if (!list.data.programs.some((p) => p.id === id && p.courses === 3)) throw new Error('program missing in list');
console.log('PROGRAM API OK');
