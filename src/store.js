// Store: each person "requests" items for next time; the other accepts, declines or asks. Imported by src/index.js.
// Identity comes from index.js (Cloudflare Access), so every permission below is enforced on the server.
//
// A request is one item (with a quantity), and items sent in the same cart share a `batch` so they show as one order.
// status: pending (waiting on the recipient) | asked (waiting on the requester) | accepted | declined.
//   recipient: accept / decline / ask(note)      requester: reply(note) when asked -> back to pending
//   accepted + recipient only: private "bought" tick. Kept in its own key and NEVER included in what the requester receives.
// Both people can always see every request in both directions for 8 months.
//
// KV: store:req:<yyyy-mm>   [requests created that month, both directions]
//     store:bought:<user>   [request ids that user has marked bought]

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
const loadBucket = (env, m) => getJson(env, 'store:req:' + m, []);
const saveBucket = (env, m, arr) => env.BESTIES_KV.put('store:req:' + m, JSON.stringify(arr), { expirationTtl: TTL });
const loadBought = async (env, who) => new Set(await getJson(env, 'store:bought:' + who, []));

// what a given viewer is allowed to see of a request. `bought` exists ONLY for the recipient of an accepted item.
function view(r, me, bought) {
  const mine = r.by === me;
  const turn = r.status === 'pending' ? (mine ? 'them' : 'me') : r.status === 'asked' ? (mine ? 'me' : 'them') : null;
  const v = { id: r.id, batch: r.batch || r.id, qty: r.qty || 1, mine, name: r.name, cat: r.cat, note: r.note || '', status: r.status, thread: r.thread, at: r.at, upd: r.upd, turn };
  if (!mine && r.status === 'accepted') v.bought = bought.has(r.id);
  return v;
}
async function state(env, me) {
  const co = cutoff(), all = (await Promise.all(monthsToLoad().map((m) => loadBucket(env, m)))).flat().filter((r) => r.upd >= co);
  const bought = await loadBought(env, me);
  return { me, other: me === 'tristan' ? 'ann' : 'tristan', requests: all.sort((a, b) => (a.upd < b.upd ? 1 : -1)).map((r) => view(r, me, bought)) };
}
async function findRequest(env, id) {
  const m = ID.exec(id || ''); if (!m) return null;
  const arr = await loadBucket(env, m[1]), r = arr.find((x) => x.id === id);
  return r ? { arr, r, month: m[1] } : null;
}
const body = async (req) => { try { return JSON.parse(await req.text()) || {}; } catch (e) { return null; } };

export async function handleStore(request, env, me, url) {
  if (!PEOPLE.includes(me)) return json({ error: 'forbidden' }, 403);
  const p = url.pathname, post = request.method === 'POST', now = new Date().toISOString();
  if (p === '/api/store' && request.method === 'GET') return json(await state(env, me));
  if (!post) return json({ error: 'not found' }, 404);
  const b = await body(request); if (!b) return json({ error: 'bad request' }, 400);

  if (p === '/api/store/request') {   // submit a cart: one request per item
    const items = Array.isArray(b.items) ? b.items : [];
    if (!items.length || items.length > LIMITS.CART) return json({ error: 'bad cart' }, 400);
    const month = ukMonth(new Date()), arr = await loadBucket(env, month), made = [], batch = newId(month);
    for (const it of items) {
      const name = clean(it && it.name, LIMITS.NAME); if (!name) return json({ error: 'every item needs a name' }, 400);
      made.push({ id: newId(month), batch, qty: qtyOf(it.qty), by: me, name, cat: clean(it.cat, LIMITS.CAT) || 'Other', note: clean(it.note, LIMITS.ITEM_NOTE), status: 'pending', thread: [], at: now, upd: now });
    }
    await saveBucket(env, month, [...arr, ...made]);
    return json(await state(env, me));
  }

  if (p === '/api/store/respond') {   // recipient only, only while pending
    const f = await findRequest(env, b.id); if (!f) return json({ error: 'not found' }, 404);
    const { arr, r, month } = f;
    if (r.by === me) return json({ error: 'you can’t answer your own request' }, 403);
    if (r.status !== 'pending') return json({ error: 'already answered' }, 409);
    if (b.action === 'accept') r.status = 'accepted';
    else if (b.action === 'decline') r.status = 'declined';
    else if (b.action === 'ask') {
      const text = clean(b.note, LIMITS.THREAD_NOTE); if (!text) return json({ error: 'write a note' }, 400);
      r.status = 'asked'; r.thread = [...r.thread, { by: me, kind: 'ask', text, at: now }].slice(-LIMITS.THREAD);
    } else return json({ error: 'bad action' }, 400);
    r.upd = now; await saveBucket(env, month, arr);
    return json(await state(env, me));
  }

  if (p === '/api/store/accept-all') {   // recipient only: accept every still-pending item of one order
    if (!ID.test(b.batch || '')) return json({ error: 'bad request' }, 400);
    const month = b.batch.slice(0, 7), arr = await loadBucket(env, month); let changed = 0;
    for (const r of arr) if (r.batch === b.batch && r.by !== me && r.status === 'pending') { r.status = 'accepted'; r.upd = now; changed++; }
    if (changed) await saveBucket(env, month, arr);
    return json(await state(env, me));
  }

  if (p === '/api/store/reply') {   // requester only, only while asked
    const f = await findRequest(env, b.id); if (!f) return json({ error: 'not found' }, 404);
    const { arr, r, month } = f;
    if (r.by !== me) return json({ error: 'only the requester can reply' }, 403);
    if (r.status !== 'asked') return json({ error: 'nothing to reply to' }, 409);
    const text = clean(b.note, LIMITS.THREAD_NOTE); if (!text) return json({ error: 'write a note' }, 400);
    r.status = 'pending'; r.thread = [...r.thread, { by: me, kind: 'reply', text, at: now }].slice(-LIMITS.THREAD); r.upd = now;
    await saveBucket(env, month, arr);
    return json(await state(env, me));
  }

  if (p === '/api/store/bought') {   // recipient only, only once accepted. Private: the requester never sees this.
    const f = await findRequest(env, b.id); if (!f) return json({ error: 'not found' }, 404);
    const { r } = f;
    if (r.by === me) return json({ error: 'forbidden' }, 403);
    if (r.status !== 'accepted') return json({ error: 'not accepted' }, 409);
    const set = await loadBought(env, me); if (b.bought === true) set.add(r.id); else if (b.bought === false) set.delete(r.id); else return json({ error: 'bad request' }, 400);
    await env.BESTIES_KV.put('store:bought:' + me, JSON.stringify([...set].slice(-2000)));
    return json(await state(env, me));
  }
  return json({ error: 'not found' }, 404);
}
