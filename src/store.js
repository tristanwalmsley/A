// PROTEIN BESTIES store: each person "requests" items for next time; the other accepts, declines or asks. Imported by src/index.js.
// Identity comes from index.js (Cloudflare Access), so every permission below is enforced on the server.
//
// A request is one item (with a quantity); items sent in the same cart share a `batch`, shown as one order.
// status: pending (waiting on the recipient) | asked (waiting on the requester) | accepted | declined.
//   recipient: accept / decline / ask(note) / accept-all(order)     requester: reply(note) when asked -> back to pending
//   requester: withdraw while still pending or asked (removes it for both people; decided items can't be taken back)
//   accepted + recipient only: private "bought" tick. Kept in its own key and NEVER included in what the requester receives.
// Both people can always see every request in both directions for 8 months.
//
// Sandbox: only Tristan can open ?sandbox=tristan or ?sandbox=ann. It is a completely separate copy of the data
// (key prefix store:sbx:) so he can play both people to test the flow without touching real orders or notifying anyone.
//
// KV: <P>req:<yyyy-mm>   [requests created that month, both directions]
//     <P>bought:<user>   [request ids that user has marked bought]       where P = 'store:' or 'store:sbx:'

const TZ = 'Europe/London', KEEP_MONTHS = 8, PEOPLE = ['tristan', 'ann'];
const LIMITS = { CART: 60, NAME: 80, CAT: 30, ITEM_NOTE: 120, THREAD_NOTE: 300, THREAD: 40, QTY: 99 };
const TTL = 300 * 86400;   // a month bucket expires 300 days after its last write (comfortably past the 8 months shown)

const ukMonth = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
const monthsToLoad = () => { const out = [], now = new Date(); for (let i = 0; i <= KEEP_MONTHS; i++) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15)); out.push(ukMonth(d)); } return [...new Set(out)]; };
const cutoff = () => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() - KEEP_MONTHS); return d.toISOString(); };
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const ID = /^(\d{4}-\d{2})\.[0-9a-f]{8}$/;
const newId = (month) => month + '.' + crypto.randomUUID().replace(/-/g, '').slice(0, 8);
const qtyOf = (q) => Math.min(LIMITS.QTY, Math.max(1, parseInt(q, 10) || 1));

const getJson = async (env, k, d) => { const r = await env.BESTIES_KV.get(k); try { return r ? JSON.parse(r) : d; } catch (e) { return d; } };
const loadBucket = (env, P, m) => getJson(env, P + 'req:' + m, []);
const saveBucket = (env, P, m, arr) => env.BESTIES_KV.put(P + 'req:' + m, JSON.stringify(arr), { expirationTtl: TTL });
const loadBought = async (env, P, who) => new Set(await getJson(env, P + 'bought:' + who, []));

// what a given viewer is allowed to see of a request. `bought` exists ONLY for the recipient of an accepted item.
function view(r, me, bought) {
  const mine = r.by === me;
  const turn = r.status === 'pending' ? (mine ? 'them' : 'me') : r.status === 'asked' ? (mine ? 'me' : 'them') : null;
  const v = { id: r.id, batch: r.batch || r.id, qty: r.qty || 1, mine, name: r.name, cat: r.cat, note: r.note || '', status: r.status, thread: r.thread, at: r.at, upd: r.upd, turn };
  if (!mine && r.status === 'accepted') v.bought = bought.has(r.id);
  return v;
}
async function state(env, P, me, sandbox) {
  const co = cutoff(), all = (await Promise.all(monthsToLoad().map((m) => loadBucket(env, P, m)))).flat().filter((r) => r.upd >= co);
  const bought = await loadBought(env, P, me);
  return { me, other: me === 'tristan' ? 'ann' : 'tristan', sandbox: !!sandbox, requests: all.sort((a, b) => (a.upd < b.upd ? 1 : -1)).map((r) => view(r, me, bought)) };
}
async function findRequest(env, P, id) {
  const m = ID.exec(id || ''); if (!m) return null;
  const arr = await loadBucket(env, P, m[1]), r = arr.find((x) => x.id === id);
  return r ? { arr, r, month: m[1] } : null;
}
const body = async (req) => { try { return JSON.parse(await req.text()) || {}; } catch (e) { return null; } };

