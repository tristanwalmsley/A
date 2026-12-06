// Dutch streak: Tristan checks in once a day; Ann can see it and nag him (push + email). Imported by src/index.js.
// Identity is decided by index.js from Cloudflare Access, so Tristan-only / Ann-only checks here are server-side.
//
// KV keys (separate keys so Tristan's check-ins, Ann's nags and the cron never overwrite each other):
//   dutch:days          { 'YYYY-MM-DD': ISO timestamp }   written only by Tristan's check-in
//   dutch:nags:<day>    [{ at, note }]                    written only by Ann's nags
//   dutch:rem:<day>     [hour, ...]                       written only by the scheduled reminders
//
// Optional secrets (the page works without them, it just can't notify):
//   NTFY_TOPIC_TRISTAN  phone pushes via the free ntfy app (treat the topic name like a password)
//   NTFY_TOPIC_ANN      optional: pings Ann's phone when Tristan checks in
//   RESEND_API_KEY      email via resend.com (RESEND_FROM optional)
//   DUTCH_LIVE          set to 'yes' on launch day. Until then Ann just sees "something's being wrapped" and is never notified.
//
// Preview: Tristan can open dutch.html?as=ann to see and use Ann's side. Decided here, on the server, and only for Tristan.

export const CFG = {
  TZ: 'Europe/London',            // the day rolls over at midnight UK time
  REMIND_HOURS: [18, 20, 22],     // automatic reminders if not done yet (UK hours). [] turns them off
  NAG_COOLDOWN_S: 300,            // Ann can nag at most once every 5 minutes...
  NAG_MAX_PER_DAY: 10,            // ...and 10 times a day
  TRIP: '2027-08-01',             // EDIT ME: the Netherlands trip (countdown on the page)
  SITE: 'https://besties.tristanwalmsley49.workers.dev',
};

// ---- dates (all in UK time) ----
const parts = (d) => {
  const o = {};
  for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: CFG.TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)) o[p.type] = p.value;
  return { day: `${o.year}-${o.month}-${o.day}`, hour: +o.hour, hm: `${o.hour}:${o.minute}` };
};
export const ukHM = (iso) => parts(new Date(iso)).hm;
export const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);

// ---- streak maths (pure) ----
// current: consecutive days ending today, or ending yesterday if today isn't done yet (the streak is alive until midnight)
export function stats(daysMap, today) {
  const set = new Set(Object.keys(daysMap)), sorted = [...set].sort();
  let best = 0, run = 0, prev = null;
  for (const d of sorted) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; if (run > best) best = run; prev = d; }
  const doneToday = set.has(today);
  let cur = 0, c = doneToday ? today : addDays(today, -1);
  while (set.has(c)) { cur++; c = addDays(c, -1); }
  return { current: cur, best, total: set.size, doneToday, atRisk: !doneToday && cur > 0, first: sorted[0] || null };
}

// ---- the nagging (Dutch first, English underneath, so it's secretly vocabulary practice) ----
export const NAGS = [
  ['Hé Tristan! Heb je je Nederlandse les al gedaan?', 'Hey Tristan! Have you done your Dutch lesson yet?'],
  ['Tristan. Duolingo. Nu.', 'Tristan. Duolingo. Now.'],
  ['De uil wacht op je.', 'The owl is waiting for you.'],
  ['Ann is teleurgesteld.', 'Ann is disappointed.'],
  ['Eén lesje. Vijf minuten. Kom op!', 'One little lesson. Five minutes. Come on!'],
  ['Geen excuses meer!', 'No more excuses!'],
  ['Augustus komt eraan!', 'August is coming!'],
  ['Doe het nu, anders blijf ik doorgaan.', 'Do it now, or I will keep going.'],
  ['Je streak gaat dood!', 'Your streak is dying!'],
  ['Ik blijf dit de hele avond doen.', 'I am going to keep doing this all evening.'],
];
const pick = (i) => NAGS[Math.min(i, NAGS.length - 1)];

// ---- notifications: never throw, always report what actually went out ----
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const timed = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(8000) });

