// Run:  node --test tests/        (Node 18+)
// Checks the journey data and unlock logic against the design brief / journey schedule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../js/railway_content.js');
const Store = require('../js/railway_store.js');
const SEQ = C.SEQUENCE;
const of = (t) => SEQ.filter((b) => b.type === t);
const fake = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m }; };
const fresh = (st) => { const s = Store.create(C, st || fake()); s.load(); return s; };
const playTo = (s, upToExclusive) => { SEQ.slice(0, upToExclusive).forEach((b) => { if (b.unlock) s.unlock(b.unlock.page); s.complete(b); }); };

test('inventory: 41 Ann gifts, 42 Tristan turns, 3 virtual experiences, 1 game', () => {
  assert.equal(of('ann').length, 41);
  assert.equal(of('tristan').length, 42);
  assert.equal(of('virtual').length, 3);
  assert.equal(of('game').length, 1);
  assert.equal(C.GIFTS.length, 41);
});

test('Ann gifts are numbered 1..41 in order, each with a unique id and name', () => {
  assert.deepEqual(of('ann').map((b) => b.n), Array.from({ length: 41 }, (_, i) => i + 1));
  assert.equal(new Set(C.GIFTS.map((g) => g.id)).size, 41);
  assert.equal(new Set(C.GIFTS.map((g) => g.name)).size, 41);
});

test('Tristan turns are numbered 1..42 in running order', () => {
  assert.deepEqual(of('tristan').map((b) => b.n), Array.from({ length: 42 }, (_, i) => i + 1));
});

test('per-chapter distribution matches the schedule (9/8/9/8/7 Ann; 9/9/9/8/7 Tristan)', () => {
  const by = (t, ch) => of(t).filter((b) => b.ch === ch).length;
  assert.deepEqual([1, 2, 3, 4, 5].map((c) => by('ann', c)), [9, 8, 9, 8, 7]);
  assert.deepEqual([1, 2, 3, 4, 5].map((c) => by('tristan', c)), [9, 9, 9, 8, 7]);
});

test('every Ann gift (except the first of the journey) is followed by a Tristan turn; the extra turn follows Ann 17\'s turn', () => {
  const order = SEQ.filter((b) => b.type === 'ann' || b.type === 'tristan');
  order.forEach((b, k) => { if (b.type === 'ann') assert.equal(order[k + 1].type, 'tristan', 'Ann ' + b.n); });
  const i17 = order.findIndex((b) => b.id === 'ann17');
  assert.deepEqual(order.slice(i17, i17 + 3).map((b) => b.id), ['ann17', 'tristan17', 'tristan18']);
});

test('every Tristan turn has a script line; every Ann stop has dialogue', () => {
  of('tristan').forEach((b) => assert.ok(b.lines.length >= 1, 'turn ' + b.n));
  of('ann').forEach((b) => assert.ok(b.lines.length >= 1, 'ann ' + b.n));
});

test('all five chapters appear, with their chapter card, in order', () => {
  const cards = of('chapter');
  assert.deepEqual(cards.map((b) => b.ch), [1, 2, 3, 4, 5]);
  assert.ok(cards.every((b, k) => k === 0 || b.i > cards[k - 1].i));
});

test('every beat points at a real location, and the location belongs to the beat\'s chapter', () => {
  SEQ.forEach((b) => { assert.ok(C.LOCATIONS[b.loc], b.id + ' loc ' + b.loc); assert.equal(C.LOCATIONS[b.loc].ch, b.ch, b.id); });
});

test('location tree: 6/6/6/6/5 scheduled locations per chapter, plus the added finale theatre in chapter 5', () => {
  const n = (c) => Object.values(C.LOCATIONS).filter((l) => l.ch === c).length;
  assert.deepEqual([1, 2, 3, 4, 5].map(n), [6, 6, 6, 6, 6]);
});

test('major moments: correct beats, in the stated size order, spread apart', () => {
  const idx = (id) => SEQ.findIndex((b) => b.id === id.replace(/^v:/, 'v_').replace('ann', 'ann'));
  const pos = Object.entries(C.MAJOR).map(([rank, id]) => ({ rank: +rank, i: idx(id) }));
  pos.forEach((p) => assert.ok(p.i > 0, 'rank ' + p.rank + ' found'));
  // journey order (not rank order): Teaching Cert < Mogsweep < Kiki < Music video < Booklet < Song < Show
  const journey = pos.slice().sort((a, b) => a.i - b.i).map((p) => p.rank);
  assert.deepEqual(journey, [2, 1, 3, 4, 5, 6, 7]);
  // at least 4 beats between any two consecutive major moments, except the two the schedule deliberately pairs (video -> booklet)
  const sorted = pos.slice().sort((a, b) => a.i - b.i);
  sorted.slice(1).forEach((p, k) => { if (!(sorted[k].rank === 4 && p.rank === 5)) assert.ok(p.i - sorted[k].i >= 4, 'gap before rank ' + p.rank); });
});

