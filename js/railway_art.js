/* ==========================================================================
   railway_art.js - every picture on the railway, drawn in code (no image files needed).
   --------------------------------------------------------------------------
   RailwayArt.landmark(kind, chapter)  -> SVG string (viewBox 640x360, sits on the ground line)
   RailwayArt.skyline(chapter, 'far'|'mid') -> CSS background-image url(...) for a tileable horizon
   RailwayArt.sky(chapter, tweak)      -> CSS gradient for the sky
   RailwayArt.train() / conductor() / parcel() / beaconFar()
   Several stops share one landmark `kind`, so a handful of drawings covers 29 locations.
   To change a region's colours, edit PAL. To add a landmark, add a function to LM.
   ========================================================================== */
(function (root) {
  'use strict';

  /* chapter palettes */
  const PAL = {
    1: { snowy: true, sky: ['#07172e', '#17406b', '#3d79a0', '#f0c9a0'], far: '#1c3f66', mid: '#10304f', ground: '#e8f1f8', groundDeep: '#b9cce0', wall: '#7a4a34', roof: '#eef5fb', trim: '#c8943a', glow: '#ffd98a', accent: '#c0313a', dark: '#2a1c24', snow: '#eef5fb', tie: '#5a4638' },
    2: { sky: ['#1f0b46', '#6a1d7a', '#d2487a', '#ffb25e'], far: '#4a1a6a', mid: '#341050', ground: '#3b2352', groundDeep: '#2a163d', wall: '#c8386e', roof: '#26a0ae', trim: '#ffd34a', glow: '#fff0a0', accent: '#7a3fd0', dark: '#2c0e44', snow: '#ffffff', tie: '#5a3a6a' },
    3: { sky: ['#05080c', '#101c22', '#27403f', '#5a7a6a'], far: '#14201f', mid: '#0b1415', ground: '#1b251f', groundDeep: '#0f1612', wall: '#3a3f48', roof: '#1d2128', trim: '#6a7a70', glow: '#9be8c8', accent: '#9a5a9a', dark: '#07090c', snow: '#8a9a98', tie: '#2a2a22' },
    4: { sky: ['#2c1f46', '#8a4a5e', '#e8946a', '#fbe0a6'], far: '#6a4a5a', mid: '#4a3a46', ground: '#6a7f52', groundDeep: '#4a5c3a', wall: '#b88a5a', roof: '#8a4a3a', trim: '#e8c88a', glow: '#ffd9a0', accent: '#6a8a5a', dark: '#3a2a2a', snow: '#f4e8d0', tie: '#5a4430' },
    5: { sky: ['#030520', '#140d54', '#3a1a8a', '#7a4ac0'], far: '#1a1470', mid: '#100a4a', ground: '#0e0c34', groundDeep: '#080722', wall: '#2a2a5a', roof: '#4a3a8a', trim: '#c9b0ff', glow: '#fff6c0', accent: '#7ae8ff', dark: '#06071e', snow: '#dcd8ff', tie: '#3a3a7a' },
  };
  const pal = (ch) => PAL[ch] || PAL[1];

  const rng = (s) => () => ((s = (s * 16807 + 11) % 2147483647) / 2147483647);
  const f1 = (n) => Math.round(n * 10) / 10;
  const R = (x, y, w, h, f, x2) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${f}" ${x2 || ''}/>`;
  const P = (d, f, x2) => `<path d="${d}" fill="${f}" ${x2 || ''}/>`;
  const C = (x, y, r, f, x2) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${f}" ${x2 || ''}/>`;
  const W = (x, y, w, h, p, d) => R(x, y, w, h, p.glow, `class="win" style="animation-delay:${(d || 0).toFixed(1)}s"`);   // lit window
  const GY = 340;   // ground line inside every landmark

  /* small building blocks */
  const house = (x, w, h, p, o) => {
    o = o || {}; const y = GY - h, wall = o.wall || p.wall, roof = o.roof || p.roof, t = o.tall ? 0 : 1;
    let s = R(x, y, w, h, wall) + R(x, y, w, 5, 'rgba(0,0,0,.18)');
    s += P(`M${x - 8} ${y + 2}L${x + w / 2} ${y - w * .42}L${x + w + 8} ${y + 2}Z`, roof);
    s += P(`M${x - 8} ${y + 2}L${x + w / 2} ${y - w * .42}L${x + w / 2} ${y - w * .42 + 6}L${x - 4} ${y + 6}Z`, 'rgba(255,255,255,.18)');
    s += R(x + w * .12, y + h * .22, w * .22, h * .2, p.glow, 'class="win"') + R(x + w * .66, y + h * .22, w * .22, h * .2, p.glow, 'class="win" style="animation-delay:.7s"');
    s += R(x + w * .4, y + h * .58, w * .2, h * .42, p.dark);
    if (o.chimney !== false) s += R(x + w * .72, y - w * .3, 9, 22, p.dark) + `<circle class="smoke" cx="${x + w * .72 + 4}" cy="${y - w * .3 - 8}" r="6"/>`;
    return s + (t ? '' : '');
  };
  const pine = (x, h, c, snow) => {
    let s = '';
    for (let i = 0; i < 3; i++) { const y = GY - h + i * h * .27, w = h * (.26 + i * .1); s += P(`M${x} ${y}L${x + w} ${y + h * .36}L${x - w} ${y + h * .36}Z`, c); if (snow) s += P(`M${x} ${y}L${x + w * .5} ${y + h * .18}L${x - w * .5} ${y + h * .18}Z`, snow); }
    return s + R(x - 3, GY - h * .1, 6, h * .1, '#3a2418');
  };
  const bare = (x, h, c) => `<path d="M${x} ${GY}V${GY - h * .6}M${x} ${GY - h * .35}L${x - h * .22} ${GY - h * .6}M${x} ${GY - h * .5}L${x + h * .24} ${GY - h * .78}M${x} ${GY - h * .6}L${x - h * .1} ${GY - h}M${x} ${GY - h * .6}L${x + h * .14} ${GY - h * .95}" stroke="${c}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
  const lamp = (x, p, h) => { h = h || 90; return R(x - 2, GY - h, 4, h, p.dark) + C(x, GY - h - 4, 9, p.glow, 'class="win" opacity=".95"') + C(x, GY - h - 4, 22, p.glow, 'opacity=".16"'); };
  const bunting = (x1, x2, y, p, n) => { let s = `<path d="M${x1} ${y}Q${(x1 + x2) / 2} ${y + 22} ${x2} ${y}" stroke="${p.dark}" fill="none" stroke-width="2"/>`; for (let i = 1; i < n; i++) { const t = i / n, x = x1 + (x2 - x1) * t, yy = y + 22 * 4 * t * (1 - t) * .5 * 1; s += P(`M${f1(x - 7)} ${f1(yy)}L${f1(x + 7)} ${f1(yy)}L${f1(x)} ${f1(yy + 14)}Z`, [p.accent, p.trim, p.roof, p.wall][i % 4]); } return s; };
  const lights = (x1, x2, y, p, n) => { let s = ''; for (let i = 0; i <= n; i++) { const t = i / n, x = x1 + (x2 - x1) * t, yy = y + Math.sin(t * Math.PI) * 14; s += C(x, yy, 3.2, [p.glow, p.accent, p.trim][i % 3], `class="win" style="animation-delay:${(i % 5) * .25}s"`); } return s; };
  const stars = (n, seed, p, y0, y1) => { const r = rng(seed); let s = ''; for (let i = 0; i < n; i++) s += C(r() * 640, y0 + r() * (y1 - y0), .8 + r() * 1.6, p.snow, `class="win" opacity=".8" style="animation-delay:${(r() * 3).toFixed(1)}s"`); return s; };

  /* -------- the landmarks (each: (palette) -> svg inner markup) -------- */
  const LM = {
    station: (p) => R(60, GY - 120, 360, 120, p.wall) + P(`M40 ${GY - 118}L240 ${GY - 190}L440 ${GY - 118}Z`, p.roof) + R(100, GY - 90, 60, 60, p.glow, 'class="win"') + R(320, GY - 90, 60, 60, p.glow, 'class="win" style="animation-delay:.6s"') + R(210, GY - 80, 60, 80, p.dark) +
      C(240, GY - 150, 24, '#f5efe0', `stroke="${p.dark}" stroke-width="4"`) + `<path d="M240 ${GY - 150}V${GY - 166}M240 ${GY - 150}L251 ${GY - 144}" stroke="${p.dark}" stroke-width="3"/>` +
      R(30, GY - 12, 520, 12, p.trim) + R(30, GY - 4, 520, 4, 'rgba(0,0,0,.25)') + R(440, GY - 128, 6, 98, p.dark) + R(530, GY - 128, 6, 98, p.dark) + R(432, GY - 134, 112, 10, p.accent) + lamp(470, p, 70) + lamp(40, p, 70),
    village: (p) => house(40, 120, 90, p) + house(190, 90, 70, p, { wall: p.accent }) + house(310, 130, 105, p, { wall: p.trim }) + house(470, 100, 80, p) + lamp(172, p, 60) + lamp(455, p, 60) + pine(600, 100, '#1d4a3a', p.snowy ? p.snow : null) + pine(14, 84, '#1d4a3a', p.snowy ? p.snow : null),
    globe: (p) => `<circle cx="300" cy="${GY - 138}" r="130" fill="rgba(180,220,255,.22)" stroke="rgba(255,255,255,.7)" stroke-width="4"/>` + P(`M190 ${GY - 70}Q300 ${GY - 40} 410 ${GY - 70}L400 ${GY - 40}Q300 ${GY - 14} 200 ${GY - 40}Z`, p.snow, 'opacity=".95"') +
      house(250, 40, 32, p, { chimney: false }) + house(310, 36, 28, p, { chimney: false, wall: p.accent }) + pine(360, 46, '#1d4a3a', p.snowy ? p.snow : null) + pine(222, 38, '#1d4a3a', p.snowy ? p.snow : null) + R(160, GY - 24, 280, 24, p.trim) + R(140, GY - 10, 320, 10, p.dark) +
      '<g class="flakes">' + [[250, 150], [300, 130], [340, 170], [280, 190], [370, 140], [230, 190]].map((a, i) => C(a[0], a[1], 3, '#fff', `class="win" style="animation-delay:${i * .3}s"`)).join('') + '</g>' + lamp(110, p, 70) + lamp(490, p, 70),
    lake: (p) => `<ellipse cx="300" cy="${GY - 14}" rx="270" ry="26" fill="#bfe6f7" opacity=".85"/><ellipse cx="300" cy="${GY - 16}" rx="200" ry="14" fill="#e9fbff" opacity=".7"/>` + pine(20, 150, '#173a34', p.snowy ? p.snow : null) + pine(70, 110, '#1d4a3a', p.snowy ? p.snow : null) + pine(580, 140, '#173a34', p.snowy ? p.snow : null) + pine(540, 96, '#1d4a3a', p.snowy ? p.snow : null) +
      `<path d="M230 ${GY - 14}q70 -10 150 0" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/>` + R(296, GY - 80, 4, 66, p.dark) + C(298, GY - 86, 8, p.glow, 'class="win"') + C(298, GY - 86, 26, p.glow, 'opacity=".18"'),
    outlook: (p) => P(`M60 ${GY}L120 ${GY - 120}L210 ${GY - 110}L260 ${GY}Z`, '#a9b8c8') + R(150, GY - 250, 60, 140, p.wall) + R(138, GY - 268, 84, 22, p.dark) + P(`M130 ${GY - 266}L180 ${GY - 316}L230 ${GY - 266}Z`, p.roof) + R(160, GY - 236, 40, 34, p.glow, 'class="win"') + `<path d="M205 ${GY - 256}L270 ${GY - 290}" stroke="${p.trim}" stroke-width="8" stroke-linecap="round"/>` + pine(330, 120, '#173a34', p.snowy ? p.snow : null) + pine(410, 160, '#173a34', p.snowy ? p.snow : null) + pine(500, 100, '#1d4a3a', p.snowy ? p.snow : null) + stars(8, 4, p, 20, 120),
    pavilion: (p) => P(`M120 ${GY - 150}L300 ${GY - 230}L480 ${GY - 150}Z`, p.roof) + [150, 255, 345, 450].map((x) => R(x, GY - 150, 8, 150, p.trim)).join('') + R(110, GY - 12, 380, 12, p.dark) + lights(130, 470, GY - 140, p, 18) + R(120, GY - 28, 360, 16, p.wall) +
      `<ellipse cx="300" cy="${GY - 60}" rx="60" ry="36" fill="${p.glow}" opacity=".16" class="win"/>` + pine(40, 120, '#173a34', p.snowy ? p.snow : null) + pine(580, 110, '#173a34', p.snowy ? p.snow : null),
    street: (p) => [0, 1, 2, 3, 4].map((i) => { const x = 20 + i * 120, h = 130 + (i % 3) * 38, c = [p.wall, p.roof, p.accent, p.trim, p.wall][i]; return R(x, GY - h, 104, h, c) + R(x, GY - h, 104, 8, 'rgba(255,255,255,.3)') + [0, 1, 2].map((r) => R(x + 14, GY - h + 24 + r * 34, 22, 20, p.glow, `class="win" style="animation-delay:${(i + r) * .3}s"`) + R(x + 66, GY - h + 24 + r * 34, 22, 20, p.glow, `class="win" style="animation-delay:${(i * 2 + r) * .2}s"`)).join('') + R(x + 40, GY - 44, 24, 44, p.dark); }).join('') +
      bunting(20, 620, GY - 150, p, 24) + lights(20, 620, GY - 176, p, 30) + lamp(610, p, 80),
    galleria: (p) => P(`M60 ${GY}V${GY - 130}Q320 ${GY - 330} 580 ${GY - 130}V${GY}Z`, 'rgba(140,220,230,.3)', `stroke="${p.trim}" stroke-width="6"`) + [140, 220, 300, 380, 460].map((x) => `<path d="M${x} ${GY}V${GY - 190 + Math.abs(x - 300) * .35}" stroke="${p.trim}" stroke-width="3"/>`).join('') + R(240, GY - 80, 120, 80, p.dark) + R(250, GY - 70, 100, 70, p.glow, 'class="win" opacity=".8"') + R(210, GY - 112, 180, 26, p.accent) +
      `<text x="300" y="${GY - 93}" text-anchor="middle" font-family="Georgia" font-weight="700" font-size="17" fill="${p.glow}">GRAND GALLERIA</text>` + lights(70, 570, GY - 240, p, 26) + R(40, GY - 40, 70, 40, p.wall) + R(530, GY - 40, 70, 40, p.roof),
    fair: (p) => `<circle cx="320" cy="${GY - 160}" r="130" fill="none" stroke="${p.trim}" stroke-width="5"/><circle cx="320" cy="${GY - 160}" r="90" fill="none" stroke="${p.trim}" stroke-width="2"/>` + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i * Math.PI / 4; return `<path d="M320 ${GY - 160}L${f1(320 + Math.cos(a) * 130)} ${f1(GY - 160 + Math.sin(a) * 130)}" stroke="${p.trim}" stroke-width="3"/>` + R(320 + Math.cos(a) * 130 - 11, GY - 160 + Math.sin(a) * 130 - 8, 22, 18, [p.accent, p.glow, p.roof, p.wall][i % 4]); }).join('') + P(`M290 ${GY}L320 ${GY - 160}L350 ${GY}Z`, p.dark) +
      P(`M30 ${GY - 70}L100 ${GY - 130}L170 ${GY - 70}Z`, p.accent) + R(40, GY - 70, 120, 70, p.trim) + P(`M470 ${GY - 70}L540 ${GY - 130}L610 ${GY - 70}Z`, p.roof) + R(480, GY - 70, 120, 70, p.glow, 'opacity=".85"') + lights(30, 610, GY - 190, p, 28),
    theatre: (p) => R(80, GY - 170, 440, 170, p.wall) + P(`M60 ${GY - 168}L300 ${GY - 250}L540 ${GY - 168}Z`, p.roof) + R(150, GY - 110, 300, 14, p.dark) + `<text x="300" y="${GY - 99}" text-anchor="middle" font-family="Georgia" font-weight="700" font-style="italic" font-size="14" fill="${p.glow}">NOW SHOWING</text>` + lights(150, 450, GY - 118, p, 16) + R(240, GY - 80, 120, 80, '#7a1018') + `<path d="M300 ${GY - 80}V${GY}" stroke="#4a0a10" stroke-width="3"/>` + P(`M240 ${GY - 80}Q270 ${GY - 70} 300 ${GY - 80}Q330 ${GY - 70} 360 ${GY - 80}V${GY - 74}Q330 ${GY - 64} 300 ${GY - 74}Q270 ${GY - 64} 240 ${GY - 74}Z`, p.trim),
    grandtheatre: (p) => R(0, GY - 280, 640, 280, '#1a0509') + R(0, GY - 280, 640, 26, '#5a0f18') + lights(10, 630, GY - 262, p, 30) + R(70, GY - 240, 500, 6, '#7a1a24') + P(`M70 ${GY - 234}Q130 ${GY - 160} 100 ${GY}H0V${GY - 234}Z`, '#8a1220') + P(`M570 ${GY - 234}Q510 ${GY - 160} 540 ${GY}H640V${GY - 234}Z`, '#8a1220') + R(120, GY - 12, 400, 12, '#3a2210') + P(`M220 ${GY - 12}L240 ${GY - 220}L400 ${GY - 220}L420 ${GY - 12}Z`, 'rgba(255,232,170,.14)'),
    garden: (p) => [30, 140, 440, 540].map((x, i) => `<ellipse cx="${x + 30}" cy="${GY - 26}" rx="${46 + (i % 2) * 8}" ry="${34 + (i % 2) * 8}" fill="${i % 2 ? '#2a6a44' : '#1f5a3a'}"/>`).join('') + `<ellipse cx="320" cy="${GY - 18}" rx="86" ry="18" fill="#9ac8e0"/>` + R(306, GY - 90, 28, 72, '#cfd6dc') + P(`M290 ${GY - 90}Q320 ${GY - 130} 350 ${GY - 90}Z`, '#b9c4cc') + `<path d="M320 ${GY - 100}q-22 20 -30 52M320 ${GY - 100}q22 20 30 52" stroke="#bfeaff" stroke-width="3" fill="none" class="win"/>` + lamp(220, p, 100) + lamp(420, p, 100) + lights(220, 420, GY - 120, p, 12),
    institute: (p) => R(80, GY - 14, 480, 14, '#cfc6b4') + R(100, GY - 26, 440, 12, '#e0d8c6') + R(130, GY - 150, 380, 124, '#e8e0cc') + P(`M110 ${GY - 150}L320 ${GY - 224}L530 ${GY - 150}Z`, p.roof) + [150, 210, 270, 330, 390, 450].map((x) => R(x, GY - 142, 14, 116, '#f5eedc', 'stroke="#c9bfa8" stroke-width="1"')).join('') + R(280, GY - 100, 80, 74, p.dark) + `<text x="320" y="${GY - 170}" text-anchor="middle" font-family="Georgia" font-size="15" fill="${p.dark}" font-weight="700">LEREN</text>` +
      R(536, GY - 190, 4, 100, p.dark) + R(540, GY - 190, 44, 10, '#ae1c28') + R(540, GY - 180, 44, 10, '#f5f5f5') + R(540, GY - 170, 44, 10, '#21468b'),
    woods: (p) => [10, 70, 150, 230, 330, 420, 500, 580].map((x, i) => (i % 3 ? pine(x, 150 + (i % 4) * 28, '#0d1a17') : bare(x, 170 + (i % 3) * 30, '#101a18'))).join('') + [[190, 220], [380, 250], [520, 200], [90, 260]].map((a, i) => C(a[0], a[1], 4, p.glow, `class="win" style="animation-delay:${i * .6}s"`) + C(a[0], a[1], 16, p.glow, 'opacity=".12"')).join(''),
    manor: (p) => R(110, GY - 190, 380, 190, '#2a2e36') + R(110, GY - 190, 380, 8, 'rgba(255,255,255,.08)') + P(`M90 ${GY - 188}L300 ${GY - 290}L510 ${GY - 188}Z`, '#14171c') + R(150, GY - 330, 22, 70, '#14171c') + R(420, GY - 300, 22, 50, '#14171c') + P(`M230 ${GY - 250}L300 ${GY - 340}L370 ${GY - 250}Z`, '#14171c') + R(266, GY - 120, 68, 120, '#07080a') + R(140, GY - 150, 36, 50, '#07080a') + R(420, GY - 150, 36, 50, '#07080a') + R(285, GY - 230, 30, 44, p.glow, 'class="win" style="animation-delay:.9s"') + R(204, GY - 150, 30, 50, p.glow, 'opacity=".55" class="win"') + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => R(10 + i * 18, GY - 50, 4, 50, '#14171c') + R(500 + i * 18, GY - 50, 4, 50, '#14171c')).join('') + bare(60, 190, '#0b0e10'),
    platform: (p) => R(0, GY - 34, 640, 34, '#3a3d44') + R(0, GY - 38, 640, 6, '#9a8a60') + lamp(180, p, 150) + lamp(470, p, 150) + R(240, GY - 80, 130, 8, p.wall) + R(246, GY - 72, 8, 38, p.dark) + R(356, GY - 72, 8, 38, p.dark) + `<path d="M330 ${GY - 200}h120v60h-120z" fill="${p.dark}" stroke="${p.trim}" stroke-width="3"/><text x="390" y="${GY - 164}" text-anchor="middle" font-family="Georgia" font-size="13" fill="${p.glow}">MIDNIGHT</text>` + R(140, GY - 52, 56, 14, '#2a2218'),
    pantry: (p) => R(150, GY - 130, 340, 130, '#5a4a3a') + P(`M130 ${GY - 128}L320 ${GY - 200}L510 ${GY - 128}Z`, '#2c231a') + R(180, GY - 100, 100, 100, p.dark) + [0, 1, 2].map((r) => R(184, GY - 92 + r * 30, 92, 4, '#7a6446') + [0, 1, 2, 3].map((c) => R(190 + c * 22, GY - 114 + r * 30 + 8, 14, 20, [p.accent, p.trim, p.roof, p.wall][(r + c) % 4])).join('')).join('') + R(310, GY - 100, 150, 70, p.glow, 'opacity=".28" class="win"') + R(340, GY - 56, 60, 56, '#7a6446') + C(250, GY - 12, 10, '#aaa', `stroke="${p.dark}" stroke-width="3"`),
    postoffice: (p) => R(110, GY - 150, 380, 150, '#9a4a3a') + R(110, GY - 150, 380, 8, 'rgba(255,255,255,.15)') + P(`M96 ${GY - 148}L300 ${GY - 214}L504 ${GY - 148}Z`, '#3a2820') + R(190, GY - 130, 220, 32, p.dark) + `<text x="300" y="${GY - 108}" text-anchor="middle" font-family="Georgia" font-weight="700" font-size="17" fill="${p.glow}">POST OFFICE</text>` + R(140, GY - 84, 90, 54, p.glow, 'class="win" opacity=".85"') + R(370, GY - 84, 90, 54, p.glow, 'class="win" opacity=".85" style="animation-delay:.5s"') + R(262, GY - 80, 76, 80, '#2a1a14') +
      R(520, GY - 80, 36, 80, '#c0212a') + C(538, GY - 80, 18, '#c0212a') + R(528, GY - 66, 20, 6, '#111') + lamp(80, p, 90),
    hall: (p) => R(80, GY - 160, 440, 160, '#b89a74') + P(`M60 ${GY - 158}Q300 ${GY - 290} 540 ${GY - 158}Z`, '#6a4a3a') + P(`M240 ${GY}V${GY - 90}Q300 ${GY - 140} 360 ${GY - 90}V${GY}Z`, p.glow, 'class="win" opacity=".85"') + [[110, 40], [160, 70], [440, 40], [410, 70]].map((a, i) => R(a[0], GY - 130 + a[1] * .1 + (i % 2) * 20, 28, 36, '#f4ead6', `stroke="${p.dark}" stroke-width="3"`)).join('') + lights(100, 500, GY - 168, p, 20) + R(70, GY - 10, 460, 10, '#8a7050'),
    library: (p) => R(110, GY - 190, 380, 190, '#6a4a34') + [0, 1, 2, 3, 4].map((i) => P(`M${140 + i * 70} ${GY - 40}V${GY - 130}Q${160 + i * 70} ${GY - 160} ${180 + i * 70} ${GY - 130}V${GY - 40}Z`, p.glow, `class="win" opacity=".8" style="animation-delay:${i * .3}s"`)).join('') + P(`M96 ${GY - 188}L300 ${GY - 250}L504 ${GY - 188}Z`, '#3a2418') + R(262, GY - 60, 76, 60, '#2a1a10') + [60, 110, 160, 440, 490, 540].map((x, i) => `<line x1="${x}" y1="${GY - 220 + (i % 3) * 14}" x2="${x}" y2="${GY - 170 + (i % 3) * 14}" stroke="${p.dark}" stroke-width="2"/>` + `<path d="M${x - 9} ${GY - 170 + (i % 3) * 14}h18l-3 22h-12z" fill="${p.glow}" class="win" style="animation-delay:${i * .25}s"/>`).join(''),
    reaches: (p) => [[90, 200, 90], [270, 130, 130], [440, 220, 80], [540, 100, 60]].map((a, i) => P(`M${a[0] - a[2] * .6} ${GY - a[1]}L${a[0]} ${GY - a[1] - 24}L${a[0] + a[2] * .6} ${GY - a[1]}L${a[0] + a[2] * .3} ${GY - a[1] + 42}L${a[0] - a[2] * .3} ${GY - a[1] + 34}Z`, '#3a3890') + C(a[0], GY - a[1] - 30, 5, p.glow, `class="win" style="animation-delay:${i * .5}s"`) + `<path d="M${a[0]} ${GY - a[1] + 40}v30" stroke="${p.accent}" stroke-width="2" opacity=".6"/>`).join('') + lamp(60, p, 70) + lamp(580, p, 70) + stars(24, 9, p, 10, 200),
    crossing: (p) => `<path d="M0 ${GY - 24}Q320 ${GY - 150} 640 ${GY - 24}" fill="none" stroke="${p.accent}" stroke-width="10" stroke-linecap="round" class="win"/><path d="M0 ${GY - 24}Q320 ${GY - 150} 640 ${GY - 24}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2 14" stroke-linecap="round"/>` + stars(30, 21, p, 20, 240) + `<path d="M300 40l10 22 24 3-18 16 5 24-21-12-21 12 5-24-18-16 24-3z" fill="${p.glow}" class="win"/>` + lamp(20, p, 60) + lamp(620, p, 60),
    terminus: (p) => R(60, GY - 140, 480, 140, '#2a2a4a') + P(`M40 ${GY - 138}Q300 ${GY - 300} 560 ${GY - 138}Z`, 'rgba(120,120,200,.28)', `stroke="${p.trim}" stroke-width="4"`) + [100, 180, 260, 340, 420, 500].map((x) => `<path d="M${x} ${GY - 140}V${GY - 190 + Math.abs(x - 300) * .2}" stroke="${p.trim}" stroke-width="3"/>`).join('') + R(240, GY - 90, 120, 90, '#10102a') + R(150, GY - 100, 60, 56, p.glow, 'opacity=".3" class="win"') + R(390, GY - 100, 60, 56, p.glow, 'opacity=".3" class="win" style="animation-delay:.8s"') + C(300, GY - 190, 26, '#e8e0cc', `stroke="${p.dark}" stroke-width="4"`) + R(0, GY - 14, 640, 14, '#16163a'),
    observatory: (p) => R(190, GY - 150, 260, 150, '#2a2e5a') + P(`M170 ${GY - 150}Q320 ${GY - 330} 470 ${GY - 150}Z`, '#4a4a8a') + P(`M300 ${GY - 290}L340 ${GY - 290}L350 ${GY - 180}L290 ${GY - 180}Z`, '#0a0a24') + `<path d="M330 ${GY - 250}L430 ${GY - 330}" stroke="${p.trim}" stroke-width="12" stroke-linecap="round"/>` + R(290, GY - 90, 60, 90, '#0a0a24') + R(214, GY - 110, 40, 50, p.glow, 'class="win" opacity=".8"') + R(386, GY - 110, 40, 50, p.glow, 'class="win" opacity=".8" style="animation-delay:.7s"') + stars(26, 33, p, 10, 150),
    beacon: (p) => P(`M262 ${GY}L284 ${GY - 250}L336 ${GY - 250}L358 ${GY}Z`, '#e8e0f5') + [0, 1, 2].map((i) => P(`M${268 + i * 3} ${GY - 40 - i * 78}H${352 - i * 3}L${349 - i * 3} ${GY - 78 - i * 78}H${271 + i * 3}Z`, p.accent)).join('') + R(274, GY - 280, 72, 36, p.glow, 'class="beam-core"') + P(`M266 ${GY - 280}L310 ${GY - 330}L354 ${GY - 280}Z`, '#6a4ab0') +
      `<g class="beam"><path d="M310 ${GY - 262}L-80 ${GY - 330}V${GY - 190}Z" fill="${p.glow}" opacity=".22"/><path d="M310 ${GY - 262}L720 ${GY - 330}V${GY - 190}Z" fill="${p.glow}" opacity=".22"/></g>` + C(310, GY - 262, 90, p.glow, 'class="halo" opacity=".24"') + R(200, GY - 16, 220, 16, '#2a2a5a') + stars(20, 44, p, 10, 120) + lamp(150, p, 70) + lamp(470, p, 70),
  };

  /* generic scenery that suits every region, so consecutive stops at one location can look different */
  const round = (x, h, c, trunk) => R(x - 3, GY - h * .4, 6, h * .4, trunk || '#3a2418') + `<ellipse cx="${x}" cy="${GY - h * .62}" rx="${f1(h * .34)}" ry="${f1(h * .4)}" fill="${c}"/>`;
  const treeKit = (x, h, p, ch) => (ch === 2 || ch === 4) ? round(x, h, ch === 2 ? [p.accent, p.roof, p.wall][(x / 40 | 0) % 3] : [p.accent, '#5a7a48', '#7a8a4a'][(x / 40 | 0) % 3]) : (ch === 3 && (x / 40 | 0) % 2 ? bare(x, h, '#101a18') : pine(x, h, ch === 5 ? '#241c70' : ch === 3 ? '#0d1a17' : '#1d4a3a', p.snowy ? p.snow : null));
  LM.woodland = (p, ch) => [20, 70, 120, 175, 235, 395, 450, 505, 560, 610].map((x, i) => treeKit(x, 120 + (i * 37 % 70), p, ch)).join('') + house(270, 100, 74, p) + lamp(250, p, 60) + (ch === 5 ? stars(14, 12, p, 10, 150) : '');
  LM.bridge = (p, ch) => R(-700, GY - 20, 2040, 20, ch === 1 ? '#bfe6f7' : ch === 5 ? '#1a1a6a' : '#3a6a8a') + `<path d="M100 ${GY - 20}V${GY - 92}H540V${GY - 20}H470Q320 ${GY - 150} 170 ${GY - 20}Z" fill="${ch === 3 ? '#3a3f48' : '#a89a84'}"/>` + R(92, GY - 104, 456, 14, ch === 3 ? '#2a2e36' : '#8a7c68') + [120, 200, 280, 360, 440, 520].map((x) => R(x, GY - 126, 6, 22, ch === 3 ? '#2a2e36' : '#8a7c68')).join('') + R(112, GY - 130, 416, 6, p.trim) + lamp(110, p, 120) + lamp(530, p, 120) + treeKit(30, 130, p, ch) + treeKit(610, 120, p, ch);
  LM.watertower = (p, ch) => R(255, GY - 170, 8, 170, p.dark) + R(345, GY - 170, 8, 170, p.dark) + `<path d="M262 ${GY - 60}L346 ${GY - 140}M346 ${GY - 60}L262 ${GY - 140}" stroke="${p.dark}" stroke-width="4"/>` + R(240, GY - 250, 128, 86, p.wall) + P(`M232 ${GY - 250}L304 ${GY - 290}L376 ${GY - 250}Z`, p.roof) + R(250, GY - 236, 108, 5, 'rgba(255,255,255,.2)') + R(250, GY - 206, 108, 5, 'rgba(0,0,0,.18)') + `<path d="M368 ${GY - 190}q40 0 40 40v30" stroke="${p.dark}" stroke-width="7" fill="none"/>` +
    R(500, GY - 150, 6, 150, p.dark) + R(488, GY - 168, 30, 40, '#1a1a1a') + C(503, GY - 156, 7, ch === 3 ? '#9be8c8' : '#4ade80', 'class="win"') + C(503, GY - 140, 7, '#555') + R(60, GY - 64, 100, 64, p.wall) + P(`M50 ${GY - 62}L110 ${GY - 106}L170 ${GY - 62}Z`, p.roof) + R(90, GY - 40, 28, 40, p.dark) + treeKit(600, 110, p, ch) + treeKit(20, 90, p, ch);
  LM.hills = (p, ch) => P(`M-700 ${GY}V${GY - 80}Q-300 ${GY - 130} -60 ${GY - 95}Q160 ${GY - 190} 330 ${GY - 110}T640 ${GY - 100}Q1000 ${GY - 60} 1340 ${GY - 90}V${GY}Z`, ch === 1 ? '#dbe8f4' : ch === 5 ? '#16125a' : ch === 3 ? '#16201c' : '#7a8f5a') + P(`M-700 ${GY}V${GY - 40}Q-300 ${GY - 90} -60 ${GY - 50}Q200 ${GY - 120} 400 ${GY - 60}T640 ${GY - 70}Q1000 ${GY - 30} 1340 ${GY - 50}V${GY}Z`, ch === 1 ? '#cddcec' : ch === 5 ? '#0e0c44' : ch === 3 ? '#0f1814' : '#62784a') + house(420, 90, 66, p) + lamp(400, p, 56) + [60, 120, 520, 580].map((x, i) => treeKit(x, 70 + i * 12, p, ch)).join('') + `<path d="M-700 ${GY - 22}H1340" stroke="${p.dark}" stroke-width="3" stroke-dasharray="3 12" opacity=".7"/>`;
  LM.hearthside = LM.village;

  const landmark = (kind, ch) => {
    const p = pal(ch), fn = LM[kind] || LM.village;
    p.ch = ch;
    return `<svg viewBox="0 0 640 346" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${fn(p, ch)}</svg>`;
  };

  /* -------- horizons (tileable) -------- */
  const uri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  function skyline(ch, layer, variant) {
    const p = pal(ch), r = rng(ch * 97 + (layer === 'far' ? 3 : 11) + (variant || 0) * 131), far = layer === 'far', col = far ? p.far : p.mid;
    const Wd = far ? 1200 : 900, Ht = far ? 260 : 200;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${Ht}" viewBox="0 0 ${Wd} ${Ht}">`;
    if (ch === 1 || ch === 3) {   // hills + pines
      s += `<path d="M0 ${Ht}V${Ht * .5}` + Array.from({ length: 9 }, (_, i) => `Q${(i + .5) * Wd / 9} ${Ht * (.12 + r() * .35)} ${(i + 1) * Wd / 9} ${Ht * (.4 + r() * .2)}`).join('') + `V${Ht}Z" fill="${col}"/>`;
      for (let i = 0; i < (far ? 24 : 16); i++) { const x = r() * Wd, h = (far ? 50 : 70) + r() * 50, y = Ht - h; s += `<path d="M${f1(x)} ${f1(y)}l${f1(h * .24)} ${f1(h)}h${f1(-h * .48)}z" fill="${col}" opacity=".95"/>`; }
    } else if (ch === 2) {          // a town skyline of lit blocks
      for (let x = 0; x < Wd; x += 40 + r() * 34) { const w = 34 + r() * 36, h = (far ? 70 : 100) + r() * 120; s += `<rect x="${f1(x)}" y="${f1(Ht - h)}" width="${f1(w)}" height="${f1(h)}" fill="${col}"/>`; for (let k = 0; k < h / 26; k++) if (r() > .45) s += `<rect x="${f1(x + 6 + r() * (w - 16))}" y="${f1(Ht - h + 8 + k * 24)}" width="6" height="8" fill="${p.glow}" opacity="${(.4 + r() * .5).toFixed(2)}"/>`; }
    } else if (ch === 4) {          // soft rolling hills + willows
      s += `<path d="M0 ${Ht}V${Ht * .55}` + Array.from({ length: 6 }, (_, i) => `Q${(i + .5) * Wd / 6} ${Ht * (.2 + r() * .3)} ${(i + 1) * Wd / 6} ${Ht * (.5 + r() * .15)}`).join('') + `V${Ht}Z" fill="${col}"/>`;
      for (let i = 0; i < 7; i++) { const x = r() * Wd, h = 60 + r() * 50; s += `<ellipse cx="${f1(x)}" cy="${f1(Ht - h * .7)}" rx="${f1(h * .45)}" ry="${f1(h * .5)}" fill="${col}"/><rect x="${f1(x - 3)}" y="${f1(Ht - h * .4)}" width="6" height="${f1(h * .4)}" fill="${col}"/>`; }
    } else {                        // floating rocks + spires
      for (let i = 0; i < (far ? 12 : 8); i++) { const x = r() * Wd, y = 20 + r() * (Ht - 120), w = 30 + r() * 70; s += `<path d="M${f1(x)} ${f1(y)}l${f1(w)} 0l${f1(-w * .3)} ${f1(w * .5)}l${f1(-w * .4)} ${f1(w * .2)}z" fill="${col}"/>`; }
      s += `<path d="M0 ${Ht}V${Ht * .7}` + Array.from({ length: 8 }, (_, i) => `L${(i + .5) * Wd / 8} ${Ht * (.35 + r() * .3)}L${(i + 1) * Wd / 8} ${Ht * .7}`).join('') + `V${Ht}Z" fill="${col}"/>`;
    }
    return uri(s + '</svg>');
  }

  const sky = (ch, tweak) => {
    const a = pal(ch).sky;
    return `linear-gradient(180deg, ${a[0]} 0%, ${a[1]} 38%, ${a[2]} 72%, ${a[3]} 100%)`;
  };

  /* -------- characters / props -------- */
  const train = () => {
    const carr = (x, i) => `<g transform="translate(${x} 0)"><rect y="44" width="140" height="66" rx="7" fill="url(#trG)"/><path d="M-4 46Q70 10 144 46Z" fill="#1c5a40"/><rect y="56" width="140" height="4" fill="#c99a2e"/><rect y="98" width="140" height="4" fill="#c99a2e"/>${[10, 44, 78, 112].map((a, k) => `<rect x="${a}" y="64" width="20" height="26" rx="4" fill="#ffe8a0" class="win" style="animation-delay:${(i + k) * .35}s"/>`).join('')}${i === 1 ? `<g clip-path="url(#doorclip)"><rect x="40" y="62" width="60" height="44" fill="#3a1e06"/><rect x="40" y="62" width="60" height="44" fill="#ffb84d" opacity=".28" class="win"/><g class="gear"><path d="M42 84H98M42 96H98" stroke="#7a5a2a" stroke-width="2"/><rect x="46" y="76" width="16" height="6" rx="2" fill="#cfd6dc"/><circle cx="64" cy="79" r="3.4" fill="#ffe8a0"/><rect x="70" y="68" width="14" height="10" rx="2" fill="#4a4a52"/><circle cx="77" cy="73" r="3" fill="#9fd4ff"/><rect x="90" y="66" width="3" height="18" fill="#e6e6ea"/><circle cx="91.5" cy="86" r="3" fill="#e0434b"/><rect x="48" y="88" width="14" height="8" rx="1.5" fill="#2f8d62"/><rect x="68" y="88" width="10" height="8" rx="1.5" fill="#c99a2e"/><rect x="82" y="90" width="12" height="6" rx="1.5" fill="#7a3fd0"/></g><rect class="dL" x="40" y="62" width="30" height="44" fill="#1f6a4a" stroke="#c99a2e" stroke-width="2"/><rect class="dR" x="70" y="62" width="30" height="44" fill="#1f6a4a" stroke="#c99a2e" stroke-width="2"/></g>` : ''}<rect y="108" width="140" height="8" fill="#2a1c10"/>${[28, 112].map((a) => `<g class="wh"><circle cx="${a}" cy="122" r="12" fill="#2f2f33" stroke="#9aa0aa" stroke-width="3"/><path d="M${a} 112v20M${a - 10} 122h20" stroke="#9aa0aa" stroke-width="2"/></g>`).join('')}</g>`;
    return `<svg viewBox="0 0 640 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><clipPath id="doorclip" clipPathUnits="userSpaceOnUse"><rect x="40" y="62" width="60" height="44"/></clipPath><linearGradient id="trR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0434b"/><stop offset="1" stop-color="#7a1820"/></linearGradient><linearGradient id="trG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f8d62"/><stop offset="1" stop-color="#0f4a32"/></linearGradient></defs>
    ${carr(6, 0)}${carr(158, 1)}
    <rect x="146" y="100" width="14" height="6" fill="#2a1c10"/><rect x="298" y="100" width="14" height="6" fill="#2a1c10"/>
    <g>
      <rect x="312" y="106" width="300" height="10" rx="3" fill="#2a1c10"/>
      <rect x="318" y="36" width="76" height="72" rx="5" fill="url(#trR)"/><rect x="310" y="28" width="92" height="12" rx="4" fill="#2a1c10"/>
      <rect x="332" y="48" width="44" height="30" rx="4" fill="#ffe8a0" class="win"/><text x="356" y="97" text-anchor="middle" font-size="12" font-family="Georgia" font-weight="700" fill="#f6dc7a">1225</text>
      <rect x="394" y="60" width="170" height="50" rx="24" fill="url(#trR)"/><rect x="430" y="60" width="5" height="50" fill="#c99a2e"/><rect x="486" y="60" width="5" height="50" fill="#c99a2e"/>
      <rect x="440" y="44" width="26" height="20" rx="10" fill="#c99a2e"/>
      <path d="M520 62V40h-8l-6-12h44l-6 12h-8v22z" fill="#2a1c10"/><path d="M505 28h44l-4-8h-36z" fill="#c99a2e"/>
      <rect x="560" y="66" width="30" height="40" rx="8" fill="#2a1c10"/><circle cx="594" cy="82" r="9" fill="#ffe8a0" class="win"/><circle cx="594" cy="82" r="20" fill="#ffe8a0" opacity=".14"/>
      <path d="M590 108L634 128V134H586Z" fill="#c99a2e"/><path d="M592 116L624 130M592 124L616 133" stroke="#8a6420" stroke-width="2"/>
      <path d="M356 125H478" stroke="#bbb" stroke-width="5" stroke-linecap="round"/>
      ${[356, 418, 478].map((a) => `<g class="wh"><circle cx="${a}" cy="119" r="19" fill="#2f2f33" stroke="#c7ccd6" stroke-width="3.5"/><path d="M${a} 102v34M${a - 17} 119h34M${a - 12} 107l24 24M${a + 12} 107l-24 24" stroke="#c7ccd6" stroke-width="2"/></g>`).join('')}
      <g class="wh"><circle cx="548" cy="124" r="11" fill="#2f2f33" stroke="#c7ccd6" stroke-width="3"/><path d="M548 114v20M538 124h20" stroke="#c7ccd6" stroke-width="2"/></g>
    </g>
    <circle class="steam" cx="527" cy="14" r="7"/><circle class="steam s2" cx="527" cy="14" r="7"/><circle class="steam s3" cx="527" cy="14" r="7"/></svg>`;
  };

  const conductor = () => `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="40" cy="40" r="38" fill="#173a2c"/><circle cx="40" cy="44" r="19" fill="#f0c9a0"/><path d="M18 36Q40 4 62 36Q40 28 18 36Z" fill="#1d2a45"/><rect x="17" y="34" width="46" height="6" rx="3" fill="#c99a2e"/><circle cx="40" cy="22" r="5" fill="#c99a2e"/>
    <circle cx="33" cy="46" r="2.4" fill="#2a1a10"/><circle cx="47" cy="46" r="2.4" fill="#2a1a10"/><path d="M33 54Q40 59 47 54" stroke="#2a1a10" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M16 78Q40 56 64 78Z" fill="#1d2a45"/><circle cx="40" cy="70" r="3" fill="#c99a2e"/></svg>`;

  const parcel = (ch) => { const p = pal(ch); return `<svg viewBox="0 0 90 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="10" y="34" width="70" height="48" rx="4" fill="${p.accent}"/><rect x="40" y="34" width="10" height="48" fill="${p.trim}"/><rect x="10" y="52" width="70" height="9" fill="${p.trim}"/><path d="M45 34C30 14 14 22 28 34Z M45 34C60 14 76 22 62 34Z" fill="${p.trim}"/><rect x="10" y="30" width="70" height="8" rx="3" fill="rgba(255,255,255,.25)"/></svg>`; };

  const beaconFar = () => `<svg viewBox="0 0 40 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12 90L16 22H24L28 90Z" fill="#cfc8e8"/><rect x="14" y="10" width="12" height="14" fill="#fff6c0"/><path d="M11 10L20 2L29 10Z" fill="#6a4ab0"/></svg>`;

  root.RailwayArt = { PAL: PAL, pal: pal, landmark: landmark, skyline: skyline, sky: sky, train: train, conductor: conductor, parcel: parcel, beaconFar: beaconFar };
})(typeof self !== 'undefined' ? self : this);
