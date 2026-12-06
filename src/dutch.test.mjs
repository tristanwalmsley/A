// Run: node src/dutch.test.mjs   (no network, no Cloudflare needed)
import assert from 'node:assert/strict';
import { stats, addDays, handleDutch, runReminders, CFG } from './dutch.js';

let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('  ok', name); };
const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, m }; };
const calls = []; globalThis.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true }; };
const env = (extra = {}) => ({ BESTIES_KV: kv(), TRISTAN_EMAIL: 't@x.com', ANN_EMAIL: 'a@x.com', ...extra });
const api = (e, user, path, method = 'GET', body) => handleDutch(new Request('https://x' + path, { method, body: body === undefined ? undefined : JSON.stringify(body) }), e, user, new URL('https://x' + path)).then(async (r) => ({ status: r.status, data: await r.json() }));
const today = new Intl.DateTimeFormat('en-CA', { timeZone: CFG.TZ }).format(new Date());
const mk = (...ds) => Object.fromEntries(ds.map((d) => [d, 'x']));

console.log('streak maths');
await t('empty', () => assert.deepEqual(stats({}, '2026-12-06'), { current: 0, best: 0, total: 0, doneToday: false, atRisk: false, first: null }));
await t('done today counts', () => assert.equal(stats(mk('2026-12-05', '2026-12-06'), '2026-12-06').current, 2));
await t('streak alive until midnight if only yesterday done', () => { const s = stats(mk('2026-12-04', '2026-12-05'), '2026-12-06'); assert.equal(s.current, 2); assert.equal(s.atRisk, true); });
await t('missing a whole day resets to 0', () => assert.equal(stats(mk('2026-12-03', '2026-12-04'), '2026-12-06').current, 0));
await t('best streak is remembered after a reset', () => { const s = stats(mk('2026-11-01', '2026-11-02', '2026-11-03', '2026-12-06'), '2026-12-06'); assert.equal(s.best, 3); assert.equal(s.current, 1); });
await t('month/year boundaries and leap day', () => { assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2028-02-28', 1), '2028-02-29'); assert.equal(stats(mk('2026-12-31', '2027-01-01'), '2027-01-01').current, 2); });

console.log('check-in');
await t('Ann cannot check in for Tristan', async () => { const e = env(); assert.equal((await api(e, 'ann', '/api/dutch/checkin', 'POST', { done: true })).status, 403); assert.equal(e.BESTIES_KV.m.size, 0); });
await t('Tristan checks in; idempotent; can undo', async () => {
  const e = env(); let r = await api(e, 'tristan', '/api/dutch/checkin', 'POST', { done: true });
  assert.equal(r.data.doneToday, true); assert.equal(r.data.current, 1); assert.match(r.data.doneAt, /^\d\d:\d\d$/);
  r = await api(e, 'tristan', '/api/dutch/checkin', 'POST', { done: true }); assert.equal(r.data.total, 1);
  r = await api(e, 'tristan', '/api/dutch/checkin', 'POST', { done: false }); assert.equal(r.data.doneToday, false); assert.equal(r.data.total, 0);
});
await t('bad body rejected', async () => assert.equal((await api(env(), 'tristan', '/api/dutch/checkin', 'POST', { done: 'yes' })).status, 400));
await t('Ann gets a push on completion, Tristan does not', async () => {
  calls.length = 0; const e = env({ NTFY_TOPIC_ANN: 'annT', NTFY_TOPIC_TRISTAN: 'triT' });
  await api(e, 'tristan', '/api/dutch/checkin', 'POST', { done: true });
  assert.equal(calls.length, 1); assert.equal(calls[0].body.topic, 'annT');
});

console.log('nagging');
await t('Tristan cannot nag himself', async () => assert.equal((await api(env(), 'tristan', '/api/dutch/nag', 'POST', {})).status, 403));
await t('cannot nag after he is done', async () => { const e = env(); await api(e, 'tristan', '/api/dutch/checkin', 'POST', { done: true }); assert.equal((await api(e, 'ann', '/api/dutch/nag', 'POST', {})).status, 409); });
await t('nag sends push + email to Tristan only, with Dutch + note', async () => {
  calls.length = 0; const e = env({ NTFY_TOPIC_TRISTAN: 'triT', RESEND_API_KEY: 'k' });
  const r = await api(e, 'ann', '/api/dutch/nag', 'POST', { note: 'Do <b>it</b>\n now' });
  assert.deepEqual(r.data.sent, { push: true, email: true }); assert.equal(calls.length, 2);
  const [push, mail] = calls; assert.equal(push.body.topic, 'triT'); assert.match(push.body.message, /Ann says/); assert.deepEqual(mail.body.to, ['t@x.com']);
  assert.ok(!mail.body.html.includes('<b>it</b>'), 'note must be HTML-escaped');
  assert.equal(r.data.nags.length, 1);
});
await t('cooldown blocks an immediate second nag and reports the wait', async () => { const e = env(); await api(e, 'ann', '/api/dutch/nag', 'POST', {}); const r = await api(e, 'ann', '/api/dutch/nag', 'POST', {}); assert.equal(r.status, 429); });
await t('daily cap', async () => { const e = env(); const key = 'dutch:nags:' + today; await e.BESTIES_KV.put(key, JSON.stringify(Array.from({ length: CFG.NAG_MAX_PER_DAY }, () => ({ at: '2000-01-01T00:00:00Z' })))); assert.equal((await api(e, 'ann', '/api/dutch/nag', 'POST', {})).status, 429); });
await t('works with no secrets configured (reports nothing sent, no crash)', async () => { const r = await api(env(), 'ann', '/api/dutch/nag', 'POST', {}); assert.equal(r.status, 200); assert.deepEqual(r.data.sent, { push: false, email: false }); });
await t('channel status is hidden from Ann', async () => { const e = env({ NTFY_TOPIC_TRISTAN: 'x' }); assert.equal((await api(e, 'ann', '/api/dutch')).data.channels, undefined); assert.equal((await api(e, 'tristan', '/api/dutch')).data.channels.push, true); });
await t('network failure never throws', async () => { const f = globalThis.fetch; globalThis.fetch = async () => { throw new Error('down'); }; const r = await api(env({ NTFY_TOPIC_TRISTAN: 'x', RESEND_API_KEY: 'k' }), 'ann', '/api/dutch/nag', 'POST', {}); globalThis.fetch = f; assert.equal(r.status, 200); assert.deepEqual(r.data.sent, { push: false, email: false }); });

console.log('scheduled reminders');
await t('winter: 18:10 UTC is 18:10 UK, sends once only', async () => { calls.length = 0; const e = env({ NTFY_TOPIC_TRISTAN: 'x' }); const at = new Date('2026-12-06T18:10:00Z'); await runReminders(e, at); assert.equal(calls.length, 1); await runReminders(e, at); assert.equal(calls.length, 1); });
await t('summer (BST): 17:10 UTC is 18:10 UK so it fires; 18:10 UTC (19:10 UK) does not', async () => { calls.length = 0; const e = env({ NTFY_TOPIC_TRISTAN: 'x' }); await runReminders(e, new Date('2027-07-10T17:10:00Z')); assert.equal(calls.length, 1); await runReminders(e, new Date('2027-07-10T18:10:00Z')); assert.equal(calls.length, 1); });
await t('silent once the lesson is done', async () => { calls.length = 0; const e = env({ NTFY_TOPIC_TRISTAN: 'x' }); await e.BESTIES_KV.put('dutch:days', JSON.stringify({ '2026-12-06': 'x' })); await runReminders(e, new Date('2026-12-06T20:10:00Z')); assert.equal(calls.length, 0); });
await t('last reminder mentions the streak and also emails', async () => { calls.length = 0; const e = env({ NTFY_TOPIC_TRISTAN: 'x', RESEND_API_KEY: 'k' }); await e.BESTIES_KV.put('dutch:days', JSON.stringify(mk('2026-12-04', '2026-12-05'))); await runReminders(e, new Date('2026-12-06T22:10:00Z')); assert.equal(calls.length, 2); assert.match(calls[0].body.message, /streak van 2 dagen gaat over 2 uur/); });

console.log(`\n${n} passed`);