test('Fashion Show comes after ALL physical gift opening; Videos unlocks after it; Wrapped is last', () => {
  const showI = SEQ.findIndex((b) => b.id === 'v_fashion_show');
  of('ann').concat(of('tristan')).forEach((b) => assert.ok(b.i < showI, b.id));
  const videosI = SEQ.findIndex((b) => b.unlock && b.unlock.page === 'videos');
  assert.ok(videosI > showI);
  assert.equal(SEQ[SEQ.length - 1].unlock.page, 'wrapped');
});

test('Music-video comes before the Booklet; Song comes after both lyrics gifts', () => {
  const i = (id) => SEQ.findIndex((b) => b.id === id);
  assert.ok(i('v_music_video') < i('ann34'));
  assert.ok(i('v_song') > i('ann37') && i('v_song') > i('ann38'));
  assert.ok(i('v_music_video') > i('ann33'));
});

test('page unlock schedule: each scripted page unlocks in the right chapter/location', () => {
  const at = (page) => SEQ.find((b) => b.unlock && b.unlock.page === page);
  assert.equal(at('shrine').ch, 1);
  assert.equal(at('snowglobe').loc, 'snowglobe_sq');
  assert.equal(at('bestle').loc, 'galleria');
  assert.equal(at('pairs').loc, 'wonderfair');
  assert.equal(at('dutch').loc, 'dutch_institute');
  assert.equal(at('phasmo').ch, 3);
  assert.equal(at('cards').loc, 'old_post_office');
  assert.equal(at('timecapsule').loc, 'memory_hall');
  assert.equal(at('music').ch, 5);
  // each page is unlocked exactly once; the two placeholders are unassigned
  const pages = SEQ.filter((b) => b.unlock).map((b) => b.unlock.page);
  assert.equal(new Set(pages).size, pages.length);
  assert.deepEqual(pages.slice().sort(), Object.keys(C.PAGES).sort());
});

test('Phasmo page cannot unlock before the game is completed', () => {
  const s = fresh();
  assert.equal(s.unlock('phasmo'), false);
  const g = SEQ.find((b) => b.type === 'game');
  s.complete(g);
  assert.equal(s.unlock('phasmo'), true);
  assert.equal(s.isUnlocked('phasmo'), true);
});

test('Music page needs ALL FOUR music items, in any order', () => {
  const s = fresh();
  const need = [SEQ.find((b) => b.id === 'ann37'), SEQ.find((b) => b.id === 'ann38'), SEQ.find((b) => b.id === 'v_music_video'), SEQ.find((b) => b.id === 'v_song')];
  need.forEach((b, k) => { assert.equal(s.unlock('music'), false, 'before item ' + k); s.complete(b); });
  assert.equal(s.unlock('music'), true);
});

test('Music stays locked if only the video and song are done (lyrics gifts missing)', () => {
  const s = fresh();
  s.complete(SEQ.find((b) => b.id === 'v_music_video')); s.complete(SEQ.find((b) => b.id === 'v_song'));
  assert.equal(s.unlock('music'), false);
});

test('Videos page needs the Fashion Show, not just reaching the last chapter', () => {
  const s = fresh();
  playTo(s, SEQ.findIndex((b) => b.id === 'v_fashion_show'));
  assert.equal(s.unlock('videos'), false);
  s.complete(SEQ.find((b) => b.id === 'v_fashion_show'));
  assert.equal(s.unlock('videos'), true);
});

test('unlocks are independent of journey position and never re-lock', () => {
  const s = fresh();
  s.unlock('shrine'); s.goTo(0);
  assert.equal(s.isUnlocked('shrine'), true);
  s.goTo(40);
  assert.equal(s.isUnlocked('shrine'), true);
});

test('persistence: progress, sub-stage and unlocks survive a reload', () => {
  const st = fake();
  const a = fresh(st);
  playTo(a, 12);
  a.setSub('video', 3);
  a.unlock('snowglobe');
  const b = fresh(st);
  assert.equal(b.state.idx, 12);
  assert.equal(b.state.sub, 'video');
  assert.equal(b.state.li, 3);
  assert.equal(b.isUnlocked('snowglobe'), true);
  assert.equal(b.stats().ann + b.stats().tristan > 0, true);
  // the unlock key is separate (nav.js reads it directly)
  assert.ok(JSON.parse(st.getItem(C.STORAGE.unlocks)).snowglobe);
});

test('corrupt or hostile saved data is ignored, not fatal', () => {
  const st = fake();
  st.setItem(C.STORAGE.progress, '{not json'); st.setItem(C.STORAGE.unlocks, '[1,2]');
  const s = fresh(st);
  assert.equal(s.state.idx, 0);
  const st2 = fake();
  st2.setItem(C.STORAGE.progress, JSON.stringify({ idx: 9999, done: 5 })); st2.setItem(C.STORAGE.unlocks, JSON.stringify({ shrine: 'x', evil: 'y' }));
  const s2 = fresh(st2);
  assert.equal(s2.state.idx, SEQ.length);
  assert.equal(s2.isUnlocked('evil'), false);
  assert.equal(s2.isUnlocked('shrine'), true);
});

