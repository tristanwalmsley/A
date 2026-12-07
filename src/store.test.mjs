// Run: node src/store.test.mjs   (no network, no Cloudflare needed)
import assert from 'node:assert/strict';
import { handleStore } from './store.js';

let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('  ok', name); };
const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); }, m }; };
const api = (e, me, path, method = 'GET', body) => handleStore(new Request('https://x' + path, { method, body: body === undefined ? undefined : JSON.stringify(body) }), e, me, new URL('https://x' + path)).then(async (r) => ({ status: r.status, data: await r.json() }));
const env = () => ({ BESTIES_KV: kv() });
const send = (e, me, ...names) => api(e, me, '/api/store/request', 'POST', { items: names.map((name) => ({ name, cat: 'Biscuits', note: 'n' })) });
const byName = (r, name) => r.data.requests.find((x) => x.name === name);

console.log('requests and visibility');
await t('a cart makes one request per item, pending, waiting on the other person', async () => {
  const e = env(); const r = await send(e, 'tristan', 'Jaffa Cakes', 'Yorkshire Tea'); assert.equal(r.data.requests.length, 2);
  assert.ok(r.data.requests.every((x) => x.status === 'pending' && x.mine && x.turn === 'them'));
  assert.ok((await api(e, 'ann', '/api/store')).data.requests.every((x) => !x.mine && x.turn === 'me'));
});
await t('both people always see every request in both directions, whatever the status', async () => {
  const e = env(); await send(e, 'tristan', 'A'); await send(e, 'ann', 'B');
  const id = byName(await api(e, 'ann', '/api/store'), 'A').id; await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'decline' });
  for (const who of ['tristan', 'ann']) { const r = await api(e, who, '/api/store'); assert.equal(r.data.requests.length, 2); assert.equal(byName(r, 'A').status, 'declined'); }
});
await t('empty / oversized / unnamed carts rejected; long text trimmed', async () => {
  const e = env(); assert.equal((await api(e, 'ann', '/api/store/request', 'POST', { items: [] })).status, 400);
  assert.equal((await api(e, 'ann', '/api/store/request', 'POST', { items: [{ name: '  ' }] })).status, 400);
  assert.equal((await api(e, 'ann', '/api/store/request', 'POST', { items: Array.from({ length: 61 }, () => ({ name: 'x' })) })).status, 400);
  const r = await api(e, 'ann', '/api/store/request', 'POST', { items: [{ name: 'x'.repeat(500), cat: '' }] }); assert.equal(r.data.requests[0].name.length, 80); assert.equal(r.data.requests[0].cat, 'Other');
});
await t('only the two of them can use it', async () => { assert.equal((await api(env(), 'stranger', '/api/store')).status, 403); });

console.log('quantity and orders');
await t('items in one cart share an order (batch); a later cart is a different order', async () => {
  const e = env(); const r1 = await send(e, 'tristan', 'A', 'B'); const r2 = await send(e, 'tristan', 'C');
  const b = (r, name) => byName(r, name).batch; assert.equal(b(r1, 'A'), b(r1, 'B')); assert.notEqual(b(r2, 'C'), b(r2, 'A'));
});
await t('quantity defaults to 1, is clamped to 1..99, and junk becomes 1', async () => {
  const e = env(); const r = await api(e, 'tristan', '/api/store/request', 'POST', { items: [{ name: 'a', qty: 3 }, { name: 'b' }, { name: 'c', qty: 500 }, { name: 'd', qty: -4 }, { name: 'e', qty: 'x' }, { name: 'f', qty: 2.9 }] });
  assert.deepEqual(['a', 'b', 'c', 'd', 'e', 'f'].map((n) => byName(r, n).qty), [3, 1, 99, 1, 1, 2]);
});
await t('accept-all: recipient accepts only the still-pending items of that order, nothing else', async () => {
  const e = env(); const r1 = await send(e, 'tristan', 'A', 'B', 'C'), batch = byName(r1, 'A').batch; await send(e, 'tristan', 'Other order');
  const idB = byName(r1, 'B').id; await api(e, 'ann', '/api/store/respond', 'POST', { id: idB, action: 'decline' });
  const idC = byName(r1, 'C').id; await api(e, 'ann', '/api/store/respond', 'POST', { id: idC, action: 'ask', note: 'q?' });
  assert.equal((await api(e, 'tristan', '/api/store/accept-all', 'POST', { batch })).data.requests.filter((x) => x.status === 'accepted').length, 0);   // requester can't
  const r = await api(e, 'ann', '/api/store/accept-all', 'POST', { batch });
  assert.deepEqual(['A', 'B', 'C', 'Other order'].map((n) => byName(r, n).status), ['accepted', 'declined', 'asked', 'pending']);
  assert.equal((await api(e, 'ann', '/api/store/accept-all', 'POST', { batch: '../x' })).status, 400);
});

