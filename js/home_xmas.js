/* home_xmas.js - full-width "Christmas 2026" banner, the FIRST of the three home-page banners (Christmas, University, Wrapped).
   Shown SHOW..HIDE. Links to the Christmas page. Test any day with ?date=YYYY-MM-DD on index.html.
   Self-contained: injects its own CSS and canvas. Fills <div id="slot-xmas"> in index.html. */
(function(){
  'use strict';
  const SHOW = '2026-12-01', HIDE = '2027-01-12', PAGE = 'christmas_2026.html';   /* EDIT ME (HIDE = day the banner disappears) */
  const GIFT_DATE = [2027, 1, 11], GIFT_LABEL = '11 January';   /* EDIT ME: gift opening [y, m, d] + how it reads */
  const dm = (location.search.match(/[?&]date=(\d{4}-\d{2}-\d{2})/) || [])[1], t0 = Date.now();
  const now = () => dm ? new Date(new Date(dm + 'T12:00:00').getTime() + Date.now() - t0) : new Date();
  const at = s => new Date(s + 'T00:00:00');
  const n0 = now(); if(n0 < at(SHOW) || n0 >= at(HIDE)) return;
  const anchor = document.querySelector('section.wrap[aria-labelledby="go-title"]'); if(!anchor) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const Y = n0.getFullYear(), mon = n0.getMonth(), day = n0.getDate(), inDec = mon === 11, jan = mon === 0;
  const toXmas = Math.round((new Date(Y, 11, 25) - new Date(Y, mon, day)) / 864e5);
  const GD = new Date(GIFT_DATE[0], GIFT_DATE[1]-1, GIFT_DATE[2]), TODAY = new Date(Y, mon, day), XMAS = new Date(jan ? Y - 1 : Y, 11, 25);
  const tg = Math.round((GD - TODAY) / 864e5), giftTotal = Math.max(0, Math.round((GD - XMAS) / 864e5) - 1), gIdx = TODAY >= GD ? giftTotal + 1 : Math.round((TODAY - XMAS) / 864e5);
  let num, sub;
  if(!jan && toXmas > 1){ num = String(toXmas); sub = 'sleeps until Christmas'; }
  else if(!jan && toXmas === 1){ num = '1'; sub = 'sleep until Christmas'; }
  else if(!jan && toXmas === 0){ num = '🎄'; sub = 'Merry Christmas, Bestie Ann!'; }
  else if(tg > 1){ num = String(tg); sub = 'sleeps until the gifts'; }
  else if(tg === 1){ num = '1'; sub = 'sleep until the gifts'; }
  else { num = '🎁'; sub = tg === 0 ? 'gift opening day!' : 'happy new year, Bestie Ann'; }
  const door = inDec && day <= 25 ? 'Door ' + day + ' is open today' : (gIdx >= 1 && gIdx <= giftTotal ? 'A new gift is under the tree today' : (gIdx > giftTotal ? 'every gift is under the tree' : ''));

  const GR = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E\")";
  const css = document.createElement('style');
  css.textContent = `
  html{overflow-x:clip}
  .xb-full{position:relative;overflow:hidden;isolation:isolate;width:100vw;margin:2.4rem 0 2.8rem calc(50% - 50vw);background:#0b2217;color:#fff8ea;--px:0}
  .xb-bg{position:absolute;inset:0;z-index:-2}
  .xb-au{position:absolute;width:60vmax;height:60vmax;border-radius:50%;filter:blur(90px);opacity:.5;animation:xbDr 18s ease-in-out infinite alternate}
  .xb-au:nth-child(1){left:-18vmax;top:-24vmax;background:#1f7a4d}.xb-au:nth-child(2){right:-24vmax;top:2vmax;background:#b3162a;opacity:.38;animation-delay:-6s}.xb-au:nth-child(3){left:26vw;bottom:-40vmax;background:#c9a22a;opacity:.26;animation-delay:-12s}
  @keyframes xbDr{to{transform:translate(8vmax,6vmax) scale(1.18)}}
  .xb-cv{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
  .xb-gr{position:absolute;inset:0;z-index:1;pointer-events:none;opacity:.15;mix-blend-mode:overlay;background:${GR}}
  .xb-edge{position:relative;z-index:3;height:6px;background:repeating-linear-gradient(90deg,#c4172a 0 28px,#fffaf3 28px 40px,#1f7a4d 40px 68px,#fffaf3 68px 80px)}
  .xb-in{position:relative;z-index:2;max-width:1100px;margin:0 auto;padding:3.4rem 1.2rem 3.8rem;display:grid;grid-template-columns:1fr 1.15fr;gap:2.4rem;align-items:center}
  .xb-count{text-align:center}
  .xb-wreath{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;width:min(100%,330px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,rgba(246,220,122,.16),transparent 66%);border:10px solid #14663f;box-shadow:inset 0 0 0 4px #0e4a2d,0 0 60px rgba(246,220,122,.22),0 0 0 3px #1f7a4d;animation:xbPulse 5s ease-in-out infinite}
  @keyframes xbPulse{50%{box-shadow:inset 0 0 0 4px #0e4a2d,0 0 84px rgba(246,220,122,.36),0 0 0 3px #1f7a4d}}
  .xb-num{font:700 clamp(4.4rem,13vw,7.4rem)/1 'Playfair Display',serif;color:#f6dc7a;text-shadow:0 0 22px rgba(246,220,122,.5)}
  .xb-sub{font:italic 400 1.2rem 'Playfair Display',serif;max-width:12rem;line-height:1.25}
  .xb-kick{font:600 clamp(1.5rem,4vw,2.1rem) 'Caveat',cursive;color:#f6dc7a}
  .xb-h{font:700 clamp(2.6rem,7.4vw,5rem)/.95 'Playfair Display',serif;letter-spacing:-.03em;margin:.3rem 0 1rem;color:#fff8ea}
  .xb-h span{display:block;font-style:italic;font-weight:400;color:#f6dc7a}
  .xb-p{font-size:1.2rem;max-width:30rem;color:#f1ece0;margin-bottom:.9rem;line-height:1.55}
  .xb-chip{display:inline-block;margin:0 .5rem .5rem 0;padding:.25rem 1rem;border:1.5px solid rgba(246,220,122,.6);border-radius:26px;background:rgba(0,0,0,.25);font:600 1.3rem 'Caveat',cursive;color:#f6dc7a}
  .xb-gift{font:600 1.3rem 'Caveat',cursive;color:#ffd9d4;margin:.2rem 0 1.5rem;max-width:30rem}
  .xb-btn{display:inline-block;background:linear-gradient(180deg,#e0343c,#b3162a);color:#fff;font:700 1.35rem 'Playfair Display',serif;text-decoration:none;padding:1.05rem 2.6rem;border-radius:99px;box-shadow:0 8px 0 #6e0b16,0 18px 40px rgba(0,0,0,.45);transition:transform .15s,box-shadow .15s}
  .xb-btn:hover{transform:translateY(3px);box-shadow:0 5px 0 #6e0b16,0 12px 30px rgba(0,0,0,.45)}
  .xb-btn:focus-visible{outline:3px solid #f6dc7a;outline-offset:4px}
  @media(max-width:820px){.xb-in{grid-template-columns:1fr;text-align:center;padding:2.6rem 1.2rem 3rem}.xb-wreath{width:230px}.xb-p,.xb-gift{margin-inline:auto}}
  @media(prefers-reduced-motion:reduce){.xb-au,.xb-wreath{animation:none}}`;
  document.head.appendChild(css);

  const sec = document.createElement('section'); sec.className = 'xb-full'; sec.setAttribute('aria-label', 'Christmas 2026');
  sec.innerHTML = '<div class="xb-bg"><i class="xb-au"></i><i class="xb-au"></i><i class="xb-au"></i></div><canvas class="xb-cv" aria-hidden="true"></canvas><div class="xb-gr"></div><div class="xb-edge"></div>'
    + '<div class="xb-in"><div class="xb-count"><div class="xb-wreath"><div class="xb-num">' + num + '</div><div class="xb-sub">' + sub + '</div></div></div><div>'
    + '<div class="xb-kick"></div>'
    + '<h2 class="xb-h">Christmas 2026<span>is here.</span></h2>'
    + '<p class="xb-p"></p>'
    + (door ? '<span class="xb-chip">🗓 ' + door + '</span>' : '')
    + '<a class="xb-btn" href="' + PAGE + '">Step into the cabin</a></div></div><div class="xb-edge"></div>';
  const slot = document.getElementById('slot-xmas'); if(slot) slot.appendChild(sec); else anchor.parentNode.insertBefore(sec, anchor);

  /* canvas: gentle snowfall + gold bokeh */
  const cv = sec.querySelector('canvas'), cx = cv.getContext('2d'); let W = 0, H = 0, P = [], vis = true;
  const R = (a, b) => a + Math.random() * (b - a);
  function size(){ const r = sec.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0);
    P = []; const n = Math.round(W / 14);
    for(let i = 0; i < n; i++) P.push({ k:'f', x:R(0,W), y:R(0,H), r:R(1,3.6), vy:R(14,46), vx:R(-8,8), z:R(.4,1), ph:R(0,6) });
    for(let i = 0; i < Math.round(W / 60); i++) P.push({ k:'b', x:R(0,W), y:R(0,H), r:R(10,34), vy:R(-8,-2), vx:0, z:R(.3,1), ph:0 }); }
  let last = performance.now();
  function frame(t){ const dt = Math.min(80, t - last) / 1000; last = t;
    if(vis){ cx.clearRect(0, 0, W, H);
      for(const p of P){ if(!reduce){ p.y += p.vy * dt * p.z; p.x += (p.vx + (p.k === 'f' ? Math.sin(t / 1400 + p.ph) * 10 : 0)) * dt; }
        if(p.y > H + 20) p.y = -20; if(p.y < -40) p.y = H + 30; if(p.x < -20) p.x = W + 10; if(p.x > W + 20) p.x = -10;
        if(p.k === 'f'){ cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = .45 + .45 * p.z; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); cx.globalAlpha = 1; }
        else { cx.globalCompositeOperation = 'lighter'; const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, 'rgba(246,220,122,.24)'); g.addColorStop(1, 'rgba(246,220,122,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); } } }
    if(!reduce) requestAnimationFrame(frame); }
  size(); requestAnimationFrame(frame); if(reduce) frame(performance.now());
  if('IntersectionObserver' in window) new IntersectionObserver(e => { vis = e[0].isIntersecting; }, { threshold: 0 }).observe(sec);
  addEventListener('resize', size);
})();