async function sendPush(env, who, { title, message, priority = 3, tags = [] }) {
  const topic = env['NTFY_TOPIC_' + who.toUpperCase()];
  if (!topic) return false;
  try {   // JSON publish (not headers) so emoji and Dutch accents are safe
    const r = await timed('https://ntfy.sh/', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, title, message, priority, tags, click: CFG.SITE + '/dutch.html' }) });
    return r.ok;
  } catch (e) { return false; }
}
async function sendEmail(env, who, { subject, message, button = 'Open my Dutch streak' }) {
  const to = env[who.toUpperCase() + '_EMAIL'];
  if (!env.RESEND_API_KEY || !to) return false;
  const html = `<div style="font-family:Georgia,serif;max-width:480px;margin:auto;padding:24px;background:#fffdf5;color:#3a2010">`
    + `<p style="font-size:20px;line-height:1.5;margin:0 0 20px">${esc(message).replace(/\n/g, '<br>')}</p>`
    + `<a href="${CFG.SITE}/dutch.html" style="display:inline-block;background:#c8943a;color:#3a2010;padding:14px 26px;text-decoration:none;font-weight:bold">${esc(button)}</a>`
    + `<p style="font-size:12px;color:#7a5230;margin-top:28px">Besties™ Technologies · Dutch Accountability Division</p></div>`;
  try {
    const r = await timed('https://api.resend.com/emails', { method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.RESEND_FROM || 'Besties Technologies <onboarding@resend.dev>', to: [to], subject, html, text: message + '\n\n' + CFG.SITE + '/dutch.html' }) });
    return r.ok;
  } catch (e) { return false; }
}
const channelsFor = (env, who) => ({ push: !!env['NTFY_TOPIC_' + who.toUpperCase()], email: !!(env.RESEND_API_KEY && env[who.toUpperCase() + '_EMAIL']) });

// ---- storage ----
const getJson = async (env, k, d) => { const r = await env.BESTIES_KV.get(k); try { return r ? JSON.parse(r) : d; } catch (e) { return d; } };
const loadDays = (env) => getJson(env, 'dutch:days', {});
const loadNags = (env, day) => getJson(env, 'dutch:nags:' + day, []);
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function state(env, who, preview) {
  const now = parts(new Date()), days = await loadDays(env), nags = await loadNags(env, now.day), st = stats(days, now.day);
  const last = nags.length ? Date.parse(nags[nags.length - 1].at) : 0, real = nags.filter((n) => !n.test).length;
  const wait = Math.max(0, Math.ceil((last + CFG.NAG_COOLDOWN_S * 1000 - Date.now()) / 1000));
  return {
    me: who, preview: !!preview, today: now.day, now: now.hm, ...st,
    doneAt: days[now.day] ? ukHM(days[now.day]) : null,
    days: Object.keys(days).sort().slice(-400),
    nags: nags.map((n) => ({ hm: ukHM(n.at), note: n.note || '', test: !!n.test })),
    nagWait: wait, nagsLeft: Math.max(0, CFG.NAG_MAX_PER_DAY - real),
    trip: { date: CFG.TRIP, daysLeft: Math.max(0, daysBetween(now.day, CFG.TRIP)) },
    channels: who === 'tristan' ? channelsFor(env, 'tristan') : undefined,   // never shown to Ann
  };
}

