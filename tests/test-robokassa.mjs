import crypto from 'node:crypto';
const BASE = 'http://127.0.0.1:4311';
let cookie = '';
const set = (res) => { const raw = res.headers.getSetCookie?.() || []; if (raw.length) cookie = raw[0].split(';')[0]; };
async function req(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  set(res);
  const data = await res.json().catch(() => null);
  console.log(res.status, method, path, res.ok ? '' : JSON.stringify(data));
  return { status: res.status, data };
}
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

await req('POST', '/api/auth/login', { email: 'ivan@icmc.ru', password: 'demo1234' });
const walletBefore = await req('GET', '/api/wallet');
const payment = await req('POST', '/api/payments/robokassa', { amount: 5000 });
const url = new URL(payment.data.paymentUrl);
const outSum = url.searchParams.get('OutSum');
const invId = url.searchParams.get('InvId');
const sig = url.searchParams.get('SignatureValue');
if (outSum !== '5000.00' || invId !== String(payment.data.paymentId)) throw new Error('bad payment url');
if (sig !== md5(`icmc_test:5000.00:${invId}:password1`)) throw new Error('bad init signature');
if (url.searchParams.get('IsTest') !== '1') throw new Error('test flag missing');

const bad = await fetch(`${BASE}/api/payments/robokassa/result`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ OutSum: outSum, InvId: invId, SignatureValue: 'bad' })
});
if (bad.status !== 400) throw new Error('invalid signature accepted');

const resultSig = md5(`${outSum}:${invId}:password2`);
const result = await fetch(`${BASE}/api/payments/robokassa/result`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ OutSum: outSum, InvId: invId, SignatureValue: resultSig })
});
const resultText = await result.text();
console.log('RESULT', result.status, resultText);
if (result.status !== 200 || resultText !== `OK${invId}`) throw new Error('webhook failed');

const walletAfter = await req('GET', '/api/wallet');
if (walletAfter.data.balance !== walletBefore.data.balance + 5000) throw new Error('wallet not credited');
const status = await req('GET', `/api/payments/${payment.data.paymentId}`);
if (status.data.status !== 'paid') throw new Error('payment not paid');
const repeat = await fetch(`${BASE}/api/payments/robokassa/result`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ OutSum: outSum, InvId: invId, SignatureValue: resultSig })
});
if ((await repeat.text()) !== `OK${invId}`) throw new Error('idempotent response failed');
const walletAgain = await req('GET', '/api/wallet');
if (walletAgain.data.balance !== walletAfter.data.balance) throw new Error('double credit');
console.log('ROBOKASSA TEST OK');