console.log('accept / decline / ask loop');
await t('recipient accepts; cannot answer twice; requester cannot answer their own request', async () => {
  const e = env(); const id = (await send(e, 'tristan', 'A')).data.requests[0].id;
  assert.equal((await api(e, 'tristan', '/api/store/respond', 'POST', { id, action: 'accept' })).status, 403);
  assert.equal((await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'accept' })).status, 200);
  assert.equal((await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'decline' })).status, 409);
});
await t('ask -> reply -> ask again -> accept, with the whole thread kept', async () => {
  const e = env(); const id = (await send(e, 'tristan', 'Tea')).data.requests[0].id;
  let r = await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'ask', note: 'which kind?' }); assert.equal(byName(r, 'Tea').status, 'asked'); assert.equal(byName(r, 'Tea').turn, 'them');
  assert.equal((await api(e, 'ann', '/api/store/reply', 'POST', { id, note: 'x' })).status, 403);            // recipient can't reply to own ask
  r = await api(e, 'tristan', '/api/store', 'GET'); assert.equal(byName(r, 'Tea').turn, 'me');
  r = await api(e, 'tristan', '/api/store/reply', 'POST', { id, note: 'the yorkshire one' }); assert.equal(byName(r, 'Tea').status, 'pending');
  await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'ask', note: 'how many boxes?' }); await api(e, 'tristan', '/api/store/reply', 'POST', { id, note: 'two' });
  r = await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'accept' });
  assert.deepEqual(byName(r, 'Tea').thread.map((x) => x.kind + ':' + x.by), ['ask:ann', 'reply:tristan', 'ask:ann', 'reply:tristan']); assert.equal(byName(r, 'Tea').status, 'accepted');
});
await t('ask and reply need a note; reply only works while asked', async () => {
  const e = env(); const id = (await send(e, 'tristan', 'A')).data.requests[0].id;
  assert.equal((await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'ask', note: ' ' })).status, 400);
  assert.equal((await api(e, 'tristan', '/api/store/reply', 'POST', { id, note: 'hi' })).status, 409);
});
await t('bad ids and bad actions are refused', async () => {
  const e = env(); const id = (await send(e, 'tristan', 'A')).data.requests[0].id;
  assert.equal((await api(e, 'ann', '/api/store/respond', 'POST', { id: '../../x', action: 'accept' })).status, 404);
  assert.equal((await api(e, 'ann', '/api/store/respond', 'POST', { id: '2020-01.deadbeef', action: 'accept' })).status, 404);
  assert.equal((await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'nuke' })).status, 400);
});