export async function handleDutch(request, env, user, url) {
  const p = url.pathname, post = request.method === 'POST';
  // ?as=ann works ONLY when the verified user is Tristan. Ann can never use it to act as Tristan.
  const preview = user === 'tristan' && url.searchParams.get('as') === 'ann', who = preview ? 'ann' : user;
  const live = env.DUTCH_LIVE === 'yes';
  if (who === 'ann' && !live && !preview) return request.method === 'GET' ? json({ me: 'ann', notLive: true }) : json({ error: 'not live yet' }, 403);
  if (p === '/api/dutch' && request.method === 'GET') return json(await state(env, who, preview));

  if (p === '/api/dutch/checkin' && post) {   // Tristan only. Today only: no back-filling, that's the point.
    if (who !== 'tristan') return json({ error: 'only Tristan can tick this off' }, 403);
    let body = null; try { body = JSON.parse(await request.text()); } catch (e) {}
    if (!body || typeof body.done !== 'boolean') return json({ error: 'bad request' }, 400);
    const today = parts(new Date()).day, days = await loadDays(env), was = !!days[today];
    if (body.done && !was) days[today] = new Date().toISOString();
    else if (!body.done && was) delete days[today];
    else return json(await state(env, who, preview));
    await env.BESTIES_KV.put('dutch:days', JSON.stringify(days));
    if (body.done && live) {   // tell Ann (push only, so her inbox isn't spammed daily). Never before launch.
      const s = stats(days, today);
      await sendPush(env, 'ann', { title: '🇳🇱 Tristan did his Dutch!', message: `Lesson done ✅  Streak: ${s.current} day${s.current === 1 ? '' : 's'} 🔥`, tags: ['white_check_mark'] });
    }
    return json(await state(env, who, preview));
  }

  if (p === '/api/dutch/nag' && post) {   // Ann only. Only while he hasn't done today's lesson.
    if (who !== 'ann') return json({ error: 'only Ann can nag' }, 403);
    let body = null; try { body = JSON.parse(await request.text()); } catch (e) {}
    const note = String((body && body.note) || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120);
    const now = parts(new Date()), days = await loadDays(env);
    if (days[now.day]) return json({ error: 'He already did it today!' }, 409);
    const nags = await loadNags(env, now.day);
    if (nags.filter((n) => !n.test).length >= CFG.NAG_MAX_PER_DAY) return json({ error: 'That is plenty of nagging for one day.' }, 429);
    const last = nags.length ? Date.parse(nags[nags.length - 1].at) : 0;
    if (Date.now() - last < CFG.NAG_COOLDOWN_S * 1000) return json({ error: 'Let him breathe for a minute, then nag again.' }, 429);
    nags.push({ at: new Date().toISOString(), note, ...(preview ? { test: true } : {}) });
    await env.BESTIES_KV.put('dutch:nags:' + now.day, JSON.stringify(nags), { expirationTtl: 259200 });
    const [nl, en] = pick(nags.length - 1), msg = `${nl}\n(${en})` + (note ? `\n\nAnn says: "${note}"` : '');
    const sent = { push: await sendPush(env, 'tristan', { title: preview ? '🇳🇱 Ann is nagging you (preview)' : '🇳🇱 Ann is nagging you', message: msg, priority: nags.length >= 3 ? 5 : 4, tags: ['rotating_light', 'owl'] }),
                   email: await sendEmail(env, 'tristan', { subject: `🇳🇱 ${nl}`, message: msg }) };
    return json({ ...(await state(env, who, preview)), sent });
  }

  if (p === '/api/dutch/cleartests' && post) {   // Tristan only: remove the test nags made while previewing
    if (user !== 'tristan') return json({ error: 'forbidden' }, 403);
    const day = parts(new Date()).day, nags = (await loadNags(env, day)).filter((n) => !n.test);
    await env.BESTIES_KV.put('dutch:nags:' + day, JSON.stringify(nags), { expirationTtl: 259200 });
    return json(await state(env, who, preview));
  }

  if (p === '/api/dutch/test' && post) {   // Tristan only: check the phone/email are wired up
    if (user !== 'tristan') return json({ error: 'forbidden' }, 403);
    const msg = 'Test nag: if you can read this, the Dutch accountability system works.\n(Ann will be thrilled.)';
    return json({ sent: { push: await sendPush(env, 'tristan', { title: '🇳🇱 Test nag', message: msg, tags: ['test_tube'] }),
                          email: await sendEmail(env, 'tristan', { subject: '🇳🇱 Test nag from Besties Technologies', message: msg }) } });
  }
  return json({ error: 'not found' }, 404);
}

// ---- scheduled (hourly): automatic reminders at CFG.REMIND_HOURS if today's lesson isn't done ----
export async function runReminders(env, at = new Date()) {
  const now = parts(at);
  if (!CFG.REMIND_HOURS.includes(now.hour)) return 'not a reminder hour';
  const days = await loadDays(env);
  if (days[now.day]) return 'already done';
  const sentHours = await getJson(env, 'dutch:rem:' + now.day, []);
  if (sentHours.includes(now.hour)) return 'already reminded this hour';
  const s = stats(days, now.day), n = CFG.REMIND_HOURS.indexOf(now.hour), last = n === CFG.REMIND_HOURS.length - 1;
  const left = 24 - now.hour;
  const message = last && s.current > 0 ? `Je streak van ${s.current} dagen gaat over ${left} uur dood!\n(Your ${s.current}-day streak dies in ${left} hours!)`
    : last ? 'Laatste kans vandaag!\n(Last chance today!)'
    : n === 0 ? 'Hallo Tristan! Tijd voor je Nederlandse les.\n(Hello Tristan! Time for your Dutch lesson.)' : 'Je Nederlandse les wacht nog steeds...\n(Your Dutch lesson is still waiting...)';
  await env.BESTIES_KV.put('dutch:rem:' + now.day, JSON.stringify([...sentHours, now.hour]), { expirationTtl: 259200 });
  const push = await sendPush(env, 'tristan', { title: '🇳🇱 Dutch time', message, priority: last ? 5 : 3, tags: ['flag-nl'] });
  const email = last ? await sendEmail(env, 'tristan', { subject: '🇳🇱 Don’t lose your Dutch streak', message }) : false;
  return { push, email };
}