test('a full playthrough ends with every page unlocked and every counter complete', () => {
  const s = fresh();
  SEQ.forEach((b) => { if (b.unlock) assert.equal(s.unlock(b.unlock.page), true, b.id); s.complete(b); });
  const st = s.stats();
  assert.equal(st.ann, 41); assert.equal(st.tristan, 42); assert.equal(st.virtual, 3);
  assert.equal(st.pages, Object.keys(C.PAGES).length);
  assert.equal(st.finished, true);
});

test('no console-breaking characters: dialogue uses typographic apostrophes', () => {
  const bad = [];
  SEQ.forEach((b) => (b.lines || []).concat(b.after || [], (b.unlock && b.unlock.after) || []).forEach((l) => { if (/'/.test(l.t)) bad.push(b.id + ': ' + l.t); }));
  assert.deepEqual(bad, []);
});

test('scenery changes at EVERY Ann stop (a location is broad: each stop is its own scene)', () => {
  const ann = of('ann');
  ann.forEach((b, k) => {
    assert.ok(b.kind, b.id + ' has a scenery kind');
    if (k) assert.ok(!(ann[k - 1].loc === b.loc && ann[k - 1].kind === b.kind), 'stops ' + ann[k - 1].n + ' and ' + b.n + ' would look identical');
  });
});

test('Tristan\'s turn happens in the same scene as the Ann stop before it', () => {
  const order = SEQ.filter((b) => b.type === 'ann' || b.type === 'tristan');
  order.forEach((b, k) => { if (b.type === 'tristan' && order[k - 1]) assert.equal(b.kind, order[k - 1].kind, 'turn ' + b.n); });
});

test('every scenery kind used by a location exists in the art module', () => {
  global.self = global; require('../js/railway_art.js');
  const kinds = new Set(SEQ.map((b) => b.kind).concat(Object.values(C.LOCATIONS).map((l) => l.kind)));
  kinds.forEach((k) => assert.ok(/<svg/.test(global.self.RailwayArt.landmark(k, 1)) && global.self.RailwayArt.landmark(k, 1).length > 400, 'kind ' + k));
});

test('page unlocks are spread through each chapter, never lumped together (specials excepted)', () => {
  const special = new Set(['music', 'videos', 'wrapped', 'phasmo']);   // tied to a big moment, so they may sit beside it
  const idx = SEQ.map((b, i) => (b.unlock ? i : -1)).filter((i) => i >= 0);
  idx.slice(1).forEach((i, k) => {
    const prev = idx[k], a = SEQ[prev].unlock.page, b = SEQ[i].unlock.page;
    if (special.has(a) || special.has(b)) return;
    const between = SEQ.slice(prev + 1, i).filter((x) => x.type === 'ann').length;
    assert.ok(between >= 2, a + ' and ' + b + ' have only ' + between + ' gift stops between them');
  });
  // and no chapter ends with a pile of unlocks: at most one non-special unlock in the last 3 beats before a chapter card
  SEQ.forEach((b, i) => { if (b.type === 'chapter' && i > 4) { const tail = SEQ.slice(i - 4, i).filter((x) => x.unlock && !special.has(x.unlock.page)); assert.ok(tail.length <= 1, 'unlock pile-up before ' + b.id); } });
});

test('Hollow Estate: the game comes before the Mogsweep reveal; the package is the reward (no find step); Phasmo unlocks after', () => {
  const i = (id) => SEQ.findIndex((b) => b.id === id);
  assert.ok(i('s3_3') < i('s3_3b') && i('s3_3b') < i('g_phasmo') && i('g_phasmo') < i('ann22'));
  assert.equal(SEQ[i('ann22')].skipFind, true);
  assert.equal(SEQ[i('s3_3b')].effect, 'carriage');
  assert.ok(i('u_phasmo') > i('ann22'));
  // the ghost's name can only be used after the game
  SEQ.forEach((b) => { const uses = (b.lines || []).concat(b.transit || [], b.post || [], b.after || []).some((l) => /\{ghost\}/.test(l.t)); if (uses) assert.ok(b.i > i('g_phasmo'), b.id + ' uses {ghost} too early'); });
});

test('the Conductor talks while the train travels: every Ann stop but the first and the Mogsweep stop has transit dialogue', () => {
  of('ann').forEach((b) => { if (b.n !== 1 && b.n !== 22) assert.ok(b.transit.length >= 1, 'stop ' + b.n + ' has no transit line'); });
  assert.ok(SEQ.filter((b) => b.type === 'scene' && b.transit.length).length >= 10);
});

test('the script has real substance: a lot more dialogue than the first draft', () => {
  const words = SEQ.reduce((n, b) => n + (b.lines || []).concat(b.transit || [], b.post || [], b.after || [], (b.unlock && b.unlock.after) || []).reduce((m, l) => m + l.t.split(/\s+/).length, 0), 0);
  assert.ok(words > 3800, 'only ' + words + ' words of dialogue');
});
