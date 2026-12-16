/* ==========================================================================
   railway_store.js - saves Ann's place on the railway, and which pages she has unlocked.
   --------------------------------------------------------------------------
   Progress and unlocks are DIFFERENT things, kept in different localStorage keys:
     xmas26_rw_v1        where she is + what she has completed (the journey)
     xmas26_unlocks_v1   which website pages are open (read by nav.js on every page)
   Because both are plain localStorage keys, bestie_storage.js already copies them
   to Cloudflare per person - refreshes, closed browsers and other devices all resume.
   Unlocks are never lost or re-locked by journey changes: they only ever grow.
   Works in the browser and in Node (pass a fake storage in tests).
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RailwayStore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function create(content, storage) {
    const K = content.STORAGE, SEQ = content.SEQUENCE, PAGES = content.PAGES;
    const mem = {};   // fallback if storage is unavailable (private mode): the session still works, it just won't persist
    const store = storage || {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; },
    };
    const read = function (k) { try { const v = store.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
    const write = function (k, v) { try { store.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

    let S = null;        // journey progress
    let U = null;        // unlocks { pageKey: isoTime }
    let saveFailed = false;

    const blank = function () { return { v: 1, idx: 0, sub: null, li: 0, done: {}, comp: {}, pos: {}, meta: {}, started: null, at: null }; };

    function load() {
      const p = read(K.progress), u = read(K.unlocks);
      S = blank();
      if (p && typeof p === 'object') {
        S.idx = Math.max(0, Math.min(SEQ.length, Number.isInteger(p.idx) ? p.idx : 0));
        S.sub = typeof p.sub === 'string' ? p.sub : null;
        S.li = Number.isInteger(p.li) ? p.li : 0;
        S.done = p.done && typeof p.done === 'object' ? p.done : {};
        S.comp = p.comp && typeof p.comp === 'object' ? p.comp : {};
        S.pos = p.pos && typeof p.pos === 'object' ? p.pos : {};
        S.meta = p.meta && typeof p.meta === 'object' ? p.meta : {};
        S.started = p.started || null;
      }
      U = {};
      if (u && typeof u === 'object' && !Array.isArray(u)) Object.keys(u).forEach(function (k) { if (PAGES[k]) U[k] = u[k]; });
      reconcile();
      return S;
    }

    function save() {
      S.at = new Date().toISOString();
      const ok = write(K.progress, S) && write(K.unlocks, U);
      saveFailed = !ok;
      return ok;
    }

    const requirementsMet = function (page) {
      const r = (PAGES[page] && PAGES[page].requires) || [];
      return r.every(function (id) { return !!S.comp[id]; });
    };
    const missingFor = function (page) {
      return ((PAGES[page] && PAGES[page].requires) || []).filter(function (id) { return !S.comp[id]; });
    };

    /* Safety net: any page whose reveal scene is done and whose requirements are met is unlocked. */
    function reconcile() {
      let changed = false;
      SEQ.forEach(function (b) {
        if (b.unlock && S.done[b.id] && !U[b.unlock.page] && requirementsMet(b.unlock.page)) { U[b.unlock.page] = new Date().toISOString(); changed = true; }
      });
      if (changed) save();
    }

    function unlock(page) {   // returns true if the page is now open
      if (!PAGES[page]) return false;
      if (U[page]) return true;
      if (!requirementsMet(page)) return false;   // e.g. Phasmo before the game, Music before all four music items
      U[page] = new Date().toISOString();
      save();
      return true;
    }

    function complete(beat) {
      S.done[beat.id] = new Date().toISOString();
      const cid = content.COMPLETION_ID(beat);
      if (cid) S.comp[cid] = 1;
      if (S.idx <= beat.i) S.idx = beat.i + 1;
      S.sub = null; S.li = 0;
      if (!S.started) S.started = S.done[beat.id];
      save();
    }

    function stats() {
      const c = function (t) { return SEQ.filter(function (b) { return b.type === t; }); };
      const done = function (arr) { return arr.filter(function (b) { return S.done[b.id]; }).length; };
      return {
        ann: done(c('ann')), annTotal: c('ann').length,
        tristan: done(c('tristan')), tristanTotal: c('tristan').length,
        virtual: done(c('virtual')), virtualTotal: c('virtual').length,
        pages: Object.keys(U).length, pagesTotal: Object.keys(PAGES).length,
        finished: S.idx >= SEQ.length,
      };
    }

    return {
      load: load, save: save,
      get state() { return S; },
      get unlocks() { return U; },
      get saveFailed() { return saveFailed; },
      isUnlocked: function (p) { return !!U[p]; },
      unlock: unlock, requirementsMet: requirementsMet, missingFor: missingFor,
      complete: complete, stats: stats,
      setSub: function (sub, li) { S.sub = sub; S.li = li || 0; save(); },
      setPos: function (id, t) { S.pos[id] = Math.floor(t); save(); },
      setMeta: function (k, v) { S.meta[k] = v; save(); },   // e.g. the ghost Ann identified
      getMeta: function (k) { return S.meta[k]; },
      goTo: function (idx) { S.idx = Math.max(0, Math.min(SEQ.length, idx)); S.sub = null; S.li = 0; save(); },
      /* developer tools only */
      devUnlockAll: function () { Object.keys(PAGES).forEach(function (k) { U[k] = U[k] || new Date().toISOString(); }); save(); },
      reset: function () { S = blank(); U = {}; try { store.removeItem(K.progress); store.removeItem(K.unlocks); } catch (e) {} },
    };
  }

  return { create: create };
});
