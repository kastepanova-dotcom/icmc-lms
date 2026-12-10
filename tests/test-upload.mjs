const BASE = 'http://127.0.0.1:4310';
let cookie = '';
const setCookies = (res) => { const raw = res.headers.getSetCookie?.() || []; if (raw.length) cookie = raw[0].split(';')[0]; };
async function req(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  setCookies(res);
  const data = await res.json().catch(() => null);
  console.log(res.status, method, path, res.ok ? '' : JSON.stringify(data));
  return { status: res.status, data };
}
async function upload(path, name, content, type = 'text/plain') {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'X-File-Name': encodeURIComponent(name), 'Content-Type': type, Cookie: cookie },
    body: Buffer.from(content)
  });
  const data = await res.json().catch(() => null);
  console.log(res.status, 'UPLOAD', name, res.ok ? '' : JSON.stringify(data));
  return { status: res.status, data };
}

await req('POST', '/api/auth/login', { email: 'anna@icmc.ru', password: 'demo1234' });
const uploaded = await upload('/api/teacher/lessons/1/files', 'icmc-test.txt', 'Hello ICMC file upload');
if (!uploaded.data.file?.id) throw new Error('upload failed');
const fileId = uploaded.data.file.id;
const lesson = await req('GET', '/api/teacher/lessons/1');
if (!lesson.data.files.some((f) => f.id === fileId)) throw new Error('attachment missing in teacher lesson');
const invalid = await upload('/api/teacher/lessons/1/files', 'virus.exe', 'MZ');
if (invalid.status !== 400) throw new Error('invalid file not rejected');

cookie = '';
await req('POST', '/api/auth/login', { email: 'ivan@icmc.ru', password: 'demo1234' });
const studentLesson = await req('GET', '/api/lessons/1');
if (!studentLesson.data.attachments.some((f) => f.id === fileId)) throw new Error('attachment missing for student');
const download = await fetch(`${BASE}/api/files/${fileId}`, { headers: { Cookie: cookie } });
const text = await download.text();
if (download.status !== 200 || !text.includes('Hello ICMC')) throw new Error('download failed');
console.log('DOWNLOAD', download.status, text.slice(0, 20));
const studentUpload = await upload('/api/lessons/27/files', 'student-work.txt', 'Student assignment text');
if (!studentUpload.data.file?.id) throw new Error('student upload failed');
const studentFileId = studentUpload.data.file.id;

cookie = '';
await req('POST', '/api/auth/login', { email: 'anna@icmc.ru', password: 'demo1234' });
await req('DELETE', `/api/teacher/files/${fileId}`);
await req('DELETE', `/api/teacher/files/${studentFileId}`);
const after = await req('GET', '/api/teacher/lessons/1');
if (after.data.files.some((f) => f.id === fileId)) throw new Error('file not deleted');
console.log('UPLOAD TEST OK');
