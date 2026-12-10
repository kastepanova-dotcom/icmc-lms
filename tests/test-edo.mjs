const BASE = 'http://127.0.0.1:4310';
let cookie = '';
const set = (res) => { const raw = res.headers.getSetCookie?.() || []; if (raw.length) cookie = raw[0].split(';')[0]; };
async function req(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  set(res);
  const data = await res.json().catch(() => null);
  console.log(res.status, method, path, res.ok ? '' : JSON.stringify(data));
  return { status: res.status, data };
}
async function upload(path, name, buffer) {
  const res = await fetch(BASE + path, { method: 'POST', headers: { 'X-File-Name': encodeURIComponent(name), 'Content-Type': 'application/pdf', Cookie: cookie }, body: buffer });
  const data = await res.json().catch(() => null);
  console.log(res.status, 'UPLOAD', name, res.ok ? '' : JSON.stringify(data));
  return { status: res.status, data };
}

await req('POST', '/api/auth/login', { email: 'maria@icmc.ru', password: 'demo1234' });
const docs = await req('GET', '/api/documents');
const pending = docs.data.documents.find((d) => d.status === 'pending');
if (!pending) throw new Error('no pending document');
const edo = await req('POST', `/api/documents/${pending.id}/edo`, {});
if (edo.status !== 503) throw new Error('EDO should be disabled in demo');
const bad = await upload(`/api/documents/${pending.id}/signed-file`, 'fake.pdf', Buffer.from('not a pdf'));
if (bad.status !== 400) throw new Error('bad pdf accepted');
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
const signed = await upload(`/api/documents/${pending.id}/signed-file`, 'signed-contract.pdf', pdf);
if (!signed.data.file?.id) throw new Error('signed pdf upload failed');
const files = await req('GET', `/api/files/${signed.data.file.id}`);
const download = await fetch(`${BASE}/api/files/${signed.data.file.id}`, { headers: { Cookie: cookie } });
if (download.status !== 200) throw new Error('signed pdf download failed');
const docs2 = await req('GET', '/api/documents');
const updated = docs2.data.documents.find((d) => d.id === pending.id);
if (updated.status !== 'signed' || !updated.signedFile) throw new Error('document not marked signed');
console.log('EDO MANUAL TEST OK');