console.log('withdraw (taking an order back)');
await t('requester can withdraw a pending item: it disappears for BOTH people', async () => {
  const e = env(); const r = await send(e, 'tristan', 'A', 'B'); const id = byName(r, 'A').id;
  const w = await api(e, 'tristan', '/api/store/withdraw', 'POST', { id }); assert.equal(w.data.requests.length, 1); assert.equal(byName(w, 'B').name, 'B');
  assert.equal((await api(e, 'ann', '/api/store')).data.requests.length, 1);
});
await t('an item Ann asked about can be withdrawn too', async () => {
  const e = env(); const id = (await send(e, 'tristan', 'A')).data.requests[0].id; await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'ask', note: 'q?' });
  assert.equal((await api(e, 'tristan', '/api/store/withdraw', 'POST', { id })).data.requests.length, 0);
});
await t('decided items cannot be taken back; the recipient cannot withdraw the other person\'s request', async () => {
  const e = env(); const r = await send(e, 'tristan', 'A', 'B'), a = byName(r, 'A').id, bb = byName(r, 'B').id;
  assert.equal((await api(e, 'ann', '/api/store/withdraw', 'POST', { id: a })).status, 403);
  await api(e, 'ann', '/api/store/respond', 'POST', { id: a, action: 'accept' }); await api(e, 'ann', '/api/store/respond', 'POST', { id: bb, action: 'decline' });
  assert.equal((await api(e, 'tristan', '/api/store/withdraw', 'POST', { id: a })).status, 409); assert.equal((await api(e, 'tristan', '/api/store/withdraw', 'POST', { id: bb })).status, 409);
  assert.equal((await api(e, 'ann', '/api/store')).data.requests.length, 2);
});
await t('withdrawing a whole order removes only its still-open items; decided ones and other orders stay', async () => {
  const e = env(); const r1 = await send(e, 'tristan', 'A', 'B', 'C'), batch = byName(r1, 'A').batch; await send(e, 'tristan', 'Other');
  await api(e, 'ann', '/api/store/respond', 'POST', { id: byName(r1, 'A').id, action: 'accept' });
  assert.equal((await api(e, 'ann', '/api/store/withdraw', 'POST', { batch })).data.requests.length, 4);   // recipient can't: nothing changes
  const r = await api(e, 'tristan', '/api/store/withdraw', 'POST', { batch }); assert.deepEqual(r.data.requests.map((x) => x.name).sort(), ['A', 'Other']);
  assert.equal((await api(e, 'tristan', '/api/store/withdraw', 'POST', { batch: '../x' })).status, 400);
});

console.log('sandbox');
await t('sandbox is a separate copy: nothing leaks to or from the real orders', async () => {
  const e = env(); await send(e, 'ann', 'RealAnn');
  assert.equal((await api(e, 'tristan', '/api/store?sandbox=tristan')).data.requests.length, 0);          // starts empty
  const r = await api(e, 'tristan', '/api/store/request?sandbox=tristan', 'POST', { items: [{ name: 'Test item' }] }); assert.equal(r.data.sandbox, true);
  assert.deepEqual((await api(e, 'tristan', '/api/store')).data.requests.map((x) => x.name), ['RealAnn']);   // real view untouched
  assert.deepEqual((await api(e, 'ann', '/api/store')).data.requests.map((x) => x.name), ['RealAnn']);      // Ann never sees the sandbox
});
await t('Tristan can play both people in the sandbox: he sends, "Ann" answers, he replies, "Ann" accepts and ticks bought', async () => {
  const e = env(), q = (who) => '?sandbox=' + who; const r = await api(e, 'tristan', '/api/store/request' + q('tristan'), 'POST', { items: [{ name: 'Tea' }] }); const id = r.data.requests[0].id;
  let x = await api(e, 'tristan', '/api/store' + q('ann')); assert.equal(x.data.me, 'ann'); assert.equal(x.data.requests[0].turn, 'me');
  await api(e, 'tristan', '/api/store/respond' + q('ann'), 'POST', { id, action: 'ask', note: 'which?' });
  x = await api(e, 'tristan', '/api/store/reply' + q('tristan'), 'POST', { id, note: 'yorkshire' }); assert.equal(x.data.requests[0].status, 'pending');
  await api(e, 'tristan', '/api/store/respond' + q('ann'), 'POST', { id, action: 'accept' });
  x = await api(e, 'tristan', '/api/store/bought' + q('ann'), 'POST', { id, bought: true }); assert.equal(x.data.requests[0].bought, true);
  assert.ok(!('bought' in (await api(e, 'tristan', '/api/store' + q('tristan'))).data.requests[0]));         // still private in the sandbox
});
await t('SECURITY: Ann cannot use the sandbox parameter (it is ignored, she gets her real data)', async () => {
  const e = env(); await send(e, 'tristan', 'Real'); const r = await api(e, 'ann', '/api/store?sandbox=ann');
  assert.equal(r.data.sandbox, false); assert.equal(r.data.requests.length, 1);
  assert.equal((await api(e, 'ann', '/api/store/sandbox-reset?sandbox=ann', 'POST', {})).status, 403);
  assert.equal(e.BESTIES_KV.m.size > 0, true);
});
await t('reset wipes only the sandbox; reset outside the sandbox is refused', async () => {
  const e = env(); await send(e, 'tristan', 'Real'); await api(e, 'tristan', '/api/store/request?sandbox=tristan', 'POST', { items: [{ name: 'T1' }, { name: 'T2' }] });
  assert.equal((await api(e, 'tristan', '/api/store/sandbox-reset', 'POST', {})).status, 403);
  const r = await api(e, 'tristan', '/api/store/sandbox-reset?sandbox=tristan', 'POST', {}); assert.equal(r.data.requests.length, 0);
  assert.deepEqual((await api(e, 'tristan', '/api/store')).data.requests.map((x) => x.name), ['Real']);
});

