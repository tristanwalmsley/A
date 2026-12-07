// src/shrine.js - the shared shrine (one record in KV). Identity comes from Access in index.js; this only validates and mutates.
/* ---- shrine core: pure functions. Runs in the Worker (src/shrine.js) AND in the page (offline fallback). ---- */
const SHRINE_PEOPLE = ['tristan', 'ann'];
const SHRINE_SLOTS = 24, CANDLE_MS = 24 * 3600 * 1000, OFFER_PER_DAY = 8, CANDLES_ACTIVE_MAX = 12, WISH_ACTIVE_MAX = 12;
const SHRINE_ITEMS = ['parcel', 'track', 'phone', 'stamp', 'cuppa', 'flowers', 'chocolate', 'stroopwafel', 'gingernut', 'cake', 'note', 'gift'];
const SAINT_RE = /^[a-z0-9_-]{1,24}$/;   // any id works, so new people can be added in the page without touching the worker
const clean = (s, n) => String(s == null ? '' : s).replace(/<3/g, '\u2665').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);
const dayOf = (now) => new Date(now).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
const both = (v) => ({ tristan: v, ann: v });
function emptyState(){ return { candles: [], offerings: [], wishes: [], stats: { rings: both(0), lit: both(0), offered: both(0), visits: { tristan: [], ann: [] } } }; }
function normalise(st){
  const e = emptyState(); st = (st && typeof st === 'object') ? st : {}; const s2 = (st.stats && typeof st.stats === 'object') ? st.stats : {};
  const per = (k, def) => { const o = (s2[k] && typeof s2[k] === 'object') ? s2[k] : {}; return { tristan: Array.isArray(def) ? (Array.isArray(o.tristan) ? o.tristan : []) : (Number(o.tristan) || 0), ann: Array.isArray(def) ? (Array.isArray(o.ann) ? o.ann : []) : (Number(o.ann) || 0) }; };
  const fix = (a) => (Array.isArray(a) ? a : []).filter((x) => x && typeof x === 'object').map((x) => Object.assign({ s: 'corina' }, x));
  return { candles: fix(st.candles), offerings: fix(st.offerings), wishes: fix(st.wishes),
    stats: { rings: per('rings', 0), lit: per('lit', 0), offered: per('offered', 0), visits: per('visits', []) } };
}
function prune(st, now){ st.candles = st.candles.filter((c) => now - Date.parse(c.at) < CANDLE_MS); return st; }
// body: { op, ... }. Mutates st. Returns { ok:true } or { error:'message' }.
function applyOp(st, user, body, now){
  if(!SHRINE_PEOPLE.includes(user)) return { error: 'unknown user' };
  if(!body || typeof body !== 'object') return { error: 'bad request' };
  const needSaint = () => (typeof body.s === 'string' && SAINT_RE.test(body.s)) ? null : { error: 'Who is this for?' };
  prune(st, now); const iso = new Date(now).toISOString(), id = () => 'x' + now.toString(36) + Math.random().toString(36).slice(2, 6);
  switch(body.op){
    case 'visit': { const d = dayOf(now), v = st.stats.visits[user]; if(!v.includes(d)){ v.push(d); if(v.length > 500) v.shift(); } return { ok: true }; }
    case 'ring': st.stats.rings[user]++; return { ok: true };
    case 'candle': {
      const bad = needSaint(); if(bad) return bad; const slot = Number(body.slot);
      if(!Number.isInteger(slot) || slot < 0 || slot >= SHRINE_SLOTS) return { error: 'No such candle' };
      if(st.candles.some((c) => c.s === body.s && c.slot === slot)) return { error: 'That candle is already burning' };
      if(st.candles.filter((c) => c.by === user && c.s === body.s).length >= CANDLES_ACTIVE_MAX) return { error: 'You already have plenty burning - let some burn down first' };
      st.candles.push({ s: body.s, slot, by: user, at: iso, msg: clean(body.msg, 60) }); st.stats.lit[user]++; return { ok: true };
    }
    case 'offer': {
      { const bad = needSaint(); if(bad) return bad; }
      if(!SHRINE_ITEMS.includes(body.item)) return { error: 'The shrine does not accept that' };
      if(st.offerings.filter((o) => o.by === user && now - Date.parse(o.at) < 864e5).length >= OFFER_PER_DAY) return { error: 'The shrine is full for today - come back tomorrow' };
      st.offerings.push({ id: id(), s: body.s, item: body.item, by: user, at: iso, note: clean(body.note, 80) }); if(st.offerings.length > 40) st.offerings.splice(0, st.offerings.length - 40); st.stats.offered[user]++; return { ok: true };
    }
    case 'wish': {
      { const bad = needSaint(); if(bad) return bad; }
      const text = clean(body.text, 140); if(!text) return { error: 'Write something first' };
      if(st.wishes.filter((w) => w.by === user && !w.done).length >= WISH_ACTIVE_MAX) return { error: 'That is a lot of open wishes - let some come true first' };
      st.wishes.push({ id: id(), s: body.s, by: user, at: iso, text, done: false }); if(st.wishes.length > 120) st.wishes.splice(0, st.wishes.length - 120); return { ok: true };
    }
    case 'grant': {
      const w = st.wishes.find((x) => x.id === String(body.id)); if(!w) return { error: 'That wish has gone' };
      w.done = !!body.done; if(w.done){ w.doneBy = user; w.doneAt = iso; } else { delete w.doneBy; delete w.doneAt; } return { ok: true };
    }
    default: return { error: 'unknown action' };
  }
}

const SHRINE_KEY = 'shrine:v1';   // same record as before; older entries are treated as Corina's
export async function handleShrine(env, user, method, body, now = Date.now()) {
  const raw = await env.BESTIES_KV.get(SHRINE_KEY);
  let st; try { st = normalise(raw ? JSON.parse(raw) : null); } catch (e) { st = emptyState(); }
  if (method === 'GET') { prune(st, now); return { status: 200, body: { user, state: st } }; }
  const r = applyOp(st, user, body, now);
  if (r.error) return { status: 400, body: { error: r.error, user, state: st } };
  await env.BESTIES_KV.put(SHRINE_KEY, JSON.stringify(st));
  return { status: 200, body: { ok: true, user, state: st } };
}
export { applyOp, normalise, emptyState, prune, SHRINE_ITEMS, SHRINE_SLOTS };
