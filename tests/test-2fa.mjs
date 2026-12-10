import { totp } from '../totp.js';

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

await req('POST', '/api/auth/login', { email: 'admin@icmc.ru', password: 'demo1234' });
const status = await req('GET', '/api/2fa');
if (status.data.enabled) throw new Error('2FA already enabled');
const setup = await req('POST', '/api/2fa/setup');
if (!setup.data.secret) throw new Error('no secret');
const code = totp(setup.data.secret);
const enabled = await req('POST', '/api/2fa/enable', { code });
if (!enabled.data.recoveryCodes?.length) throw new Error('no recovery codes');

cookie = '';
const login = await req('POST', '/api/auth/login', { email: 'admin@icmc.ru', password: 'demo1234' });
if (!login.data.twoFactorRequired) throw new Error('2FA not required');
const verify = await req('POST', '/api/auth/2fa', { challenge: login.data.challenge, code: totp(setup.data.secret) });
if (!verify.data.user) throw new Error('2FA login failed');
const me = await req('GET', '/api/me');
if (me.data.user.email !== 'admin@icmc.ru') throw new Error('session failed');

const disable = await req('POST', '/api/2fa/disable', { password: 'demo1234', code: totp(setup.data.secret) });
if (disable.data.enabled !== false) throw new Error('disable failed');
const after = await req('GET', '/api/2fa');
if (after.data.enabled) throw new Error('still enabled');
console.log('2FA TEST OK');
