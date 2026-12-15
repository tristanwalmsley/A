/* ==========================================================================
   railway_content.js - THE KEEPSAKE RAILWAY: all journey content as data.
   --------------------------------------------------------------------------
   Sources of truth (docs supplied with the project):
     journey_schedule_v0_1.docx  -> running order, locations, unlock schedule
     script_doc_v0_1.docx        -> every line of dialogue and on-screen text
     design_brief_v0_2.docx      -> rules (see PROJECT_STATE.md for decisions)
   Nothing in here draws anything. The engine (railway.js) reads this file, so
   the running order, dialogue, gifts and unlock rules can all change without
   touching any interaction code.

   TO EDIT:
     - a gift's find-it clue / video / write-up -> GIFT_CONTENT (bottom of GIFTS)
     - dialogue                                  -> the beat's `lines`
     - running order                             -> the order of add(...) calls in the SEQUENCE section
     - which pages unlock and when               -> PAGES[*].requires + the beat's `unlock`
   Works in the browser (window.RailwayContent) and in Node (tests/).
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RailwayContent = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------ vocabulary ------------------------------ */
  const NAMES = {
    railway: 'The Keepsake Railway', train: 'The Keepsake Express',
    conductor: 'Tristan', passenger: 'Ann', destination: 'The Last Light',
  };

  const CHAPTERS = {
    1: { n: 1, numeral: 'I',   title: 'The Departure',        region: 'The Winterlands',           mood: 'Cosy, welcoming, magical and festive.' },
    2: { n: 2, numeral: 'II',  title: 'The Wonderful Things', region: 'The Festive Quarter',       mood: 'Colourful, playful, lively and surprising.' },
    3: { n: 3, numeral: 'III', title: 'The Unexpected',       region: 'The Forgotten Territories', mood: 'Mysterious, adventurous and occasionally spooky.' },
    4: { n: 4, numeral: 'IV',  title: 'The Things We Carry',  region: 'The Quietlands',            mood: 'Peaceful, nostalgic, personal and heartfelt.' },
    5: { n: 5, numeral: 'V',   title: 'The Last Light',       region: 'The End of the Line',       mood: 'Magical, celebratory and emotionally significant.' },
  };

  /* Chapter -> Region -> Location -> Stop.  `kind` picks the landmark artwork (railway_art.js).
     A location is a broad area: each Ann stop inside it gets its OWN scene, cycling through [kind, ...alt]
     (so the train really travels between stops and the scenery changes every time). */
  const LOCATIONS = {
    everfrost:        { name: 'Everfrost Station',       ch: 1, kind: 'station', alt: ['watertower', 'woodland'] },
    hearthside:       { name: 'Hearthside Village',      ch: 1, kind: 'village', alt: ['bridge', 'hills'] },
    snowglobe_sq:     { name: 'Snowglobe Square',        ch: 1, kind: 'globe', alt: ['village', 'pavilion'] },
    frostfall:        { name: 'Frostfall Lake',          ch: 1, kind: 'lake' },
    northern_outlook: { name: 'The Northern Outlook',    ch: 1, kind: 'outlook' },
    aurora_pavilion:  { name: 'Aurora Pavilion',         ch: 1, kind: 'pavilion' },

    tinsel_town:      { name: 'Tinsel Town',             ch: 2, kind: 'street', alt: ['fair', 'bridge', 'watertower'] },
    galleria:         { name: 'Grand Galleria',          ch: 2, kind: 'galleria' },
    wonderfair:       { name: 'Wonderfair',              ch: 2, kind: 'fair' },
    spotlight:        { name: 'Spotlight Theatre',       ch: 2, kind: 'theatre' },
    festival_gardens: { name: 'Festival Gardens',        ch: 2, kind: 'garden', alt: ['pavilion', 'fair'] },
    dutch_institute:  { name: 'Dutch Language Institute',ch: 2, kind: 'institute' },

    morrow:           { name: 'Morrow Station',          ch: 3, kind: 'station', alt: ['watertower'] },
    whispering_woods: { name: 'Whispering Woods',        ch: 3, kind: 'woods', alt: ['bridge'] },
    blackthorn:       { name: 'Blackthorn Village',      ch: 3, kind: 'village', alt: ['hills'] },
    hollow_estate:    { name: 'Hollow Estate',           ch: 3, kind: 'manor' },
    midnight_platform:{ name: 'Midnight Platform',       ch: 3, kind: 'platform' },
    abandoned_pantry: { name: 'Abandoned Pantry',        ch: 3, kind: 'pantry' },

    willowbrook:      { name: 'Willowbrook Village',     ch: 4, kind: 'village', alt: ['bridge', 'hills'] },
    old_post_office:  { name: 'Old Post Office',         ch: 4, kind: 'postoffice' },
    riverside_gardens:{ name: 'Riverside Gardens',       ch: 4, kind: 'garden', alt: ['bridge'] },
    memory_hall:      { name: 'Memory Hall',             ch: 4, kind: 'hall' },
    lantern_library:  { name: 'Lantern Library',         ch: 4, kind: 'library', alt: ['woodland'] },
    riverside_pavilion:{ name: 'Riverside Pavilion',     ch: 4, kind: 'pavilion' },

    outer_reaches:    { name: 'Outer Reaches',           ch: 5, kind: 'reaches', alt: ['crossing'] },
    starfall:         { name: 'Starfall Crossing',       ch: 5, kind: 'crossing', alt: ['reaches', 'bridge', 'woodland', 'hills'] },
    terminus:         { name: 'Forgotten Terminus',      ch: 5, kind: 'terminus' },
    observatory:      { name: 'Keeper\u2019s Observatory', ch: 5, kind: 'observatory' },
    last_light:       { name: 'The Last Light',          ch: 5, kind: 'beacon' },
    grand_theatre:    { name: 'The Grand Theatre',       ch: 5, kind: 'grandtheatre' },   // Haunted Couture (added: the schedule says only "a theatre")
  };

  /* ------------------------------- the pages ------------------------------- *
     key           -> id used everywhere
     file          -> the existing site page
     requires      -> completion ids that must ALL be done before it can unlock
                      ('ann37' = Ann gift stop 37, 'v:song' = virtual experience, 'g:phasmo' = game)
     built:false   -> the page file doesn't exist yet (unlock is recorded, but no link is followed)
     Unlocks are tracked separately from journey position (railway_store.js).   */
  const PAGES = {
    shrine:      { file: 'shrine.html',        label: 'The Shrine',     title: 'THE SHRINE',        btn: 'DISCOVER THE SHRINE',      built: true },
    snowglobe:   { file: 'snowglobe.html',     label: 'Snow Globe',     title: 'SNOW GLOBE',        btn: 'DISCOVER SNOW GLOBE',      built: true },
    bestle:      { file: 'bestle.html',        label: 'Bestle',         title: 'BESTLE',            btn: 'DISCOVER BESTLE',          built: true },
    pairs:       { file: 'pairs.html',         label: 'Pairs',          title: 'PAIRS',             btn: 'DISCOVER PAIRS',           built: true },
    dutch:       { file: 'dutch.html',         label: 'Dutch Learning', title: 'DUTCH LEARNING',    btn: 'DISCOVER DUTCH LEARNING',  built: true },
    phasmo:      { file: 'phasmo.html',        label: 'Phasmo',         title: 'PHASMO',            btn: 'DISCOVER PHASMO',          built: true,  requires: ['g:phasmo'] },
    cards:       { file: 'cards.html',         label: 'Cards',          title: 'CARDS',             btn: 'DISCOVER CARDS',           built: false },
    timecapsule: { file: 'time_capsule.html',  label: 'Time Capsule',   title: 'TIME CAPSULE',      btn: 'DISCOVER TIME CAPSULE',    built: false },
    music:       { file: 'music.html',         label: 'Music',          title: 'MUSIC',             btn: 'DISCOVER MUSIC',           built: true,  requires: ['ann37', 'ann38', 'v:music_video', 'v:song'] },
    videos:      { file: 'videos.html',        label: 'Videos',         title: 'VIDEOS',            btn: 'DISCOVER VIDEOS',          built: true,  requires: ['v:fashion_show'] },
    wrapped:     { file: 'year_in_review2.html', label: '2027 Wrapped', title: '2027 WRAPPED',      btn: 'DISCOVER 2027 WRAPPED',    built: false },
    // the two unnamed placeholder pages stay unassigned until their purpose is known
  };

  /* ---------------------------- the 41 Ann gifts ---------------------------- *
     name  : shown ONLY after the video (it would spoil the stop before then)
     major : rank in the established hierarchy (1 smallest ... 7 biggest)
     music : counts towards the Music page unlock                                */
  const GIFTS = [
    ['Becky the Spring Chicken'],
    ['Funny Fruit Saying Postcard 3'],
    ['Biscuits Number 4 \u2014 Malted Milk'],
    ['2x LGBT Pins'],
    ['Stage Props 1 \u2014 #1 ANN FAN Sign'],
    ['Lancashire Postcard 1'],
    ['lil Christmas Cards 1 & 2'],
    ['lil Christmas Card 3'],
    ['2p, 10p, 20p Coins'],
    ['Screwdriver'],
    ['Biscuits Number 2 \u2014 Jammy Dodgers'],
    ['Funny Fruit Saying Postcard 4'],
    ['Stage Props 2 \u2014 ACCESS GRANTED CNT Crafts Letter'],
    ['Christmas Card'],
    ['Flamingo Stickers x2'],
    ['Lancashire Postcard 2'],
    ['Teaching Certificate', { major: 2 }],
    ['Biscuits Number 1 \u2014 Custard Creams'],
    ['Vintage Postcards'],
    ['Stage Props 3 \u2014 Sock AHHH! Dialogue'],
    ['Biscuits Number 3 \u2014 Oaties/Hobnobs'],
    ['Mogsweep Package', { major: 1 }],
    ['Funny Fruit Saying Postcard 5'],
    ['Tin of Baked Beans'],
    ['Poem and Postcard'],
    ['Kiki Plushie & Journal', { major: 3 }],
    ['Friendship Bracelet'],
    ['Yasss Queen Postcard'],
    ['Biscuits Number 6 \u2014 Raspberry Things'],
    ['Biscuits Postcard'],
    ['Stage Props 4 \u2014 Sleepy Ann Sign Part 1'],
    ['Take No Shit Postcard'],
    ['Live Laugh Love Postcard'],
    ['Besties Memories Booklet', { major: 5 }],
    ['Funny Fruit Saying Postcard 6'],
    ['Stage Props 5 \u2014 Sleepy Ann Sign Part 2'],
    ['Thank You For Being You Song Lyrics', { music: true }],
    ['Song Printed Lyrics', { music: true }],
    ['Santa Chocolate'],
    ['Mince Pies'],
    ['Biscuits Number 5 \u2014 Rich Tea'],
  ].map(function (g, i) {
    const n = i + 1, id = 'ann' + String(n).padStart(2, '0');
    return Object.assign({
      id: id, n: n, name: g[0],
      // ---- GIFT CONTENT: supplied separately by Tristan. null = not added yet (the engine shows a clear placeholder) ----
      hint: null,          // what the WRAPPED present looks like (Stage 1, "find it")
      video: null,         // e.g. 'media/christmas_2026/gifts/' + id + '.mp4'   (null -> convention path is tried, see videoFor())
      desc: null,          // Tristan's written description (Stage 4)
      extra: null,         // optional extra HTML shown with the details
    }, g[1] || {});
  });

  /* Convention: if a gift has no explicit `video`, the engine looks for this path. Drop files in and they just work. */
  const MEDIA = {
    giftVideo: function (g) { return g.video || 'media/christmas_2026/gifts/' + g.id + '.mp4'; },
    musicVideo: 'media/christmas_2026/music_video.mp4',
    song: 'media/christmas_2026/thank_you_song.mp3',
    songVideoAlt: 'media/christmas_2026/thank_you_song.mp4',
    fashionShow: 'media/christmas_2026/haunted_couture.mp4',
  };

  /* ------------------------------ Tristan's turns ------------------------------ *
     42 turns, one after each Ann gift plus one extra at the end of chapter 2.
     Lines are taken by position from the script (its labels run one behind the
     schedule from chapter 3 on; the extra turn 18 had no script line, so it uses
     the script's standard prompt wording).                                          */
  const TURN_LINES = [
    ['Before we get too far into the journey, I believe I have a present to open.', 'Do be patient. Even conductors deserve a little Christmas.'],
    ['Looks like it\u2019s my turn again. Let\u2019s see what we\u2019ve got.'],
    ['Another stop for the Conductor. I could get used to this.'],
    ['Right, let\u2019s have a look at mine.'],
    ['Another present for me? How very generous.'],
    ['Let\u2019s take another little break. My turn!'],
    ['Well, I suppose I should see what\u2019s waiting for me.'],
    ['Right, another one for me. Onwards!'],
    ['And that brings us to another little present-opening pause.'],
    // chapter 2
    ['Let\u2019s see what the Conductor has this time.'],
    ['Another little present for me. Lovely!'],
    ['Right, my turn. Let\u2019s see!'],
    ['Time for another present. I wonder what it could be?'],
    ['Another stop for me. I hope you\u2019re enjoying the journey so far.'],
    ['Let\u2019s take another pause. My turn!'],
    ['Right, let\u2019s see what I\u2019ve got waiting for me.'],
    ['Well, after that, I think a little pause is deserved.'],
    ['Looks like it\u2019s my turn!', 'Time for me to open a present. I\u2019ll be ready when you are.'],   // the additional turn (18)
    // chapter 3
    ['Let\u2019s take a little break. My turn.'],
    ['Right, let\u2019s see what\u2019s waiting for me.'],
    ['Another present for the Conductor. Lovely!'],
    ['Right, my turn again.'],
    ['Well, I think that\u2019s a good moment to stop for a present of my own.'],
    ['Let\u2019s see what I\u2019ve got.'],
    ['Another stop for me. Onwards!'],
    ['Right, my turn. Let\u2019s have a look.'],
    ['That was a lovely stop. Now, I believe it\u2019s my turn.'],
    // chapter 4
    ['Let\u2019s have a little pause. My turn.'],
    ['Another present for me. Let\u2019s see!'],
    ['Right, my turn again.'],
    ['Let\u2019s see what\u2019s waiting for me.'],
    ['Another little stop for the Conductor.'],
    ['Right, let\u2019s take a break for mine.'],
    ['Another present-opening pause. Let\u2019s have a look.'],
    ['Well, I think that deserves a little moment.', 'Let\u2019s see what I\u2019ve got.'],
    // chapter 5
    ['Right, another present for me.'],
    ['Let\u2019s take a moment for mine.'],
    ['Another little pause. My turn!'],
    ['Right, let\u2019s see what I\u2019ve got.'],
    ['Another present for the Conductor. Lovely!'],
    ['Let\u2019s have a little pause before the final stretch.'],
    ['One more for me, and then I think we\u2019re ready to reach our destination.'],
  ];

  /* ------------------------ dialogue for each Ann stop ------------------------ *
     Strings starting with '|' are preceded by a pause (the script's [Pause.]).    */
  const ANN_LINES = {
    1: ['Well, I suppose we should start with something a little unusual.', 'After all, it wouldn\u2019t be much of an adventure if everything were completely ordinary.'],
    2: ['Ah, a little message from the railway\u2019s rather questionable correspondence department.', 'I make no promises about the quality of the post.'],
    3: ['Every journey needs refreshments. It would be terribly irresponsible of me to run a railway without considering that.'],
    4: ['Sometimes it\u2019s the little things that deserve a place on the journey.', 'These seemed rather fitting.'],
    5: ['I\u2019ve been informed that this railway has a very important passenger.', 'Apparently, some people have even gone to the trouble of making signs.'],
    6: ['Every railway has its connections. Some are a little closer to home than others.'],
    7: ['There\u2019s something rather nice about receiving a card.', 'Sometimes a few words are all you need.'],
    8: ['Another little message along the way.', 'I do hope the railway\u2019s post service is treating you well.'],
    9: ['Every railway has its fare system.', 'I can\u2019t promise these will get you very far on the Keepsake Railway, though.'],
    10: ['Every railway needs a little maintenance now and again.', 'Although I can\u2019t guarantee that this particular item will help with anything railway-related.'],
    11: ['Ah, refreshments!', 'I do hope the railway\u2019s catering department is meeting expectations.'],
    12: ['Another delivery from our favourite questionable correspondence department.', 'I really ought to investigate who\u2019s running that place.'],
    13: ['Now, I believe there\u2019s some rather important correspondence to be delivered.', 'Something tells me this isn\u2019t your average railway post.'],
    14: ['A little Christmas greeting along the way.', 'Some traditions are worth keeping, after all.'],
    15: ['Well, this is certainly not something I expected to find on the railway.', 'Then again, I suppose that\u2019s rather the point.'],
    16: ['Another little connection to somewhere familiar.', 'It\u2019s nice to carry a little piece of home with you.'],
    17: ['Now, this next one is rather special.', 'Some things represent more than just the object itself. They represent effort, determination, and everything it took to get there.', '|I think this is one of those things.'],
    18: ['Even in the most forgotten corners of the railway, some things remain dependable.', 'Biscuits, for example.'],
    19: ['These look like they\u2019ve travelled a little further than most.', 'Some messages have a habit of sticking around.'],
    20: ['I\u2019ve heard some rather strange noises coming from somewhere along this railway.', 'I sincerely hope this isn\u2019t another one of those incidents.'],
    21: ['I\u2019d like to think that even the residents of these forgotten territories appreciate a good biscuit.'],
    22: ['Now, this is an interesting one.', 'I\u2019ve been keeping an eye on this particular delivery.', '|Some packages have a way of making themselves rather memorable.'],
    23: ['Another message has made it through the forgotten postal network.', 'Frankly, I\u2019m impressed.'],
    24: ['I have so many questions about the contents of this particular delivery.', 'Perhaps it\u2019s best not to ask.'],
    25: ['Some things are made to be read, rather than simply looked at.', 'I think this next stop deserves a little time.'],
    26: ['Well, we\u2019ve come a long way through some rather strange places.', 'But sometimes the most special things are the ones that make a journey feel a little more familiar.', '|I think this is one of those moments.'],
    27: ['Some connections are worth keeping close.', 'Even when the railway takes us a long way from where we started.'],
    28: ['Well, I think this particular message speaks for itself.'],
    29: ['Ah, more refreshments for the journey.', 'I do hope you\u2019ve been keeping track of the biscuit situation.'],
    30: ['An important delivery for anyone who appreciates the finer things in life.', 'By which I mean biscuits, obviously.'],
    31: ['I\u2019ve noticed that the railway has been collecting quite a few unusual signs.', 'I wonder what this one is trying to tell us.'],
    32: ['Some messages are perhaps best delivered without too much explanation.'],
    33: ['Ah, a classic.', 'Some phrases have certainly travelled further than others.'],
    34: ['There\u2019s something I\u2019ve been saving for this part of the journey.', 'Over the years, we\u2019ve collected a lot of moments.', 'Some big, some small, some ridiculous, and some that probably wouldn\u2019t make much sense to anyone else.', '|But that\u2019s what makes them ours.', '|I think it\u2019s time to take a look back.'],
    35: ['One final delivery from the railway\u2019s finest postal department.', 'I really should have had a word with them by now.'],
    36: ['Well, it looks like we\u2019ve reached another part of this rather unusual collection.', 'I wonder whether the signs have finally run out.'],
    37: ['Some things are difficult to put into ordinary words.', 'Sometimes, they need a little more than that.'],
    38: ['Words can mean a lot, especially when there\u2019s a little more behind them.', 'I think you\u2019ll understand why these are here.'],
    39: ['Well, it wouldn\u2019t be Christmas without a little something festive.'],
    40: ['More Christmas refreshments!', 'I think the railway\u2019s catering department has been doing a rather good job.'],
    41: ['And here we are. Our final physical gift stop.', 'Quite a journey we\u2019ve had, hasn\u2019t it?', '|I hope you\u2019ve enjoyed every little stop along the way.'],
  };

  /* Where each Ann stop happens (the schedule leaves this open; chosen to suit the script's scene order). */
  const ANN_LOC = {
    1: 'everfrost', 2: 'everfrost', 3: 'everfrost',
    4: 'hearthside', 5: 'hearthside', 6: 'hearthside',
    7: 'snowglobe_sq', 8: 'snowglobe_sq', 9: 'snowglobe_sq',
    10: 'tinsel_town', 11: 'tinsel_town', 12: 'tinsel_town', 13: 'tinsel_town',
    14: 'festival_gardens', 15: 'festival_gardens', 16: 'festival_gardens', 17: 'spotlight',
    18: 'morrow', 19: 'morrow', 20: 'whispering_woods', 21: 'whispering_woods',
    22: 'hollow_estate', 23: 'blackthorn', 24: 'abandoned_pantry', 25: 'midnight_platform', 26: 'blackthorn',
    27: 'willowbrook', 28: 'willowbrook', 29: 'willowbrook',
    30: 'riverside_gardens', 31: 'riverside_gardens', 32: 'lantern_library', 33: 'lantern_library', 34: 'memory_hall',
    35: 'outer_reaches', 36: 'outer_reaches', 37: 'starfall', 38: 'starfall', 39: 'starfall', 40: 'starfall', 41: 'starfall',
  };

  /* ================================ SEQUENCE ================================ */
  const SEQUENCE = [];
  const add = function (b) { b.i = SEQUENCE.length; SEQUENCE.push(b); return b; };
  const L = function (arr) {   // '|' prefix -> pause
    return arr.map(function (t) { return t.charAt(0) === '|' ? { t: t.slice(1), pause: true } : { t: t }; });
  };
  const scene = function (id, ch, loc, lines, extra) { return add(Object.assign({ id: id, type: 'scene', ch: ch, loc: loc, lines: L(lines || []) }, extra || {})); };
  const chapterCard = function (n) { return add({ id: 'chapter' + n, type: 'chapter', ch: n, loc: null }); };
  const ann = function (n) {
    const g = GIFTS[n - 1];
    return add({ id: g.id, type: 'ann', ch: null, loc: ANN_LOC[n], n: n, gift: g.id, major: g.major || 0, lines: L(ANN_LINES[n]) });
  };
  let turnCount = 0;   // Tristan's turns are numbered by running order (the extra turn 18 shifts everything after it)
  const turn = function () {
    const n = ++turnCount;
    return add({ id: 'tristan' + String(n).padStart(2, '0'), type: 'tristan', ch: null, loc: null, n: n, lines: L(TURN_LINES[n - 1]) });
  };
  const pair = function (n) { ann(n); turn(); };   // Ann gift n, followed by Tristan's next turn
  const unlockScene = function (id, ch, loc, before, page, after, extra) {
    return scene(id, ch, loc, before, Object.assign({ unlock: { page: page, after: L(after || []) } }, extra || {}));
  };

  /* ---- Opening: "All aboard!" ---- */
  scene('open1', 1, 'everfrost', [
    'Ah! There you are. I was beginning to wonder whether you\u2019d found your way here.',
    'Welcome aboard the Keepsake Express. I\u2019m your Conductor for today\u2019s rather unusual journey.',
    'Now, I could tell you exactly where we\u2019re going, but where would be the fun in that?',
    '|Besides, there are a few things I\u2019d rather you discovered for yourself.',
    'Your ticket is ready, the train is waiting, and I believe we have quite a lot to get through.',
    'So, Ann\u2026 shall we?',
  ], { title: true, btn: 'BOARD THE KEEPSAKE EXPRESS', fx: 'whistle' });
  scene('open2', 1, 'everfrost', [
    'One little thing before we get going.',
    'This railway has a rather particular timetable. Some stops are for presents, some are for discoveries, and a few are for things that I suspect you won\u2019t be expecting.',
    'At certain points, we\u2019ll also be stopping so I can open a present or two. I wouldn\u2019t want you thinking this entire railway was built exclusively for your benefit.',
    '|Well\u2026 not entirely.',
  ], { departs: true });

  /* ---- Chapter 1: The Departure ---- */
  chapterCard(1);
  scene('s1_1', 1, 'everfrost', [
    'And here we are. Everfrost Station.',
    'A rather lovely place to begin, don\u2019t you think?',
    'There\u2019s a lot of railway ahead of us, and I imagine you\u2019ll be seeing quite a few unusual things along the way.',
    'Best get comfortable. We\u2019ve got a journey to make.',
  ]);
  for (let n = 1; n <= 9; n++) pair(n);
  unlockScene('s1_3', 1, 'frostfall', [
    'Now, this is one of my favourite places along the line.',
    'There\u2019s something about the stillness here. Everything seems to slow down for a little while.',
  ], 'snowglobe', ['I believe there\u2019s something here you might enjoy.', 'Give it a little shake. You never know what might turn up.']);
  unlockScene('s1_4', 1, 'aurora_pavilion', [
    'Well, that\u2019s not something you see every day.',
    'Looks like somebody has been keeping a rather interesting place around here.',
  ], 'shrine', ['I\u2019ll leave you to investigate that one.']);
  scene('s1_5', 1, 'northern_outlook', [
    'Well, that\u2019s our first stretch of railway completed.',
    'Not a bad start, if I do say so myself.',
    'But I think you\u2019ll find things get a little more lively from here.',
  ], { departs: true, end: true });

  /* ---- Chapter 2: The Wonderful Things ---- */
  chapterCard(2);
  scene('s2_1', 2, 'tinsel_town', [
    'Now we\u2019re talking!',
    'Welcome to the Festive Quarter. A rather busier part of the railway, as you can probably tell.',
    'There\u2019s plenty to see, plenty to discover, and quite possibly a few things that should never have been approved by the local planning department.',
  ]);
  for (let n = 10; n <= 17; n++) pair(n);
  turn();   // the additional Tristan turn (18)
  unlockScene('s2_3', 2, 'galleria', [
    'Welcome to Grand Galleria!',
    'Quite the place, isn\u2019t it? I hear there\u2019s a rather unusual collection of things to discover here.',
  ], 'bestle', ['Fancy testing your vocabulary?', 'I\u2019ve been told some of the words are rather specific to a certain group of people.']);
  unlockScene('s2_4', 2, 'wonderfair', [
    'Now this looks fun.',
    'I do hope you\u2019re feeling competitive.',
  ], 'pairs', ['Let\u2019s see how good your memory really is.']);
  unlockScene('s2_5', 2, 'dutch_institute', [
    'Now, we\u2019ve arrived somewhere a little different.',
    'I\u2019ve heard there\u2019s a language worth getting acquainted with.',
    '|Perhaps it\u2019s time to learn a few new words.',
  ], 'dutch', ['Goed gedaan. Well, not quite yet, but I\u2019m sure you\u2019ll get there.']);
  scene('s2_6', 2, 'festival_gardens', [
    'Well, that was certainly a lively stop.',
    'But I think it\u2019s time we moved on.',
    'The next stretch of railway is\u2026 a little less predictable.',
    '|Just stay close. Some places along this line haven\u2019t seen many visitors in quite some time.',
  ], { departs: true, end: true });

  /* ---- Chapter 3: The Unexpected ---- */
  chapterCard(3);
  scene('s3_1', 3, 'morrow', [
    'Welcome to Morrow Station.',
    'Not many trains come through here anymore.',
    'Some say the railway was abandoned. Others say it was simply forgotten.',
    '|Either way, I think we have a few things to discover.',
  ]);
  for (let n = 18; n <= 26; n++) pair(n);
  scene('s3_3', 3, 'hollow_estate', [
    'There\u2019s something rather unusual about this place.',
    'I\u2019ve heard stories about what goes on around here.',
    'Of course, I don\u2019t believe in frightening railway folklore.',
    '|At least, not until I\u2019ve seen it for myself.',
  ], { mood: 'haunt' });
  add({ id: 'g_phasmo', type: 'game', ch: 3, loc: 'hollow_estate', game: 'phasmo', mood: 'haunt' });
  unlockScene('s3_4', 3, 'hollow_estate', [
    'Well\u2026 that was certainly an experience.',
    'I think it\u2019s probably best if we keep a record of that one.',
  ], 'phasmo', []);
  scene('s3_5', 3, 'midnight_platform', [
    'Well, I think we\u2019ve had quite enough excitement for one stretch of railway.',
    'There\u2019s a different kind of place ahead.',
    'Somewhere a little quieter. Somewhere to take a breath.',
  ], { departs: true, end: true });

  /* ---- Chapter 4: The Things We Carry ---- */
  chapterCard(4);
  scene('s4_1', 4, 'willowbrook', [
    'Welcome to the Quietlands.',
    'After everything we\u2019ve seen so far, I think a little peace and quiet is rather welcome.',
    'Some places don\u2019t need to be particularly extraordinary to be special.',
  ]);
  for (let n = 27; n <= 33; n++) pair(n);
  add({ id: 'v_music_video', type: 'virtual', ch: 4, loc: 'riverside_pavilion', virtual: 'music_video', major: 4,
    lines: L(['Before we move on, there\u2019s something I\u2019d like you to see.', 'Not every gift on this railway comes in a box.', '|Some things are better experienced than unwrapped.']),
    after: L(['I hope you enjoyed that.', 'There\u2019s a lot of meaning behind some of the things we\u2019ve brought along with us.']) });
  unlockScene('s4_4', 4, 'memory_hall', [
    'Now, this place is rather special.',
    'Every journey leaves something behind. A memory, a moment, a little piece of time.',
    'Some things are worth keeping.',
  ], 'timecapsule', ['Perhaps there\u2019s something here you\u2019d like to preserve.']);
  unlockScene('s4_5', 4, 'old_post_office', [
    'Ah, the Old Post Office.',
    'An important establishment, this one. I believe it has quite a collection of correspondence.',
  ], 'cards', ['Some things are worth sending, and some are worth keeping.']);
  pair(34);
  scene('s4_7', 4, 'lantern_library', [
    'We\u2019ve travelled quite a distance now.',
    'And I think we\u2019re getting close.',
    '|There\u2019s something at the end of this line that I haven\u2019t told you about yet.',
    'Perhaps it\u2019s time.',
  ], { departs: true, end: true });

  /* ---- Chapter 5: The Last Light ---- */
  chapterCard(5);
  scene('s5_1', 5, 'outer_reaches', [
    'Welcome to the End of the Line.',
    'Not many people make it this far.',
    'Then again, not many people have a Conductor quite like me.',
    '|There\u2019s still a little more to do before we reach our destination.',
  ]);
  for (let n = 35; n <= 41; n++) pair(n);
  add({ id: 'v_song', type: 'virtual', ch: 5, loc: 'starfall', virtual: 'song', major: 6,
    lines: L(['There\u2019s one more thing I\u2019d like to share with you.', 'Something that brings together a lot of what this journey has been about.', '|This one\u2019s for you.']),
    after: L(['Thank you for coming along on this journey.', 'I hope you know how much you mean to me.']) });
  unlockScene('s5_4', 5, 'starfall', [
    'Well, I think it\u2019s only fair that we leave you with a place to revisit some of that music.',
  ], 'music', []);
  scene('s5_5', 5, 'terminus', [
    'And here we are.',
    'The Forgotten Terminus.',
    'There\u2019s something rather strange about this place.',
    '|Do you see it?',
    '|That is The Last Light.',
  ], { beacon: 0.25 });
  scene('s5_6', 5, 'observatory', [
    'Long ago, this railway was a rather different place.',
    'Trains travelled along its tracks, people passed through its stations, and every destination had something waiting at the end of the line.',
    'But over time, fewer people came.',
    'The stations grew quiet. The railway was forgotten.',
    'And eventually, The Last Light began to fade.',
    '|I thought perhaps I could fix it.',
    'I tried all sorts of things. I checked the equipment, the connections, the machinery\u2026',
    '|But nothing worked.',
    'Because I was looking in the wrong place.',
    '|This light was never meant to be restored by machinery.',
    'It\u2019s the things we bring with us. The moments we share. The memories we make. The people who make the journey worthwhile.',
    'That\u2019s what keeps it burning.',
    'And I think we\u2019ve brought quite a lot of that with us.',
  ], { beacon: 0.5 });
  scene('s5_7', 5, 'last_light', [
    'All those little stops. All those presents. All those silly moments, messages, memories and surprises.',
    'They weren\u2019t just things to collect along the way.',
    'They were the reason for the journey.',
    '|And now, look.',
  ], { beacon: 1, ending: 'light', endTitle: 'THE LAST LIGHT',
       after: L(['We made it.', 'Thank you for travelling with me, Ann.', 'I couldn\u2019t have asked for a better passenger.', '|And if I\u2019m honest, I don\u2019t think this railway would have been quite the same without you.']),
       endText: 'THE JOURNEY DOESN\u2019T END HERE.' });

  /* ---- Final experience: Haunted Couture (after ALL physical gift-opening) ---- */
  add({ id: 'v_fashion_show', type: 'virtual', ch: 5, loc: 'grand_theatre', virtual: 'fashion_show', major: 7,
    lines: L(['Now, I know what you\u2019re thinking.', 'Surely that must be the end?', '|Well, not quite.', 'There\u2019s one final event I think you ought to attend.', 'An occasion of great importance. An event of exceptional style. An evening of\u2026 questionable fashion choices.', '|Welcome to Haunted Couture.']),
    after: L(['Well, there we have it.', 'An absolutely unforgettable display of fashion, creativity and whatever else that was.', 'I hope you enjoyed the show.']) });
  unlockScene('s8_3', 5, 'grand_theatre', [], 'videos', []);
  /* 2027 Wrapped is the final epilogue. The script puts it before the show, but the brief's test order puts the
     show -> Videos -> "final conclusion and 2027 Wrapped" last, so it is placed here (see PROJECT_STATE.md). */
  unlockScene('s5_8', 5, 'last_light', [
    'Well, before you leave, there\u2019s just one more thing.',
    'I\u2019ve been keeping a few records of the journey.',
    'Some interesting statistics, a few predictions, and perhaps some things you weren\u2019t expecting to see.',
  ], 'wrapped', [], { beacon: 1, finale: true });

  /* Fill in chapter + location for beats that inherit them: Tristan's turns happen wherever the train just
     stopped; chapter cards sit at the start of the next stretch. */
  (function () {
    let lastLoc = 'everfrost', prev = null; const used = {};
    SEQUENCE.forEach(function (b, k) {
      if (b.type === 'ann') {   // each stop = its own scene within the (broad) location
        const loc = LOCATIONS[b.loc], pool = [loc.kind].concat(loc.alt || []), n = used[b.loc] || 0;
        b.variant = n; b.kind = pool[n % pool.length]; used[b.loc] = n + 1;
      } else if (b.type === 'tristan' && prev) { b.variant = prev.variant; b.kind = prev.kind; }   // his turn happens where the train just stopped
      prev = b;
      if (b.type === 'chapter') { const nx = SEQUENCE[k + 1]; b.loc = nx && nx.loc || lastLoc; }
      if (!b.loc) b.loc = lastLoc;
      lastLoc = b.loc;
      if (!b.ch) b.ch = LOCATIONS[b.loc].ch;
    });
  })();

  /* ------------------------- Completion / unlock rules ------------------------- */
  // every id that can appear in a `requires` list, mapped from a beat id
  const COMPLETION_ID = function (b) {
    if (b.type === 'ann') return b.id;
    if (b.type === 'virtual') return 'v:' + b.virtual;
    if (b.type === 'game') return 'g:' + b.game;
    return null;
  };

  /* hierarchy of major moments, smallest -> biggest (design brief section 5) */
  const MAJOR = { 1: 'ann22', 2: 'ann17', 3: 'ann26', 4: 'v:music_video', 5: 'ann34', 6: 'v:song', 7: 'v:fashion_show' };

  const VIRTUAL = {
    music_video: { title: 'Thank You Music Video', media: MEDIA.musicVideo, kind: 'video', frame: 'riverside' },
    song:        { title: 'Thank You For Being You', media: MEDIA.song, kind: 'audio', frame: 'starlit' },
    fashion_show:{ title: 'Haunted Couture', media: MEDIA.fashionShow, kind: 'video', frame: 'theatre', long: true },
  };

  /* Feature flag: when true the Christmas pages above stay sealed (in nav.js) until the railway unlocks them. */
  const GATE_PAGES = true;

  return {
    NAMES: NAMES, CHAPTERS: CHAPTERS, LOCATIONS: LOCATIONS, PAGES: PAGES, GIFTS: GIFTS, MEDIA: MEDIA,
    SEQUENCE: SEQUENCE, MAJOR: MAJOR, VIRTUAL: VIRTUAL, COMPLETION_ID: COMPLETION_ID, GATE_PAGES: GATE_PAGES,
    STORAGE: { progress: 'xmas26_rw_v1', unlocks: 'xmas26_unlocks_v1', sound: 'xmas26_rw_sound' },
  };
});