console.log('bought is private');
await t('recipient can tick bought on accepted items only; requester can never see or set it', async () => {
  const e = env(); const id = (await send(e, 'tristan', 'A')).data.requests[0].id;
  assert.equal((await api(e, 'ann', '/api/store/bought', 'POST', { id, bought: true })).status, 409);       // not accepted yet
  await api(e, 'ann', '/api/store/respond', 'POST', { id, action: 'accept' });
  assert.equal((await api(e, 'tristan', '/api/store/bought', 'POST', { id, bought: true })).status, 403);   // requester can't
  const r = await api(e, 'ann', '/api/store/bought', 'POST', { id, bought: true }); assert.equal(byName(r, 'A').bought, true);
  const theirs = await api(e, 'tristan', '/api/store'); const raw = JSON.stringify(theirs.data);
  assert.ok(!('bought' in byName(theirs, 'A')), 'bought must not exist in the requester view'); assert.ok(!raw.includes('bought'), 'no trace of bought anywhere in the requester payload');
  assert.equal(byName(await api(e, 'ann', '/api/store'), 'A').bought, true);                                 // persists for the buyer
  const un = await api(e, 'ann', '/api/store/bought', 'POST', { id, bought: false }); assert.equal(byName(un, 'A').bought, false);
});
await t('bought does not show on the requester\'s OWN items from the other direction either', async () => {
  const e = env(); await send(e, 'ann', 'FromAnn'); const id = (await api(e, 'tristan', '/api/store')).data.requests[0].id;
  await api(e, 'tristan', '/api/store/respond', 'POST', { id, action: 'accept' }); await api(e, 'tristan', '/api/store/bought', 'POST', { id, bought: true });
  assert.ok(!JSON.stringify((await api(e, 'ann', '/api/store')).data).includes('bought'));
});

console.log('8 month window');
await t('items last active more than 8 months ago drop out; recent ones stay', async () => {
  const e = env(), mk = (id, upd) => ({ id, by: 'ann', name: id, cat: 'x', note: '', status: 'pending', thread: [], at: upd, upd });
  const ago = (months) => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() - months); d.setUTCDate(15); return d; };
  const mo = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
  for (const [name, months] of [['recent', 1], ['seven', 7], ['nine', 9]]) { const d = ago(months); await e.BESTIES_KV.put('store:req:' + mo(d), JSON.stringify([mk(mo(d) + '.' + name.padEnd(8, '0').slice(0, 8).replace(/[^0-9a-f]/g, 'a'), d.toISOString())])); }
  const r = await api(e, 'tristan', '/api/store'); assert.equal(r.data.requests.length, 2);   // 1 and 7 months ago visible, 9 gone
});
await t('a request created 8 months ago but answered recently is still shown', async () => {
  const e = env(), d = new Date(); d.setUTCMonth(d.getUTCMonth() - 8); d.setUTCDate(15);
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
  const id = month + '.abcdef12', fresh = new Date().toISOString();
  await e.BESTIES_KV.put('store:req:' + month, JSON.stringify([{ id, by: 'ann', name: 'Old but active', cat: 'x', note: '', status: 'asked', thread: [], at: d.toISOString(), upd: fresh }]));
  assert.equal(byName(await api(e, 'ann', '/api/store'), 'Old but active').turn, 'me');        // Ann asked-to, so it is Ann's turn
  assert.equal(byName(await api(e, 'tristan', '/api/store'), 'Old but active').turn, 'them');
  assert.equal(byName(await api(e, 'ann', '/api/store/reply', 'POST', { id, note: 'hi' }), 'Old but active').status, 'pending');
});

console.log(`\n${n} passed`);
