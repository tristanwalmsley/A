/* ==========================================================================
   railway.js - the Keepsake Railway engine.
   Reads RailwayContent (what happens), RailwayStore (where she is), RailwayArt (what it looks like).
   Components (each a function returning a Promise that resolves when Ann moves on):
     say()            dialogue box           card()         popup cards
     setScene()       location + travel      runAnn()       find -> open -> video -> details
     runTristan()     the conductor's pause  revealUnlock() "A NEW DISCOVERY"
     playMedia()      video/audio player     runGame()      the Phasmophobia van (iframe)
     runChapter()     chapter title cards    menu / dev     progress, pages, developer tools (?dev=1)
   Nothing here knows about any particular gift - add or reorder stops in railway_content.js.
   ========================================================================== */
(function () {
  'use strict';
  const C = window.RailwayContent, A = window.RailwayArt, SEQ = C.SEQUENCE;
  const $ = (id) => document.getElementById(id);
  const DEV = /[?&]dev(=|&|$)/.test(location.search);
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = reduce ? 0.2 : 1;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * T));
  let ls = null; try { ls = window.localStorage; ls.getItem('x'); } catch (e) { ls = null; }
  const store = window.RailwayStore.create(C, ls);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const paras = (s) => esc(s).split(/\n{2,}/).map((p) => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('');
  const pad = (n) => String(n).padStart(2, '0');
  const rw = $('rw'), stage = rw;
  const el = { sky: $('sky'), sky2: $('sky2'), far: $('far'), mid: $('mid'), lm: $('lm'), train: $('train'), fb: $('farbeacon'),
    dlg: $('dlg'), txt: $('dlgTxt'), who: $('dlgWho'), port: $('dlgPort'), layer: $('layer'), chap: $('chap'), media: $('media'),
    game: $('game'), menu: $('menu'), scrim: $('scrim'), stop: $('stopbtn'), toast: $('toast'), prog: $('progFill') };

  /* ------------------------------ sound ------------------------------ */
  const Snd = (function () {
    let ac = null, master = null, pad = null, on = true;
    try { on = !ls || ls.getItem(C.STORAGE.sound) !== '0'; } catch (e) {}
    const init = () => {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = on ? 1 : 0; master.connect(ac.destination); } catch (e) { ac = null; }
    };
    const tone = (f, t, d, type, v) => { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v || .08, s + .03); g.gain.exponentialRampToValueAtTime(.0008, s + d); o.connect(g); g.connect(master); o.start(s); o.stop(s + d + .05); };
    const noise = (d, v, f) => { if (!ac) return; const n = ac.sampleRate * d, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; fl.type = 'lowpass'; fl.frequency.value = f || 700; g.gain.setValueAtTime(v || .12, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d); s.connect(fl); fl.connect(g); g.connect(master); s.start(); };
    const CHORD = { 1: [220, 329.6, 440], 2: [261.6, 392, 523.3], 3: [146.8, 174.6, 220], 4: [196, 246.9, 392], 5: [174.6, 261.6, 349.2] };
    return {
      init: init,
      get on() { return on; },
      set(v) { on = v; try { ls && ls.setItem(C.STORAGE.sound, v ? '1' : '0'); } catch (e) {} if (master) master.gain.value = v ? 1 : 0; },
      whistle() { tone(466, 0, 1.2, 'sawtooth', .035); tone(587, 0, 1.2, 'sawtooth', .035); tone(932, .05, 1.1, 'sine', .025); noise(.5, .06, 1500); },
      chime() { [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, i * .08, 1.1, 'triangle', .07)); },
      grand() { [392, 494, 587, 784, 988, 1175, 1568].forEach((f, i) => tone(f, i * .11, 1.8, 'triangle', .07)); },
      hiss() { noise(.35, .1, 900); },
      tick() { tone(1700, 0, .03, 'square', .01); },
      ambient(ch, mood) {   // a soft held chord per region; very quiet
        if (!ac) return;
        if (pad) { const p = pad; p.g.gain.cancelScheduledValues(ac.currentTime); p.g.gain.linearRampToValueAtTime(0, ac.currentTime + 1.5); setTimeout(() => p.o.forEach((o) => { try { o.stop(); } catch (e) {} }), 1700); }
        const g = ac.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(.022, ac.currentTime + 3); g.connect(master);
        const fs = (mood === 'haunt' ? [110, 116.5, 164.8] : CHORD[ch] || CHORD[1]);
        const o = fs.map((f, i) => { const s = ac.createOscillator(); s.type = i ? 'sine' : 'triangle'; s.frequency.value = f; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = .08 + i * .03; lg.gain.value = 1.2; l.connect(lg); lg.connect(s.detune); l.start(); s.connect(g); s.start(); return s; });
        pad = { o: o, g: g };
      },
    };
  })();

  /* ------------------------------ particles ------------------------------ */
  const fx = (function () {
    const cv = $('fx'), cx = cv.getContext('2d'); let w = 0, h = 0, ch = 1, mood = '', P = [], S = [], last = 0;
    const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); w = cv.width = innerWidth * d; h = cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0); w = innerWidth; h = innerHeight; };
    size(); addEventListener('resize', size);
    const N = reduce ? 20 : 70, rnd = (a, b) => a + Math.random() * (b - a);
    const mk = (init) => {
      const p = { x: rnd(0, w), y: init ? rnd(0, h) : (ch === 2 || ch === 4 || ch === 5 ? h + 10 : -10), r: rnd(1, 3.2), s: rnd(.3, 1.2), o: rnd(0, 6), c: '#fff' };
      if (ch === 2) { p.c = ['#ffd34a', '#ff7aa8', '#7ae8ff', '#b890ff', '#fff'][Math.random() * 5 | 0]; p.r = rnd(1.5, 3.4); }
      if (ch === 3) { p.c = Math.random() < .12 ? '#9be8c8' : 'rgba(180,200,190,.5)'; p.r = rnd(8, 26); p.s = rnd(.1, .35); p.y = init ? rnd(h * .4, h) : rnd(h * .5, h); }
      if (ch === 4) { p.c = Math.random() < .5 ? '#ffe9a0' : '#e8a070'; p.r = rnd(1.3, 2.6); }
      if (ch === 5) { p.c = ['#fff6c0', '#7ae8ff', '#c9b0ff'][Math.random() * 3 | 0]; p.r = rnd(.9, 2.4); }
      return p;
    };
    const stars = () => { S = []; if (ch === 2) return; for (let i = 0; i < (reduce ? 20 : 90); i++) S.push({ x: Math.random(), y: Math.random() * .55, r: rnd(.4, 1.5), ph: rnd(0, 6), sp: rnd(.4, 1.6) }); };
    const frame = (t) => {
      requestAnimationFrame(frame);
      if (document.hidden) return;
      const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; cx.clearRect(0, 0, w, h);
      for (const s of S) { cx.globalAlpha = (.25 + .75 * (.5 + .5 * Math.sin(t / 1000 * s.sp + s.ph))) * (ch === 4 ? .35 : 1); cx.fillStyle = '#fff'; cx.fillRect(s.x * w, s.y * h, s.r, s.r); }
      cx.globalAlpha = 1;
      const boost = rw.classList.contains('moving') ? 5 : 1;
      for (const p of P) {
        if (ch === 1) { p.y += (p.s * 40 + 20) * dt; p.x += Math.sin(t / 900 + p.o) * 20 * dt - 8 * boost * dt * 4; }
        else if (ch === 2) { p.y -= p.s * 26 * dt; p.x += Math.sin(t / 700 + p.o) * 14 * dt - boost * 6 * dt * 4; }
        else if (ch === 3) { p.x += (p.s * 18 - boost * 20) * dt; p.y += Math.sin(t / 2000 + p.o) * 4 * dt; }
        else if (ch === 4) { p.y -= p.s * 14 * dt; p.x += Math.sin(t / 1100 + p.o) * 18 * dt - boost * 6 * dt * 4; }
        else { p.y -= p.s * 18 * dt; p.x += Math.sin(t / 1300 + p.o) * 10 * dt - boost * 8 * dt * 4; }
        if (p.y < -30 || p.y > h + 30 || p.x < -40 || p.x > w + 40) Object.assign(p, mk(false), { x: boost > 1 ? w + 10 : rnd(0, w) });
        cx.fillStyle = p.c;
        if (ch === 3) { cx.globalAlpha = p.c.startsWith('#') ? .5 + .4 * Math.sin(t / 500 + p.o) : .07; cx.beginPath(); cx.arc(p.x, p.y, p.c.startsWith('#') ? 3 : p.r * 3, 0, 6.3); cx.fill(); }
        else { cx.globalAlpha = ch === 2 || ch === 5 || ch === 4 ? .55 + .4 * Math.sin(t / 400 + p.o) : .85; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.3); cx.fill(); }
      }
      cx.globalAlpha = 1;
    };
    requestAnimationFrame(frame);
    return { mode(c, m) { ch = c; mood = m || ''; P = Array.from({ length: ch === 3 ? Math.round(N * .5) : N }, () => mk(true)); stars(); },
      burst(n, colours) { const cs = colours || ['#f6dc7a', '#ff6b81', '#7ee8c4', '#9fd4ff', '#fff']; for (let i = 0; i < n; i++) { const a = rnd(0, 6.3), v = rnd(60, 360); P.push({ x: w / 2, y: h * .45, r: rnd(1.5, 3.5), s: 0, o: 0, c: cs[i % cs.length], bx: Math.cos(a) * v, by: Math.sin(a) * v - 80, life: rnd(1.2, 2.4), burst: 1 }); } const old = P.length > 400 ? P.splice(0, P.length - 400) : 0; } };
  })();
  /* confetti bursts are particles with velocity; extend the update loop cheaply */
  (function patchBurst() {
    const cv = $('fx'), cx = cv.getContext('2d'); let list = [], last = 0;
    window.__rwBurst = function (n) {
      const cs = ['#f6dc7a', '#ff6b81', '#7ee8c4', '#9fd4ff', '#fff', '#c9b0ff'];
      for (let i = 0; i < (reduce ? 20 : n); i++) { const a = Math.random() * 6.3, v = 80 + Math.random() * 380; list.push({ x: innerWidth / 2, y: innerHeight * .42, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, l: 1.4 + Math.random() * 1.4, m: 2.8, c: cs[i % cs.length], r: 1.8 + Math.random() * 2.6 }); }
      if (!patchBurst.run) { patchBurst.run = 1; requestAnimationFrame(loop); }
    };
    function loop(t) {
      const dt = Math.min(.05, (t - last) / 1000 || .016); last = t;
      const c2 = $('fxTop'), x2 = c2.getContext('2d'); c2.width = innerWidth; c2.height = innerHeight; x2.clearRect(0, 0, c2.width, c2.height);
      list = list.filter((p) => p.l > 0);
      for (const p of list) { p.vy += 420 * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt; x2.globalAlpha = Math.max(0, Math.min(1, p.l)); x2.fillStyle = p.c; x2.fillRect(p.x, p.y, p.r * 1.6, p.r * 1.6); }
      if (list.length) requestAnimationFrame(loop); else { patchBurst.run = 0; x2.clearRect(0, 0, c2.width, c2.height); }
    }
  })();
  const burst = (n) => { try { window.__rwBurst(n || 120); } catch (e) {} };

  /* ------------------------------ scene ------------------------------ *
     A "scene" = location + landmark kind + variant. Every Ann stop has its own scene (see railway_content.js),
     so between stops the train really travels: the old scenery slides away, the Conductor talks while the
     train keeps moving, then the next scene rolls in and the parcel appears.                                  */
  let cur = null, skyFront = true, ambKey = '', lastBeacon;
  const HUES = [0, -16, 14, -28, 26];
  const curCh = () => (cur && cur.ch) || 1;
  const chOf = (b) => b.ch || (C.LOCATIONS[b.loc] && C.LOCATIONS[b.loc].ch) || 1;
  const sceneOf = (b) => ({ loc: b.loc, kind: b.kind || C.LOCATIONS[b.loc].kind, ch: chOf(b), v: b.variant || 0, mood: b.mood || '' });
  const sameScene = (a, b) => a && b && a.loc === b.loc && a.kind === b.kind && a.ch === b.ch && a.v === b.v && a.mood === b.mood;
  function paintRegion(sc) {
    const ch = sc.ch, p = A.pal(ch), set = (k, v) => rw.style.setProperty(k, v);
    set('--p-glow', p.glow); set('--p-accent', p.accent); set('--p-trim', p.trim); set('--p-dark', p.dark); set('--p-wall', p.wall); set('--gnd', p.ground); set('--gnd2', p.groundDeep); set('--tie', p.tie);
    const a = skyFront ? el.sky2 : el.sky, b = skyFront ? el.sky : el.sky2;   // cross-fade the sky
    a.style.background = A.sky(ch); a.style.filter = 'hue-rotate(' + HUES[sc.v % HUES.length] + 'deg)'; a.style.opacity = 1; b.style.opacity = 0; skyFront = !skyFront;
    el.far.style.backgroundImage = A.skyline(ch, 'far', sc.v); el.mid.style.backgroundImage = A.skyline(ch, 'mid', sc.v);
    if (!el.train.innerHTML) el.train.innerHTML = A.train();
    fx.mode(ch, sc.mood);
    const ak = ch + '|' + sc.mood; if (ak !== ambKey) { ambKey = ak; Snd.ambient(ch, sc.mood); }
  }
  function drawScene(sc) { paintRegion(sc); el.lm.innerHTML = A.landmark(sc.kind, sc.ch); cur = sc; }
  function hudFor(b) {
    const ch = C.CHAPTERS[chOf(b)];
    $('hudKick').textContent = 'Chapter ' + ch.numeral + ' \u00B7 ' + ch.region;
    $('hudTitle').textContent = ch.title;
    $('hudLoc').textContent = C.LOCATIONS[b.loc].name;
  }
  /* The Last Light on the horizon gets brighter with every gift opened (scripted scenes can override with b.beacon). */
  function lightUp(over) {
    const lvl = over != null ? over : 0.08 + 0.5 * (store.stats().ann / 41);
    rw.style.setProperty('--lit', lvl); el.fb.classList.add('on'); el.fb.style.opacity = Math.min(1, 0.18 + lvl * 1.1); el.fb.style.transform = 'scale(' + (1 + lvl * 2.4) + ')';
  }
  function toast(t, ms) { el.toast.textContent = t; el.toast.classList.add('on'); setTimeout(() => el.toast.classList.remove('on'), (ms || 2600) * T); }
  /* o.instant: no travel (page load / resume).  o.during: async work done WHILE the train is moving (the dialogue). */
  async function setScene(b, o) {
    o = o || {}; const sc = sceneOf(b); stage.dataset.mood = sc.mood; hudFor(b);
    lastBeacon = b.beacon; lightUp(b.beacon);
    if (sameScene(cur, sc)) { rw.classList.remove('offtrain'); if (o.during) await o.during(); return; }
    if (!cur || o.instant) { drawScene(sc); if (o.during) await o.during(); return; }
    const newPlace = cur.loc !== sc.loc;
    el.stop.classList.remove('on');
    Snd.whistle(); rw.classList.add('moving'); el.lm.classList.add('out');
    await sleep(1500);
    if (o.during) await o.during(); else await sleep(900);   // the train keeps rolling while the Conductor talks
    drawScene(sc); el.lm.classList.remove('out'); el.lm.classList.add('pre'); void el.lm.offsetWidth; el.lm.classList.remove('pre');
    await sleep(1700); rw.classList.remove('moving'); Snd.hiss();
    if (newPlace) toast(C.LOCATIONS[sc.loc].name, 2400);
  }

  /* ------------------------------ dialogue ------------------------------ */
  let adv = null;   // function called when Ann taps/presses to advance
  const waitAdvance = () => new Promise((r) => { adv = () => { adv = null; r(); }; });
  function typeLine(text, slow) {
    return new Promise((resolve) => {
      el.dlg.classList.remove('ready'); el.txt.textContent = '';
      let i = 0, done = false; const spd = (slow ? 38 : 24) * T;
      const finish = () => { if (done) return; done = true; clearInterval(iv); el.txt.textContent = text; el.dlg.classList.add('ready'); resolve(); };
      const iv = setInterval(() => { i++; el.txt.textContent = text.slice(0, i); if (i % 3 === 0) Snd.tick(); if (i >= text.length) finish(); }, spd);
      adv = () => { adv = null; finish(); };   // a tap while typing completes the line
    });
  }
  const fill = (t) => String(t).replace(/\{ghost\}/g, store.getMeta('ghost') || 'the ghost');
  /* say(lines, o): o.persist (save line index), o.from, o.who, o.icon ('parcel' shows a parcel instead of the Conductor),
     o.btn (label: after the LAST line, a button inside the dialogue box ends it), o.instant (no typewriter) */
  async function say(lines, o) {
    o = o || {}; if (!lines || !lines.length) return;
    el.who.textContent = o.who || 'The Conductor';
    el.port.className = 'port' + (o.icon ? ' parcel' : ''); el.port.innerHTML = o.icon === 'parcel' ? A.parcel(curCh()) : A.conductor();
    $('dlgBtn').innerHTML = '';
    el.dlg.classList.add('on'); rw.classList.add('dlgOn');
    const slow = +stage.dataset.major >= 4;
    for (let k = o.from || 0; k < lines.length; k++) {
      if (o.persist) store.setSub(o.persist, k);
      if (lines[k].pause) await sleep(650);
      const text = fill(lines[k].t), last = k === lines.length - 1;
      if (o.instant) { el.txt.textContent = text; el.dlg.classList.add('ready'); } else await typeLine(text, slow);
      if (last && o.btn) {
        await new Promise((resolve) => {
          const b = document.createElement('button'); b.className = 'btn'; b.textContent = o.btn;
          b.onclick = () => { Snd.init(); Snd.tick(); $('dlgBtn').innerHTML = ''; resolve(); };
          $('dlgBtn').appendChild(b); el.dlg.classList.remove('ready'); setTimeout(() => b.focus({ preventScroll: true }), 250);
        });
      } else await waitAdvance();
    }
    el.dlg.classList.remove('on', 'ready'); rw.classList.remove('dlgOn'); el.port.className = 'port';
    await sleep(350);
  }

  const advance = () => { if (adv) adv(); };
  el.dlg.addEventListener('click', advance);
  addEventListener('keydown', (e) => {
    if (!adv || !el.dlg.classList.contains('on')) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; e.preventDefault(); advance(); }
  });

  /* ------------------------------ cards ------------------------------ */
  function card(o) {   // o: {cls, html, buttons:[{id,label,cls}], dim, high}  -> Promise(id)
    return new Promise((resolve) => {
      const lay = document.createElement('div'); lay.className = 'layer' + (o.dim === false ? '' : ' dim') + (o.high ? ' high' : '');
      const c = document.createElement('div'); c.className = 'card ' + (o.cls || ''); c.setAttribute('role', 'dialog'); c.setAttribute('aria-live', 'polite');
      c.innerHTML = o.html + '<div class="btns"></div>';
      const bw = c.querySelector('.btns');
      const addBtns = (list) => list.forEach((b) => { const x = document.createElement('button'); x.className = 'btn ' + (b.cls || ''); x.textContent = b.label; x.onclick = () => { Snd.init(); Snd.tick(); c.classList.add('out'); setTimeout(() => { lay.remove(); resolve(b.id); }, 330 * T); }; bw.appendChild(x); });
      addBtns(o.buttons || []);
      lay.appendChild(c); el.layer.after(lay); lay.style.zIndex = rw.classList.contains('watching') ? 70 : 42;
      const first = bw.querySelector('button'); if (first) setTimeout(() => first.focus({ preventScroll: true }), 400);
      c.addButtons = addBtns; if (o.onMount) o.onMount(c);
    });
  }
  const cta = (label) => new Promise((resolve) => {   // a single calm button in the dialogue slot
    const w = document.createElement('div'); w.className = 'actbar';
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = label;
    b.onclick = () => { Snd.init(); w.remove(); resolve(); }; w.appendChild(b); rw.appendChild(w); setTimeout(() => b.focus({ preventScroll: true }), 300);
  });

  /* ------------------------------ media ------------------------------ */
  function playMedia(o) {   // o:{kind:'video'|'audio', src, title, resumeId, cls, buttonLabel, lazyOpen} -> Promise when finished (or ann gives up)
    return new Promise((resolve) => {
      const m = el.media; m.className = 'media on ' + (o.cls || ''); m.innerHTML = '';
      if (o.cls && /theatre/.test(o.cls)) m.insertAdjacentHTML('beforeend', '<div class="curtain l"></div><div class="curtain r"></div>');
      rw.classList.add('watching'); stage.dataset.watching = 1;
      if (o.title) m.insertAdjacentHTML('beforeend', '<div class="ptitle">' + esc(o.title) + '</div>');
      const bar = document.createElement('div'); bar.className = 'bar';
      let done = false, trouble = null;
      const end = () => { if (done) return; done = true; clearTimeout(trouble); try { v && v.pause(); } catch (e) {} m.classList.remove('on', 'open'); rw.classList.remove('watching'); m.innerHTML = ''; delete stage.dataset.watching; resolve(); };
      const contBtn = (label, cls) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || 'gold'); b.textContent = label; b.onclick = end; bar.appendChild(b); setTimeout(() => b.focus({ preventScroll: true }), 200); return b; };
      const missing = (why) => {
        if (m.querySelector('.placeholder') || done) return;
        const ph = document.createElement('div'); ph.className = 'placeholder';
        ph.textContent = DEV ? '[media not added yet: ' + o.src + ']' : (o.kind === 'audio' ? 'This one couldn\u2019t play on this device.' : 'This video couldn\u2019t load on this device.');
        if (v) v.replaceWith(ph); else m.insertBefore(ph, bar);
        bar.innerHTML = ''; const n = document.createElement('div'); n.className = 'note'; n.textContent = 'Check you\u2019re online and try again, or carry on.'; bar.appendChild(n);
        const retry = document.createElement('button'); retry.className = 'btn ghost'; retry.textContent = 'Try again'; retry.onclick = () => { done = true; m.classList.remove('on'); rw.classList.remove('watching'); m.innerHTML = ''; playMedia(o).then(resolve); }; bar.appendChild(retry);
        contBtn('Continue anyway', 'gold'); console.warn('media problem', o.src, why || '');
      };
      let v = null;
      if (o.kind === 'audio') {
        m.classList.add('song');
        m.insertAdjacentHTML('beforeend', '<div class="songart" id="sArt">' + A.beaconFar() + '</div>');
        v = document.createElement('audio'); v.src = o.src; v.preload = 'auto'; m.appendChild(v);
        const pl = document.createElement('button'); pl.className = 'songplay'; pl.textContent = '\u25B6'; pl.setAttribute('aria-label', 'Play / pause');
        const sc = document.createElement('input'); sc.type = 'range'; sc.className = 'scrub'; sc.min = 0; sc.max = 1000; sc.value = 0; sc.setAttribute('aria-label', 'Position');
        pl.onclick = () => { Snd.init(); if (v.paused) v.play().catch(() => {}); else v.pause(); };
        v.onplay = () => { pl.textContent = '\u275A\u275A'; $('sArt') && $('sArt').classList.add('playing'); };
        v.onpause = () => { pl.textContent = '\u25B6'; $('sArt') && $('sArt').classList.remove('playing'); };
        v.ontimeupdate = () => { if (v.duration) sc.value = (v.currentTime / v.duration) * 1000; };
        sc.oninput = () => { if (v.duration) v.currentTime = (sc.value / 1000) * v.duration; };
        m.appendChild(pl); m.appendChild(sc);
      } else {
        v = document.createElement('video'); v.src = o.src; v.controls = true; v.playsInline = true; v.preload = 'auto'; m.appendChild(v);
      }
      m.appendChild(bar);
      Snd.ambient(0); try { Snd.set && 0; } catch (e) {}
      v.addEventListener('error', () => missing('error'));
      v.addEventListener('ended', () => { if (o.resumeId) store.setPos(o.resumeId, 0); bar.innerHTML = ''; contBtn(o.buttonLabel || 'Continue'); });
      if (o.resumeId) {
        const at = store.state.pos[o.resumeId] || 0, step = { t: 0 };
        v.addEventListener('loadedmetadata', () => { if (at > 5 && at < v.duration - 10) { try { v.currentTime = at; } catch (e) {} } });
        v.addEventListener('timeupdate', () => { if (v.currentTime - step.t > 5) { step.t = v.currentTime; store.setPos(o.resumeId, v.currentTime); } });
      }
      // can't tell her to wait forever if the file never starts
      trouble = setTimeout(() => { if (!done && v.readyState < 3 && v.paused && !bar.querySelector('button')) { const t = document.createElement('button'); t.className = 'btn ghost'; t.textContent = 'Trouble playing? Continue anyway'; t.onclick = end; bar.appendChild(t); } }, 20000);
      if (o.cls && /theatre/.test(o.cls)) setTimeout(() => { m.classList.add('open'); }, 500);
      const p = v.play(); if (p && p.catch) p.catch(() => { /* needs a tap: native controls / play button are there */ });
    });
  }
  function giftVideoSrc(g) { return C.MEDIA.giftVideo(g); }

  /* ------------------------------ beat runners ------------------------------ */
  function selectStop(b) {   // Ann taps the parcel to open the stop
    return new Promise((resolve) => {
      const sp = el.stop; sp.innerHTML = A.parcel(chOf(b)) + '<span class="chip">Stop ' + pad(b.n) + '</span>';
      sp.setAttribute('aria-label', 'Open stop ' + b.n); sp.classList.add('on');
      toast('Tap the parcel to open this stop', 3200);
      sp.onclick = () => { Snd.init(); Snd.chime(); sp.classList.remove('on'); sp.onclick = null; resolve(); };
      setTimeout(() => sp.focus({ preventScroll: true }), 500);
    });
  }
  async function runAnn(b, sub) {
    const g = C.GIFTS[b.n - 1], gaps = C.SHOW_GAPS;
    stage.dataset.major = b.major || 0;
    let phase = sub || 'transit', li0 = 0;
    if (phase === 'say') phase = 'intro';
    if (phase === 'transit') {   // the train travels to this stop's own scene; the Conductor talks on the way
      store.setSub('transit');
      await setScene(b, { instant: !cur, during: cur && b.transit.length ? () => say(b.transit) : null });
      phase = 'select';
    } else { await setScene(b, { instant: true }); if (phase === 'intro') li0 = store.state.li || 0; }
    if (phase === 'select') {
      if (!b.skipFind) { store.setSub('select'); await selectStop(b); }
      phase = 'intro';
    }
    if (phase === 'intro') {
      await say(b.lines, { persist: 'intro', from: li0 });
      phase = b.skipFind ? 'video' : 'find';
    }
    if (phase === 'find') {   // a prompt in the dialogue slot, not a popup
      store.setSub('find');
      const text = g.hint ? g.hint.replace(/\s*\n+\s*/g, ' ') : (gaps ? '[the \u201Chow to spot this present\u201D clue hasn\u2019t been added yet \u2014 see GIFT_CONTENT in railway_content.js]' : 'Time to find your next present.');
      await say([{ t: text }], { who: 'Find your present', icon: 'parcel', btn: 'Found it', instant: true });
      phase = 'video';
    }
    if (phase === 'video') {
      store.setSub('video');
      await playMedia({ kind: 'video', src: giftVideoSrc(g), buttonLabel: 'Continue' });
      phase = 'details';
    }
    if (phase === 'details') {
      store.setSub('details');
      Snd[b.major ? 'grand' : 'chime'](); burst(b.major ? 220 : 90);
      const desc = g.desc ? paras(g.desc) : (gaps ? '<p class="todo">[your write-up for this gift hasn\u2019t been added yet \u2014 see GIFT_CONTENT in railway_content.js]</p>' : '');
      await card({ cls: b.major ? 'grand' : '', html: '<h2 class="reveal-name">' + esc(g.name) + '</h2>' + (desc ? '<div class="rule"></div>' + desc : '') + (g.extra || ''), buttons: [{ id: 'ok', label: 'Continue journey' }] });
    }
    stage.dataset.major = 0;
  }

  async function runTristan(b, sub) {   // his line(s) in the dialogue box, one button, then straight on to the next stop
    rw.classList.add('paused'); store.setSub('prompt');
    if (!cur) await setScene(b, { instant: true });
    await say(b.lines, { btn: 'Continue journey' });
    rw.classList.remove('paused');
  }

  async function revealUnlock(b, sub) {
    const pg = C.PAGES[b.unlock.page];
    if (!store.unlock(b.unlock.page)) { console.warn('unlock refused (requirements not met):', b.unlock.page, store.missingFor(b.unlock.page)); return; }
    Snd.chime(); burst(70);
    const glyph = { shrine: '\u26E9', snowglobe: '\u2744', bestle: '\uD83D\uDD24', pairs: '\uD83C\uDCCF', dutch: '\uD83C\uDDF3\uD83C\uDDF1', phasmo: '\uD83D\uDC7B', cards: '\u2709', timecapsule: '\u231B', music: '\u266B', videos: '\uD83C\uDFAC', wrapped: '\u2728' }[b.unlock.page] || '\u2605';
    store.setSub('card'); refreshMenu();
    const p = card({ cls: 'night unlock', dim: false, high: true, html: '<div class="stampicon">' + glyph + '</div><div class="kick">A new discovery</div><div class="big">' + esc(pg.title) + '</div><div class="rule"></div>', buttons: [] });
    await sleep(900);
    if (b.unlock.after && b.unlock.after.length) await say(b.unlock.after);
    const c = document.querySelector('#rw .card.unlock');
    if (c && c.addButtons) {
      const go = pg.built;
      c.addButtons([{ id: 'go', label: pg.btn, cls: 'gold' }, { id: 'stay', label: go ? 'Keep riding' : '', cls: 'alt' }].filter((x) => x.label));
    }
    const choice = await p;
    if (choice === 'go' && pg.built) { store.complete(b); location.href = pg.file; await new Promise(() => {}); }   // progress is saved first; the nav's "Gifts" link brings her back
  }

  async function runGame(b, sub) {   // the investigation: no lobby, no "van" - the railway's equipment carriage opened in the last scene
    await new Promise((resolve) => {
      const g = el.game;
      const close = () => { removeEventListener('message', onMsg); g.classList.remove('on'); g.innerHTML = ''; rw.classList.remove('watching'); };
      const onMsg = (e) => {
        if (e.origin !== location.origin || !e.data || e.data.type !== 'phasmo-complete') return;
        if (e.data.ghost) store.setMeta('ghost', e.data.ghost);
        close(); rw.classList.remove('carriageOpen'); resolve();
      };
      const open = () => {
        g.innerHTML = '<button class="leave" aria-label="Step back out of the carriage">\u2715 step outside</button><iframe title="The investigation" allow="autoplay; fullscreen" src="' + (b.game === 'phasmo' ? 'phasmo.html?railway=1' : '') + '"></iframe>';
        g.classList.add('on'); rw.classList.add('watching'); Snd.ambient(0); addEventListener('message', onMsg);
        g.querySelector('.leave').onclick = async () => {
          const a = await card({ cls: 'night', html: '<h2>Step outside?</h2><p>The ghost is still out there. You can go back in whenever you like.</p>', buttons: [{ id: 'stay', label: 'Keep investigating' }, { id: 'leave', label: 'Step outside', cls: 'alt' }] });
          if (a === 'leave') { close(); again(); }
        };
        if (DEV) { const d = document.createElement('button'); d.className = 'leave'; d.style.right = '11rem'; d.textContent = 'DEV: mark solved'; d.onclick = () => onMsg({ origin: location.origin, data: { type: 'phasmo-complete', ghost: 'Aswang' } }); g.appendChild(d); }
        const f = g.querySelector('iframe'); f.addEventListener('load', () => { try { f.contentWindow.focus(); } catch (e) {} });
      };
      const again = async () => { await cta('Back into the carriage'); open(); };
      store.setSub('game'); open();
    });
  }

  async function playVirtual(b, sub) {
    const v = C.VIRTUAL[b.virtual];
    stage.dataset.major = b.major || 0;
    if (!sub || sub === 'intro' || sub === 'say') await say(b.lines, { persist: 'intro' });
    store.setSub('media');
    if (b.virtual === 'fashion_show') {
      await card({ cls: 'night', html: '<div class="kick">The final event</div><h2>' + esc(v.title) + '</h2><div class="rule"></div><p>About half an hour. Settle in somewhere comfortable.</p>', buttons: [{ id: 'ok', label: 'Take your seat', cls: 'gold' }] });
    }
    Snd.grand();
    await playMedia({ kind: v.kind, src: v.media, title: b.virtual === 'fashion_show' ? '' : v.title, cls: b.virtual === 'fashion_show' ? 'theatre' : '', resumeId: v.long ? b.id : null, buttonLabel: 'Continue' });
    store.setSub('after'); burst(160); Snd.grand();
    if (b.after && b.after.length) await say(b.after);
    stage.dataset.major = 0;
  }

  async function runChapter(b) {
    const ch = C.CHAPTERS[b.ch], first = b.ch === 1;
    el.chap.className = 'chap on' + (first ? '' : '');
    el.chap.innerHTML = '<div class="num">Chapter ' + ch.numeral + '</div><div class="ln"></div><div class="ttl">' + esc(ch.title) + '</div><div class="ln"></div><div class="reg">' + esc(ch.region) + '</div><div class="hint">tap to continue</div>';
    rw.classList.add('moving'); Snd.whistle();
    await sleep(1300);
    await setScene({ loc: b.loc, ch: b.ch }, { instant: !cur });
    rw.classList.add('moving');
    await new Promise((r) => { const t = setTimeout(done, 5200 * T); function done() { clearTimeout(t); el.chap.removeEventListener('click', done); r(); } setTimeout(() => el.chap.addEventListener('click', done), 2400 * T); });
    el.chap.classList.remove('on'); rw.classList.remove('moving'); Snd.hiss(); await sleep(900);
  }

  async function runScene(b, sub) {
    if (b.title) {   // the opening title card
      el.chap.className = 'chap on title';
      el.chap.innerHTML = '<div class="ttl">The Keepsake<br>Railway</div><div class="ln"></div><div class="reg">An extraordinary journey awaits.</div><div class="hint">tap to begin</div>';
      await new Promise((r) => { const f = () => { el.chap.removeEventListener('click', f); r(); }; setTimeout(() => el.chap.addEventListener('click', f), 1600 * T); });
      Snd.init(); el.chap.classList.remove('on'); await sleep(900);
    }
    if (!sub || sub === 'intro' || sub === 'say') await say(b.lines, { persist: 'intro', from: sub === 'intro' ? (store.state.li || 0) : 0 });
    if (b.effect === 'carriage') {   // one of the carriages opens up, full of equipment
      Snd.whistle(); rw.classList.add('carriageOpen'); await sleep(2400); Snd.chime();
      if (b.post && b.post.length) await say(b.post);
    }
    if (b.btn) await cta(b.btn);
    if (b.departs) { Snd.whistle(); rw.classList.add('moving', 'leaving'); await sleep(2600); rw.classList.remove('leaving'); rw.classList.add('offtrain'); await sleep(200); rw.classList.remove('moving'); void rw.offsetWidth; rw.classList.remove('offtrain'); rw.classList.add('arriving'); await sleep(50); rw.classList.remove('arriving'); }
    if (b.unlock) await revealUnlock(b, sub);
    if (b.ending === 'light') {
      Snd.grand(); burst(260);
      await card({ cls: 'night', dim: true, html: '<div class="big" style="font:italic 700 clamp(2rem,8vw,3.4rem) \'Playfair Display\',serif;color:var(--p-glow)">' + esc(b.endTitle) + '</div>', buttons: [{ id: 'ok', label: 'Continue' }] });
      await say(b.after);
      await card({ cls: 'night', html: '<h2>' + esc(b.endText) + '</h2>', buttons: [{ id: 'ok', label: 'Continue' }] });
    }
  }

  /* ------------------------------ run loop ------------------------------ */
  async function run(b) {
    const sub = store.state.sub;
    if (b.type === 'chapter') await runChapter(b);
    else if (b.type === 'ann') await runAnn(b, sub);
    else if (b.type === 'tristan') await runTristan(b, sub);
    else {   // scenes, virtual experiences, the game: travel there (with the Conductor talking on the way), then play
      const resume = !cur;
      await setScene(b, { instant: resume, during: !resume && b.transit && b.transit.length && !sub ? () => say(b.transit) : null });
      stage.dataset.mood = b.mood || '';
      if (b.type === 'scene') await runScene(b, sub);
      else if (b.type === 'virtual') await playVirtual(b, sub);
      else if (b.type === 'game') await runGame(b, sub);
    }
    store.complete(b); refreshHud();
  }
  function refreshHud() {
    if (cur) lightUp(lastBeacon); const s = store.stats(), tot = s.annTotal + s.tristanTotal + s.virtualTotal + 1; const done = s.ann + s.tristan + s.virtual + (store.state.comp['g:phasmo'] ? 1 : 0); el.prog.style.width = (done / tot * 100).toFixed(1) + '%'; $('badge').textContent = s.pages; $('badge').style.display = s.pages ? '' : 'none'; }

  async function finish() {
    const last = SEQ[SEQ.length - 1]; await setScene(last, { instant: true });
    stage.dataset.major = 0; rw.style.setProperty('--lit', 1);
    const a = await card({ cls: 'night', dim: false, html: '<div class="kick">The Keepsake Railway</div><h2>The light is shining</h2><div class="rule"></div><p>Everything you\u2019ve unlocked stays open. You can come back any time.</p>', buttons: [{ id: 'menu', label: 'See my pages', cls: 'gold' }, { id: 'home', label: 'Back to the website', cls: 'alt' }] });
    if (a === 'home') location.href = 'index.html'; else { openMenu(); finish(); }
  }

  /* ------------------------------ menu ------------------------------ */
  const GL = { shrine: '\u26E9', snowglobe: '\u2744', bestle: '\uD83D\uDD24', pairs: '\uD83C\uDCCF', dutch: '\uD83C\uDDF3\uD83C\uDDF1', phasmo: '\uD83D\uDC7B', cards: '\u2709', timecapsule: '\u231B', music: '\u266B', videos: '\uD83C\uDFAC', wrapped: '\u2728' };
  function refreshMenu() {
    const s = store.stats(), cur = SEQ[Math.min(store.state.idx, SEQ.length - 1)], m = el.menu;
    let h = '<button class="hbtn x" id="menuX" aria-label="Close menu">\u2715</button><h3>The Keepsake Express</h3><div style="color:var(--ui-dim)">' + (cur ? esc(C.LOCATIONS[cur.loc].name) : '') + '</div>';
    h += '<h4>Your journey</h4><div class="row"><span>Your gifts</span><em>' + s.ann + ' / ' + s.annTotal + '</em></div><div class="bar"><i style="width:' + (s.ann / s.annTotal * 100) + '%"></i></div><div class="row"><span>Conductor\u2019s turns</span><em>' + s.tristan + ' / ' + s.tristanTotal + '</em></div><div class="row"><span>Special experiences</span><em>' + (s.virtual + (store.state.comp['g:phasmo'] ? 1 : 0)) + ' / ' + (s.virtualTotal + 1) + '</em></div>';
    h += '<h4>Chapters</h4>';
    Object.values(C.CHAPTERS).forEach((c) => { const here = cur && chOf(cur) === c.n && !s.finished; const of = SEQ.filter((b) => b.type === 'ann' && b.ch === c.n); const dn = of.filter((b) => store.state.done[b.id]).length; h += '<div class="row' + (here ? ' you' : '') + '"><span>' + c.numeral + '. ' + esc(c.title) + '</span><em>' + (c.n === 5 && s.finished ? 'complete' : dn + '/' + of.length) + '</em></div>'; });
    h += '<h4>Pages you\u2019ve found (' + s.pages + ' / ' + s.pagesTotal + ')</h4>';
    Object.keys(C.PAGES).forEach((k) => { const p = C.PAGES[k], u = store.isUnlocked(k); h += u ? '<div class="pg"><span class="gl">' + GL[k] + '</span>' + (p.built ? '<a href="' + p.file + '">' + esc(p.label) + '</a>' : '<span>' + esc(p.label) + ' <em style="color:var(--ui-dim)">(coming soon)</em></span>') + '</div>' : '<div class="pg locked"><span class="gl">\uD83D\uDD12</span><span>Not discovered yet</span></div>'; });
    h += '<h4>Settings</h4><button class="link" id="mSound">' + (Snd.on ? '\uD83D\uDD0A Sound on' : '\uD83D\uDD07 Sound off') + '</button><button class="link" id="mHome">\u2190 Back to the website</button>';
    m.innerHTML = h;
    $('menuX').onclick = closeMenu; $('mSound').onclick = () => { Snd.init(); Snd.set(!Snd.on); refreshMenu(); }; $('mHome').onclick = () => { location.href = 'index.html'; };
  }
  function openMenu() { refreshMenu(); el.menu.classList.add('on'); el.scrim.classList.add('on'); }
  function closeMenu() { el.menu.classList.remove('on'); el.scrim.classList.remove('on'); }
  $('btnMenu').onclick = openMenu; el.scrim.onclick = closeMenu;
  $('btnSound').onclick = () => { Snd.init(); Snd.set(!Snd.on); $('btnSound').textContent = Snd.on ? '\uD83D\uDD0A' : '\uD83D\uDD07'; };
  $('btnSound').textContent = Snd.on ? '\uD83D\uDD0A' : '\uD83D\uDD07';
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  addEventListener('pointerdown', () => Snd.init(), { once: true });

  /* ------------------------------ developer tools (?dev=1) ------------------------------ */
  function devPanel() {
    const d = document.createElement('div'); d.className = 'dev';
    d.innerHTML = '<b>DEV</b> beat <select id="dSel">' + SEQ.map((b) => '<option value="' + b.i + '">' + b.i + ' \u00B7 ' + b.id + '</option>').join('') + '</select><button id="dGo">go</button><br><button id="dUnl">unlock all pages</button><button id="dGame">mark game solved</button><button id="dRes">reset ALL</button><button id="dGap">content gaps</button><pre id="dOut"></pre>';
    rw.appendChild(d); $('dSel').value = Math.min(store.state.idx, SEQ.length - 1);
    $('dGo').onclick = () => { store.goTo(+$('dSel').value); location.reload(); };
    $('dUnl').onclick = () => { store.devUnlockAll(); refreshMenu(); $('dOut').textContent = 'all pages unlocked'; };
    $('dGame').onclick = () => { store.state.comp['g:phasmo'] = 1; store.save(); $('dOut').textContent = 'game flagged complete'; };
    $('dRes').onclick = () => { if (confirm('Erase ALL railway progress and unlocks on this account?')) { store.reset(); location.href = location.pathname + '?dev=1'; } };
    $('dGap').onclick = async () => {
      const o = $('dOut'); o.textContent = 'checking\u2026'; const miss = { hint: 0, desc: 0 }, vids = [];
      for (const g of C.GIFTS) { if (!g.hint) miss.hint++; if (!g.desc) miss.desc++; }
      const urls = C.GIFTS.map((g) => C.MEDIA.giftVideo(g)).concat([C.MEDIA.musicVideo, C.MEDIA.song, C.MEDIA.fashionShow]);
      await Promise.all(urls.map((u) => fetch(u, { method: 'HEAD' }).then((r) => { if (!r.ok) vids.push(u); }).catch(() => vids.push(u))));
      o.textContent = 'gifts without a find-it clue: ' + miss.hint + '/41\ngifts without a write-up: ' + miss.desc + '/41\nmissing media files: ' + vids.length + '/' + urls.length + '\n' + vids.slice(0, 60).join('\n');
    };
  }

  /* ------------------------------ boot ------------------------------ */
  async function boot() {
    store.load(); window.__rw = { store: store, C: C }; el.fb.innerHTML = A.beaconFar();
    if (DEV) devPanel();
    refreshHud();
    if (store.saveFailed || !ls) toast('Progress can\u2019t be saved in this browser mode', 5000);
    const idx = store.state.idx;
    if (idx >= SEQ.length) { await finish(); return; }
    if (idx > 0) { const b = SEQ[idx]; if (b.type !== 'ann') await setScene(b, { instant: true }); toast('Welcome back \u2014 ' + C.LOCATIONS[b.loc].name, 3200); await sleep(900); }
    while (store.state.idx < SEQ.length) { await run(SEQ[store.state.idx]); }
    await finish();
  }
  boot().catch((e) => { console.error(e); toast('Something went wrong \u2014 refresh to carry on from your last saved spot', 8000); });
})();