export async function handleStore(request, env, user, url) {
  // The sandbox is Tristan-only; for anyone else the parameter is simply ignored.
  const sb = user === 'tristan' ? url.searchParams.get('sandbox') : null, sandbox = sb === 'tristan' || sb === 'ann';
  const me = sandbox ? sb : user, P = sandbox ? 'store:sbx:' : 'store:';
  if (!PEOPLE.includes(me)) return json({ error: 'forbidden' }, 403);
  const p = url.pathname, post = request.method === 'POST', now = new Date().toISOString();
  if (p === '/api/store' && request.method === 'GET') return json(await state(env, P, me, sandbox));
  if (!post) return json({ error: 'not found' }, 404);
  const b = await body(request); if (!b) return json({ error: 'bad request' }, 400);
  const st = () => state(env, P, me, sandbox);

  if (p === '/api/store/sandbox-reset') {   // wipes the sandbox copy only
    if (!sandbox) return json({ error: 'forbidden' }, 403);
    const keys = [...monthsToLoad().map((m) => P + 'req:' + m), ...PEOPLE.map((u) => P + 'bought:' + u)];
    await Promise.all(keys.map((k) => env.BESTIES_KV.delete(k)));
    return json(await st());
  }

  if (p === '/api/store/request') {   // submit a cart: one request per item
    const items = Array.isArray(b.items) ? b.items : [];
    if (!items.length || items.length > LIMITS.CART) return json({ error: 'bad cart' }, 400);
    const month = ukMonth(new Date()), arr = await loadBucket(env, P, month), made = [], batch = newId(month);
    for (const it of items) {
      const name = clean(it && it.name, LIMITS.NAME); if (!name) return json({ error: 'every item needs a name' }, 400);
      made.push({ id: newId(month), batch, qty: qtyOf(it.qty), by: me, name, cat: clean(it.cat, LIMITS.CAT) || 'Other', note: clean(it.note, LIMITS.ITEM_NOTE), status: 'pending', thread: [], at: now, upd: now });
    }
    await saveBucket(env, P, month, [...arr, ...made]);
    return json(await st());
  }

  if (p === '/api/store/respond') {   // recipient only, only while pending
    const f = await findRequest(env, P, b.id); if (!f) return json({ error: 'not found' }, 404);
    const { arr, r, month } = f;
    if (r.by === me) return json({ error: 'you can’t answer your own request' }, 403);
    if (r.status !== 'pending') return json({ error: 'already answered' }, 409);
    if (b.action === 'accept') r.status = 'accepted';
    else if (b.action === 'decline') r.status = 'declined';
    else if (b.action === 'ask') {
      const text = clean(b.note, LIMITS.THREAD_NOTE); if (!text) return json({ error: 'write a note' }, 400);
      r.status = 'asked'; r.thread = [...r.thread, { by: me, kind: 'ask', text, at: now }].slice(-LIMITS.THREAD);
    } else return json({ error: 'bad action' }, 400);
    r.upd = now; await saveBucket(env, P, month, arr);
    return json(await st());
  }

  if (p === '/api/store/accept-all') {   // recipient only: accept every still-pending item of one order
    if (!ID.test(b.batch || '')) return json({ error: 'bad request' }, 400);
    const month = b.batch.slice(0, 7), arr = await loadBucket(env, P, month); let changed = 0;
    for (const r of arr) if (r.batch === b.batch && r.by !== me && r.status === 'pending') { r.status = 'accepted'; r.upd = now; changed++; }
    if (changed) await saveBucket(env, P, month, arr);
    return json(await st());
  }

  if (p === '/api/store/reply') {   // requester only, only while asked
    const f = await findRequest(env, P, b.id); if (!f) return json({ error: 'not found' }, 404);
    const { arr, r, month } = f;
    if (r.by !== me) return json({ error: 'only the requester can reply' }, 403);
    if (r.status !== 'asked') return json({ error: 'nothing to reply to' }, 409);
    const text = clean(b.note, LIMITS.THREAD_NOTE); if (!text) return json({ error: 'write a note' }, 400);
    r.status = 'pending'; r.thread = [...r.thread, { by: me, kind: 'reply', text, at: now }].slice(-LIMITS.THREAD); r.upd = now;
    await saveBucket(env, P, month, arr);
    return json(await st());
  }

  if (p === '/api/store/withdraw') {   // requester only, only while not yet decided. One item (id) or a whole order (batch).
    const wid = b.id !== undefined ? b.id : b.batch, m = ID.exec(wid || ''); if (!m) return json({ error: 'bad request' }, 400);
    const month = m[1], arr = await loadBucket(env, P, month), open = (r) => r.by === me && (r.status === 'pending' || r.status === 'asked');
    if (b.id !== undefined) {
      const r = arr.find((x) => x.id === b.id); if (!r) return json({ error: 'not found' }, 404);
      if (r.by !== me) return json({ error: 'only the requester can withdraw' }, 403);
      if (!open(r)) return json({ error: 'already decided' }, 409);
      await saveBucket(env, P, month, arr.filter((x) => x !== r));
    } else {
      const keep = arr.filter((r) => !(r.batch === b.batch && open(r)));
      if (keep.length !== arr.length) await saveBucket(env, P, month, keep);
    }
    return json(await st());
  }

  if (p === '/api/store/bought') {   // recipient only, only once accepted. Private: the requester never sees this.
    const f = await findRequest(env, P, b.id); if (!f) return json({ error: 'not found' }, 404);
    const { r } = f;
    if (r.by === me) return json({ error: 'forbidden' }, 403);
    if (r.status !== 'accepted') return json({ error: 'not accepted' }, 409);
    const set = await loadBought(env, P, me); if (b.bought === true) set.add(r.id); else if (b.bought === false) set.delete(r.id); else return json({ error: 'bad request' }, 400);
    await env.BESTIES_KV.put(P + 'bought:' + me, JSON.stringify([...set].slice(-2000)));
    return json(await st());
  }
  return json({ error: 'not found' }, 404);
}
