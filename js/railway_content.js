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

  /* Chapter -> Region -> Location -> Stop.  A location is a broad area; each stop inside it has its OWN scene
     (a landmark `kind` from railway_art.js, chosen per stop in the ANN table below), so the train really travels
     between stops and the scenery changes every time. `kind` here is the location's signature look. */
  const LOCATIONS = {
    everfrost:        { name: 'Everfrost Station',       ch: 1, kind: 'station' },
    hearthside:       { name: 'Hearthside Village',      ch: 1, kind: 'village' },
    snowglobe_sq:     { name: 'Snowglobe Square',        ch: 1, kind: 'globe' },
    frostfall:        { name: 'Frostfall Lake',          ch: 1, kind: 'lake' },
    northern_outlook: { name: 'The Northern Outlook',    ch: 1, kind: 'outlook' },
    aurora_pavilion:  { name: 'Aurora Pavilion',         ch: 1, kind: 'pavilion' },

    tinsel_town:      { name: 'Tinsel Town',             ch: 2, kind: 'street' },
    galleria:         { name: 'Grand Galleria',          ch: 2, kind: 'galleria' },
    wonderfair:       { name: 'Wonderfair',              ch: 2, kind: 'fair' },
    spotlight:        { name: 'Spotlight Theatre',       ch: 2, kind: 'theatre' },
    festival_gardens: { name: 'Festival Gardens',        ch: 2, kind: 'garden' },
    dutch_institute:  { name: 'Dutch Language Institute',ch: 2, kind: 'institute' },

    morrow:           { name: 'Morrow Station',          ch: 3, kind: 'station' },
    whispering_woods: { name: 'Whispering Woods',        ch: 3, kind: 'woods' },
    blackthorn:       { name: 'Blackthorn Village',      ch: 3, kind: 'village' },
    hollow_estate:    { name: 'Hollow Estate',           ch: 3, kind: 'manor' },
    midnight_platform:{ name: 'Midnight Platform',       ch: 3, kind: 'platform' },
    abandoned_pantry: { name: 'Abandoned Pantry',        ch: 3, kind: 'pantry' },

    willowbrook:      { name: 'Willowbrook Village',     ch: 4, kind: 'village' },
    old_post_office:  { name: 'Old Post Office',         ch: 4, kind: 'postoffice' },
    riverside_gardens:{ name: 'Riverside Gardens',       ch: 4, kind: 'garden' },
    memory_hall:      { name: 'Memory Hall',             ch: 4, kind: 'hall' },
    lantern_library:  { name: 'Lantern Library',         ch: 4, kind: 'library' },
    riverside_pavilion:{ name: 'Riverside Pavilion',     ch: 4, kind: 'pavilion' },

    outer_reaches:    { name: 'Outer Reaches',           ch: 5, kind: 'reaches' },
    starfall:         { name: 'Starfall Crossing',       ch: 5, kind: 'crossing' },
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
  /* ============ FILL THESE IN ============ *
     One entry per gift, keyed by its id (ann01 ... ann41). Both fields are plain text; a blank line starts a new paragraph.
       hint : what the WRAPPED present looks like, so Ann can find it in her pile  (shown on the "Find your present" prompt)
       desc : your written description of the gift                                 (shown after the video, under the gift's name)
     Example:
       ann01: { hint: "A small box wrapped in red paper with a gold bow.", desc: "I found this at ..." },        */
  const GIFT_CONTENT = {
  };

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
      hint: (GIFT_CONTENT[id] || {}).hint || null,
      video: (GIFT_CONTENT[id] || {}).video || null,   // null -> convention path media/christmas_2026/gifts/annNN.mp4
      desc: (GIFT_CONTENT[id] || {}).desc || null,
      extra: (GIFT_CONTENT[id] || {}).extra || null,   // optional extra HTML shown with the details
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

  /* =========================== STORY BIBLE (short) ===========================
     The Keepsake Railway carries keepsakes: small things people hold on to for each other. The Conductor (Tristan)
     has run it for a very long time, and mostly alone. At the end of the line stands THE LAST LIGHT, a beacon that is
     kept burning by keepsakes that get delivered. It has been fading. Ann is the passenger; the gifts are the keepsakes
     the railway has been holding for her. With every stop the Last Light is a little brighter on the horizon
     (the engine does this automatically). The Conductor does not say any of this until the end; he only glances at it.
     RUNNING GAGS (keep using them):
       - The Department of Questionable Correspondence (all the postcards / cards).  "I really ought to investigate who runs it."
       - The Biscuit Ledger: biscuits are ranked, not numbered by arrival. Custard Creams are number one. Not open to appeal.
       - The Sign Department (the stage-prop signs), "very busy".
       - Railway Regulation Twelve: a conductor is entitled to a small treat at sensible intervals (his own gift turns).
       - Lost Property: things that fell off trains on previous journeys (the Mogsweep package).
     Lines may contain {ghost}: the name of the ghost Ann identifies in the Hollow Estate.
     ======================================================================== */

  /* ------------------------------ Tristan's turns ------------------------------ *
     42 turns, one after each Ann gift plus one extra at the end of chapter 2 (running-order numbering).
     Shown in the dialogue box with one button, then the train carries straight on.                       */
  const TURN_LINES = [
    ["Before we get too far into the journey, I believe I have a present to open.", "Do be patient. Even conductors deserve a little Christmas."],
    ["Looks like it’s my turn again. Let’s see what we’ve got.", "Regulation Twelve, if anyone’s asking."],
    ["Another stop for the Conductor. I could get used to this."],
    ["Right, let’s have a look at mine.", "No peeking at the biscuit ledger while I do."],
    ["Another present for me? How very generous."],
    ["Let’s take another little break. My turn!", "The railway has never run so smoothly."],
    ["Well, I suppose I should see what’s waiting for me."],
    ["Right, another one for me. Onwards!"],
    ["And that brings us to another little present-opening pause.", "Chapter one is very nearly done. The train can spare a minute."],
    // chapter 2
    ["Let’s see what the Conductor has this time.", "The Festive Quarter, I’ve decided, is a very good place for presents."],
    ["Another little present for me. Lovely!"],
    ["Right, my turn. Let’s see!"],
    ["Time for another present. I wonder what it could be?"],
    ["Another stop for me. I hope you’re enjoying the journey so far.", "I should say, I am."],
    ["Let’s take another pause. My turn!"],
    ["Right, let’s see what I’ve got waiting for me."],
    ["Well, after that, I think a little pause is deserved."],
    ["Looks like it’s my turn!", "Time for me to open a present. I’ll be ready when you are.", "Last one before we leave the Festive Quarter, and I’d like to leave it properly."],
    // chapter 3
    ["Let’s take a little break. My turn.", "Even the forgotten parts of the railway have to put up with Regulation Twelve."],
    ["Right, let’s see what’s waiting for me."],
    ["Another present for the Conductor. Lovely!"],
    ["Right, my turn again.", "I’d like it noted that I’ve earned this one. We just did something rather brave."],
    ["Well, I think that’s a good moment to stop for a present of my own.", "After that, I think I’ve earned it."],
    ["Let’s see what I’ve got."],
    ["Another stop for me. Onwards!"],
    ["Right, my turn. Let’s have a look."],
    ["That was a lovely stop. Now, I believe it’s my turn."],
    // chapter 4
    ["Let’s have a little pause. My turn.", "The Quietlands do make a conductor feel unhurried."],
    ["Another present for me. Let’s see!"],
    ["Right, my turn again."],
    ["Let’s see what’s waiting for me."],
    ["Another little stop for the Conductor."],
    ["Right, let’s take a break for mine."],
    ["Another present-opening pause. Let’s have a look."],
    ["Well, I think that deserves a little moment.", "Let’s see what I’ve got."],
    // chapter 5
    ["Right, another present for me.", "The light’s getting closer. I thought I’d better open a few before we get there."],
    ["Let’s take a moment for mine."],
    ["Another little pause. My turn!"],
    ["Right, let’s see what I’ve got."],
    ["Another present for the Conductor. Lovely!"],
    ["Let’s have a little pause before the final stretch."],
    ["One more for me, and then I think we’re ready to reach our destination."],
  ];

  /* ------------------ the 41 Ann stops: where, what it looks like, what is said ------------------ *
     [n, location, scenery kind, TRANSIT lines (spoken while the train travels there), STOP lines (spoken when she opens it)]
     Strings starting with '|' are preceded by a pause.                                                         */
  const ANN = [
    // ---- chapter 1: The Departure ----
    [1, "everfrost", "station", [],
      ["Well, I suppose we should start with something a little unusual.", "A spring chicken, on a winter railway. The timetable has never been good with seasons.", "Every adventure needs a slightly silly beginning, I find."]],
    [2, "everfrost", "watertower", ["Just along to the water tower. It’s where the railway sorts its post, for reasons nobody has ever explained to me."],
      ["Ah, a little message from the Department of Questionable Correspondence.", "I make no promises about the quality of the post. Fruit has opinions, apparently."]],
    [3, "hearthside", "village", ["Hearthside Village next. Everyone here keeps a lamp in the window for the evening train. It’s nice, since it’s usually only me."],
      ["Every journey needs refreshments. It would be terribly irresponsible of me to run a railway without considering that.", "I keep a ledger of the railway’s biscuits, ranked in strict order. This one is Number Four. Malted Milk. Respectable. Mid-table."]],
    [4, "hearthside", "bridge", ["Over the river now. Mind the bridge. It’s older than the railway, and the railway is older than I am. Probably."],
      ["Sometimes it’s the little things that deserve a place on the journey.", "A couple of small badges, to be worn where people can see them. They seemed rather fitting for a passenger who has always been wonderfully, loudly herself."]],
    [5, "hearthside", "hills", ["Up into the hills. The air gets thin up here. The signs get opinionated."],
      ["I’ve been informed that this railway has a very important passenger.", "So important that somebody has gone to the trouble of making signs. The Sign Department has been working overtime.", "This is the first of several. I’d say no autographs, but I suspect that ship has sailed."]],
    [6, "hearthside", "woodland", ["Through the pines on the far side. The last of Hearthside, and I think the loveliest."],
      ["Every railway has its connections. Some are a little closer to home than others.", "This one is from Lancashire. I’m told it’s the sort of place that sticks."]],
    [7, "snowglobe_sq", "village", ["Snowglobe Square is on the other side of this ridge. You’ll hear it before you see it. Something about the quiet."],
      ["There’s something rather nice about receiving a card.", "Sometimes a few words are all you need."]],
    [8, "snowglobe_sq", "pavilion", ["Round the edge of the square and into the old pavilion. Mind the string lights; they’re doing their best."],
      ["Another little message along the way.", "I do hope the railway’s post service is treating you well. Strictly speaking, that’s a lie. I hope it’s treating you at all."]],
    [9, "frostfall", "lake", ["Now, this is one of my favourite places along the line. Frostfall Lake. Everything seems to slow down for a while."],
      ["Every railway has its fare system.", "I can’t promise these will get you very far on the Keepsake Railway. But they’re yours, and that’s what counts.", "Three coins. I’d not spend them all in one place."]],
    // ---- chapter 2: The Wonderful Things ----
    [10, "tinsel_town", "street", ["Tinsel Town has a great many lights and, according to the council, exactly one working fuse."],
      ["Every railway needs a little maintenance now and again.", "I can’t guarantee this particular tool will fix anything on the Keepsake Railway. But it’s a good one to have about. Somebody out there is very sure you’ll need it."]],
    [11, "tinsel_town", "fair", ["Fairground ahead. I can smell the sugar from here. Don’t tell the catering department."],
      ["Ah, refreshments!", "Jammy Dodgers. Number Two on the ledger. Strong showing. The jam is doing a lot of work, and I respect it."]],
    [12, "festival_gardens", "garden", ["Through the Festival Gardens now. Mind the fountain. It’s been reported. Nobody will say what for."],
      ["Another delivery from our favourite correspondence department.", "I really ought to investigate who’s running that place."]],
    [13, "festival_gardens", "pavilion", ["The pavilion’s up ahead. Something’s been delivered here, and the paperwork looks suspiciously official."],
      ["Now, I believe there’s some rather important correspondence to be delivered.", "Something tells me this isn’t your average railway post. It has the look of something that’s been through the proper channels."]],
    [14, "spotlight", "theatre", ["The Spotlight Theatre. They’ve been staging a show about this railway for years. The reviews say the conductor is “unconvincing”."],
      ["A little Christmas greeting along the way.", "Some traditions are worth keeping, after all. Even if the reviews are unkind."]],
    [15, "spotlight", "street", ["Round the back of the theatre. Costume stores, prop stores, and one very territorial flamingo."],
      ["Well, this is certainly not something I expected to find on the railway.", "Then again, I suppose that’s rather the point."]],
    [16, "dutch_institute", "garden", ["Quiet streets now. Studious ones. Everybody’s carrying a book and looking mildly worried about verbs."],
      ["Another little connection to somewhere familiar.", "It’s nice to carry a little piece of home with you, even somewhere with so many vowels."]],
    [17, "dutch_institute", "hall", ["The Institute’s main hall. I’ve been saving this stop. Don’t be alarmed by the portraits. They’re all very proud of you."],
      ["Now, this next one is rather special.", "Some things represent more than just the object itself. They represent effort, determination, and everything it took to get there.", "|I think this is one of those things."]],
    // ---- chapter 3: The Unexpected ----
    [18, "morrow", "station", ["Quiet, isn’t it? Even the signals have stopped bothering."],
      ["Even in the most forgotten corners of the railway, some things remain dependable.", "Biscuits, for example. Custard Creams. Number One on the ledger, and I won’t be taking questions."]],
    [19, "morrow", "watertower", ["The old water tower. The railway’s post used to be sorted here, before it all went quiet."],
      ["These look like they’ve travelled a little further than most.", "Some messages have a habit of sticking around, even after the world has moved on."]],
    [20, "whispering_woods", "woods", ["Into the Whispering Woods. The trees are listening, so I’d keep the commentary to a minimum."],
      ["I’ve heard some rather strange noises coming from somewhere along this railway.", "I sincerely hope this isn’t another one of those incidents. There was a scream earlier. I’m choosing to believe it was a sock."]],
    [21, "whispering_woods", "bridge", ["A little stone bridge over a very dark stream. Hold your breath. It’s tradition."],
      ["I’d like to think that even the residents of these forgotten territories appreciate a good biscuit.", "Number Three on the ledger. Oats, and a certain rustic charm."]],
    [22, "hollow_estate", "manor", [],
      ["There it is. Mogsweep. A package that fell off the back of this very train on a previous journey, and has been sitting in the Hollow Estate ever since.", "Not haunting it, exactly. The ghost was just minding it. Rather diligently.", "|And on the label, in very careful handwriting: for Ann."]],
    [23, "blackthorn", "village", ["Out of the woods and into Blackthorn. The lamps here are on timers. The timers are possessed. I’ve stopped asking."],
      ["Another message has made it through the forgotten postal network.", "Frankly, I’m impressed. The Department of Questionable Correspondence has never delivered anything on time before."]],
    [24, "abandoned_pantry", "pantry", ["Hungry? You shouldn’t be. We’re about to visit the Abandoned Pantry, and nothing in it has been checked since the last century."],
      ["I have so many questions about the contents of this particular delivery.", "Why beans. Why a tin. Why here. Perhaps it’s best not to ask."]],
    [25, "midnight_platform", "platform", ["Midnight Platform. The last stop before dawn, and the quietest place on the line."],
      ["Some things are made to be read, rather than simply looked at.", "I think this next stop deserves a little time. Take it slowly."]],
    [26, "blackthorn", "hills", ["And now, somewhere warmer. Lamplight, a hill, and a view back across everywhere we’ve been."],
      ["Well, we’ve come a long way through some rather strange places.", "But sometimes the most special things are the ones that make a journey feel a little more familiar.", "|I think this is one of those moments."]],
    // ---- chapter 4: The Things We Carry ----
    [27, "willowbrook", "village", ["Willowbrook Village. Very few doors, very many cats."],
      ["Some connections are worth keeping close.", "Even when the railway takes us a long way from where we started."]],
    [28, "willowbrook", "bridge", ["A bridge over a slow brown river. A good place for a quiet moment. Or a very loud postcard."],
      ["Well, I think this particular message speaks for itself.", "The Department of Questionable Correspondence has outdone itself."]],
    [29, "willowbrook", "hills", ["Up over the hill. Nearly at the next batch of refreshments."],
      ["Ah, more refreshments for the journey.", "Number Six on the ledger. Last place. But a place on the ledger all the same. Nobody gets left off my list."]],
    [30, "riverside_gardens", "garden", ["Riverside Gardens. Roses, benches, and a sign saying NO RUNNING, which is the only rule I’ve ever fully supported."],
      ["An important delivery for anyone who appreciates the finer things in life.", "By which I mean biscuits. Specifically a postcard about biscuits. It seems the Department has finally merged with the catering department."]],
    [31, "riverside_gardens", "bridge", ["Across the footbridge now. I’ve noticed the railway has been collecting quite a few unusual signs."],
      ["The Sign Department has been very busy this chapter.", "I wonder what this one is trying to tell us. It seems to be only half a message. Keep hold of it. I have a feeling there’ll be a second part."]],
    [32, "lantern_library", "library", ["The Lantern Library. Silence, please. Though I’m told one of the postcards here isn’t going to be silent."],
      ["Some messages are perhaps best delivered without too much explanation.", "I’d read it aloud, but the library has rules."]],
    [33, "lantern_library", "woodland", ["Out of the back of the library and through the orchard. Lanterns in the branches. Don’t grab one; they’re not that kind of lantern."],
      ["Ah, a classic.", "Some phrases have certainly travelled further than others. This one has been around the world twice and arrived looking tired."]],
    [34, "memory_hall", "hall", ["Back to Memory Hall. The central chamber. It’s been waiting for this one."],
      ["There’s something I’ve been saving for this part of the journey.", "Over the years, we’ve collected a lot of moments. Some big, some small, some ridiculous, and some that probably wouldn’t make much sense to anyone else.", "|But that’s what makes them ours.", "|I think it’s time to take a look back."]],
    // ---- chapter 5: The Last Light ----
    [35, "outer_reaches", "reaches", ["The track gets thin out here. Lamps spaced far apart. We’re nearly at the last of the Department’s outposts."],
      ["One final delivery from the railway’s finest postal department.", "I really should have had a word with them by now."]],
    [36, "outer_reaches", "crossing", ["Something ahead on the track. The signs are running out, I think. This one completes a set."],
      ["Well, it looks like we’ve reached the end of this rather unusual collection.", "Put this next to part one and I think the whole message finally makes sense."]],
    [37, "starfall", "crossing", ["Starfall Crossing. The track runs along a bridge of light. Don’t look down. Or do. It’s rather lovely."],
      ["Some things are difficult to put into ordinary words.", "Sometimes, they need a little more than that."]],
    [38, "starfall", "reaches", ["Floating rocks, lanterns between them. It’s the sort of place you’d want to write something down."],
      ["Words can mean a lot, especially when there’s a little more behind them.", "I think you’ll understand why these are here."]],
    [39, "starfall", "bridge", ["Festive lights through the trees up ahead. It’s very nearly Christmas down this end of the line. Somehow it always is."],
      ["Well, it wouldn’t be Christmas without a little something festive.", "Santa has submitted a chocolate on behalf of the railway’s catering department. I’ve not asked how."]],
    [40, "starfall", "woodland", ["Into the trees. Warm light, cold air, and the faint smell of cinnamon."],
      ["More Christmas refreshments!", "I think the railway’s catering department has been doing a rather good job. Ghosts and mince pies don’t mix, as we’ve learned, but you’re not a ghost."]],
    [41, "starfall", "hills", ["Our final physical stop. I thought it should be somewhere with a view."],
      ["And here we are. Our final physical gift stop.", "Rich Tea. Number Five on the ledger. A dependable biscuit to end on. A biscuit that never causes trouble.", "Quite a journey we’ve had, hasn’t it?", "|I hope you’ve enjoyed every little stop along the way."]],
  ];

  /* ================================ SEQUENCE ================================ */
  const SEQUENCE = [];
  const add = function (b) { b.i = SEQUENCE.length; SEQUENCE.push(b); return b; };
  const L = function (arr) { return (arr || []).map(function (t) { return t.charAt(0) === '|' ? { t: t.slice(1), pause: true } : { t: t }; }); };
  /* a scripted scene at a location: o.transit (spoken while travelling there), o.lines (spoken on arrival) */
  const scene = function (id, loc, kind, o) {
    o = o || {}; const b = Object.assign({ id: id, type: 'scene', loc: loc, kind: kind }, o);
    b.transit = L(o.transit); b.lines = L(o.lines); if (o.post) b.post = L(o.post);
    if (o.unlock) b.unlock = { page: o.unlock.page, after: L(o.unlock.after) };
    if (o.after) b.after = L(o.after);
    return add(b);
  };
  const chapterCard = function (n, loc, kind) { return add({ id: 'chapter' + n, type: 'chapter', ch: n, loc: loc, kind: kind }); };
  const annBeat = function (n, extra) {
    const a = ANN.filter(function (x) { return x[0] === n; })[0], g = GIFTS[n - 1];
    return add(Object.assign({ id: g.id, type: 'ann', n: n, gift: g.id, loc: a[1], kind: a[2], major: g.major || 0, transit: L(a[3]), lines: L(a[4]) }, extra || {}));
  };
  let turnCount = 0;   // Tristan's turns are numbered by running order (the extra turn 18 shifts everything after it)
  const turn = function () {
    const n = ++turnCount, prev = SEQUENCE[SEQUENCE.length - 1];
    return add({ id: 'tristan' + String(n).padStart(2, '0'), type: 'tristan', n: n, loc: prev.loc, kind: prev.kind, lines: L(TURN_LINES[n - 1]) });
  };
  const pair = function (n) { annBeat(n); turn(); };   // Ann gift n, followed by Tristan's next turn
  const unlock = function (id, page, loc, kind, o) { o = o || {}; return scene(id, loc, kind, Object.assign({}, o, { unlock: { page: page, after: o.afterLines || [] } })); };

  /* ---------------------------------- opening ---------------------------------- */
  scene('open1', 'everfrost', 'station', { title: true, btn: 'BOARD THE KEEPSAKE EXPRESS', fx: 'whistle', lines: [
    "Ah, there you are. I was beginning to wonder whether you’d found your way here.",
    "Welcome aboard the Keepsake Express. I’m your Conductor for today, and as of this moment, also your guide, your host, and your only reliable source of biscuits.",
    "Now, I could tell you exactly where we’re going, but where would be the fun in that?",
    "|Here’s what I can tell you. This railway carries keepsakes. Small things people hold on to for each other. Things that say, “I thought of you.”",
    "It’s been quiet on the line for a very long time. Longer than I’d like to admit.",
    "But today there’s a passenger on the platform, a ticket in my pocket, and a rather large pile of things that have been waiting to reach you.",
    "So, Ann… shall we?" ] });
  scene('open2', 'everfrost', 'station', { departs: true, lines: [
    "One little thing before we get going.",
    "This railway has a rather particular timetable. Some stops are for presents. Some are for discoveries. And a few are for things I suspect you won’t be expecting.",
    "At certain points we’ll also be stopping so that I can open a present of my own. Railway Regulation Twelve: a conductor is entitled to a small treat at sensible intervals.",
    "I didn’t write the regulations. I did, however, rather insist on that one.",
    "|If you look out of the window, a long way off, you’ll see a little light at the end of the line. Don’t worry about that just yet.",
    "Right. Hold on to something." ] });

  /* ---------------------- chapter 1: The Departure (Winterlands) ---------------------- */
  chapterCard(1, 'everfrost', 'station');
  scene('s1_1', 'everfrost', 'station', { lines: [
    "And here we are. Everfrost Station.",
    "A rather lovely place to begin, don’t you think? Snow on the roof, lamps lit, and a clock that’s been four minutes slow since before I started.",
    "Every journey on this line starts here. Everything we pick up along the way is a keepsake, and every keepsake has a stop where it’s been waiting.",
    "There’s a lot of railway ahead of us. Best get comfortable." ] });
  pair(1); pair(2);
  unlock('u_shrine', 'shrine', 'aurora_pavilion', 'pavilion', {
    transit: ["There’s something up ahead. A glow, off to the side of the line. Not the Last Light. Something closer, and warmer."],
    lines: ["The Aurora Pavilion. Somebody has been keeping a rather interesting little place out here.", "Candles, things left for someone. I believe this one’s yours."],
    afterLines: ["I’ll leave you to investigate. Take your time. The train isn’t going anywhere. Well, it is. Eventually."] });
  pair(3); pair(4); pair(5); pair(6);
  unlock('u_snowglobe', 'snowglobe', 'snowglobe_sq', 'globe', {
    transit: ["Here it is. Snowglobe Square. Look how big it is. The railway has been looking after it since before I was Conductor."],
    lines: ["There’s a rule here: nobody is allowed to walk past it without giving it a shake.", "It’s a very old rule. I made it up this morning."],
    afterLines: ["Go on. Give it a little shake. You never know what might turn up."] });
  pair(7); pair(8); pair(9);
  scene('s1_5', 'northern_outlook', 'outlook', { departs: true, end: true,
    transit: ["Up to the Northern Outlook. It’s the best view on this part of the line. You can see all of where we’ve been."],
    lines: ["Well, that’s our first stretch of railway completed. Not a bad start, if I do say so myself.", "But I think you’ll find things get a little more lively from here." ] });

  /* ---------------------- chapter 2: The Wonderful Things (Festive Quarter) ---------------------- */
  chapterCard(2, 'tinsel_town', 'street');
  scene('s2_1', 'tinsel_town', 'street', { lines: [
    "Now we’re talking!",
    "Welcome to the Festive Quarter. Louder, brighter, and entirely unconcerned with the concept of “enough”.",
    "There’s plenty to see, plenty to discover, and quite possibly a few things that should never have been approved by the local planning department.",
    "Keep your hands inside the carriage. Some of this is sticky." ] });
  pair(10); pair(11);
  unlock('u_bestle', 'bestle', 'galleria', 'galleria', {
    transit: ["Glass roof ahead. Marble floors. A gift shop that sells nothing but words."],
    lines: ["Welcome to the Grand Galleria! Quite the place, isn’t it?", "I hear there’s a rather unusual collection of things to discover here."],
    afterLines: ["Fancy testing your vocabulary? I’ve been told some of the words are rather specific to a certain group of people."] });
  pair(12); pair(13);
  unlock('u_pairs', 'pairs', 'wonderfair', 'fair', {
    transit: ["Can you hear that? Organ music, popcorn, and somebody shouting about a prize. That’ll be Wonderfair."],
    lines: ["Now this looks fun.", "I do hope you’re feeling competitive."],
    afterLines: ["Let’s see how good your memory really is. Turn them over, remember where they are, and no peeking at my cards."] });
  pair(14); pair(15);
  unlock('u_dutch', 'dutch', 'dutch_institute', 'institute', {
    transit: ["The streets get tidy and the signs get long. We must be nearing the Dutch Language Institute."],
    lines: ["Now, we’ve arrived somewhere a little different.", "I’ve heard there’s a language worth getting acquainted with.", "|Perhaps it’s time to learn a few new words."],
    afterLines: ["Goed gedaan. Well, not quite yet, but I’m sure you’ll get there."] });
  pair(16); pair(17);
  turn();   // the additional Tristan turn (18)
  scene('s2_6', 'festival_gardens', 'garden', { departs: true, end: true,
    transit: ["Back out through the gardens. The lights have all come on for the evening."],
    lines: ["Well, that was certainly a lively stretch.", "But I think it’s time we moved on. The next part of the railway is… a little less predictable.", "|Just stay close. Some places along this line haven’t seen many visitors in quite some time."] });

  /* ---------------------- chapter 3: The Unexpected (Forgotten Territories) ---------------------- */
  chapterCard(3, 'morrow', 'station');
  scene('s3_1', 'morrow', 'station', { lines: [
    "Welcome to Morrow Station.",
    "Not many trains come through here anymore. Some say the railway was abandoned. Others say it was simply forgotten.",
    "The two feel very similar, from the inside.",
    "|Either way, I think we have a few things to find out. Stay close." ] });
  pair(18); pair(19); pair(20); pair(21);
  /* the Hollow Estate: the Mogsweep package fell off a previous train and the house is keeping it.
     An equipment carriage opens, Ann investigates, identifies the ghost, and is given the package. */
  scene('s3_3', 'hollow_estate', 'manor', { mood: 'haunt',
    transit: ["Hold on. The telegraph’s chattering.", "Lost Property have sent word. Something fell off the back of a train on a previous journey, years ago. A package. Addressed to you.", "It was last tracked heading for the Hollow Estate."],
    lines: ["And there it is. The Hollow Estate.", "I’ve heard stories about what goes on around here. Of course, I don’t believe in frightening railway folklore.", "|At least, not until I’ve seen it for myself.", "The label on the package just says MOGSWEEP. I’ve no idea what that means. I’m sure you do.", "The house has it. And according to the paperwork, it won’t hand it over until the matter of the resident has been settled.", "|A ghost, Ann. We’re going to have to identify a ghost."] });
  scene('s3_3b', 'hollow_estate', 'manor', { mood: 'haunt', effect: 'carriage', btn: 'STEP INTO THE CARRIAGE',
    lines: ["Right. We’re not going in empty-handed.", "There’s a carriage on this train that I’ve never been allowed to open. Health and safety. Tonight, I’m overruling health and safety.", "|Stand back."],
    post: ["Detective equipment. Thermometers, cameras, a spirit box, and a flashlight I’ve been told is “emotionally supportive”.", "You can only carry three things at a time, so choose carefully. Find the fuse box. Work out what kind of ghost it is. And when you’re sure, tell it so.", "And do not, under any circumstances, eat the mince pies."] });
  add({ id: 'g_phasmo', type: 'game', loc: 'hollow_estate', kind: 'manor', game: 'phasmo', mood: 'haunt' });
  scene('s3_3c', 'hollow_estate', 'manor', { mood: 'haunt', lines: [
    "There. {ghost}. I’ll be honest, I had my money on something with fewer teeth.",
    "The house has gone quiet. A good, settled sort of quiet.",
    "And look. It left something on the doorstep." ] });
  annBeat(22, { skipFind: true });   // the reward for identifying the ghost
  turn();
  unlock('u_phasmo', 'phasmo', 'hollow_estate', 'manor', { mood: 'haunt',
    lines: ["I think it’s probably best if we keep a record of that one.", "Equipment, evidence, a ghost with opinions about mince pies. All of it ought to be written down."],
    afterLines: ["The case file’s yours. Come back whenever you fancy another haunting."] });
  pair(23); pair(24); pair(25); pair(26);
  scene('s3_5', 'morrow', 'station', { departs: true, end: true,
    transit: ["Back down the line. The mist is thinning."],
    lines: ["Well, I think we’ve had quite enough excitement for one stretch of railway.", "There’s a different kind of place ahead. Somewhere a little quieter. Somewhere to take a breath.", "|Did you see the light behind us, over the hills? It’s a little brighter than it was this morning.", "Nothing to worry about. Just something I’ve noticed."] });

  /* ---------------------- chapter 4: The Things We Carry (Quietlands) ---------------------- */
  chapterCard(4, 'willowbrook', 'village');
  scene('s4_1', 'willowbrook', 'village', { lines: [
    "Welcome to the Quietlands.",
    "After everything we’ve seen so far, I think a little peace and quiet is rather welcome.",
    "Some places don’t need to be extraordinary to be special. They just need to be somewhere you’d want to sit." ] });
  pair(27); pair(28); pair(29);
  unlock('u_timecapsule', 'timecapsule', 'memory_hall', 'hall', {
    transit: ["There’s a big building with a very quiet door, just through the trees. That’s Memory Hall."],
    lines: ["Now, this place is rather special.", "Every journey leaves something behind. A moment, a laugh, a little piece of time.", "Some things are worth keeping. Some things are worth keeping safe until later."],
    afterLines: ["Perhaps there’s something here you’d like to preserve for the future."] });
  pair(30); pair(31);
  unlock('u_cards', 'cards', 'old_post_office', 'postoffice', {
    transit: ["A red postbox. That means the Old Post Office isn’t far."],
    lines: ["Ah, the Old Post Office.", "An important establishment, this one. Every card ever sent on this line passes through here, whether it arrives or not."],
    afterLines: ["Some things are worth sending, and some are worth keeping."] });
  pair(32); pair(33);
  add({ id: 'v_music_video', type: 'virtual', loc: 'riverside_pavilion', kind: 'pavilion', virtual: 'music_video', major: 4,
    transit: L(["Down to the river. There’s a pavilion with the best seat on the line, and I’ve had it set up."]),
    lines: L(["Before we move on, there’s something I’d like you to see.", "Not every gift on this railway comes in a box.", "|Some things are better experienced than unwrapped."]),
    after: L(["I hope you enjoyed that.", "There’s a lot of meaning behind some of the things we’ve brought along with us."]) });
  pair(34);
  scene('s4_7', 'lantern_library', 'library', { departs: true, end: true,
    transit: ["Back along the river to the library. Look behind us. The light’s much brighter now."],
    lines: ["We’ve travelled quite a distance now.", "And I think we’re getting close.", "|There’s something at the end of this line that I haven’t told you about yet.", "Perhaps it’s time."] });

  /* ---------------------- chapter 5: The Last Light (End of the Line) ---------------------- */
  chapterCard(5, 'outer_reaches', 'reaches');
  scene('s5_1', 'outer_reaches', 'reaches', { lines: [
    "Welcome to the End of the Line.",
    "Not many people make it this far. Then again, not many people have a Conductor quite like me.",
    "|There’s still a little more to do before we reach our destination." ] });
  for (let n = 35; n <= 41; n++) pair(n);
  add({ id: 'v_song', type: 'virtual', loc: 'starfall', kind: 'crossing', virtual: 'song', major: 6,
    transit: L(["Back across the Starfall Crossing. Slowly, this time. This part wants a little time."]),
    lines: L(["There’s one more thing I’d like to share with you.", "Something that brings together a lot of what this journey has been about.", "|This one’s for you."]),
    after: L(["Thank you for coming along on this journey.", "I hope you know how much you mean to me."]) });
  unlock('u_music', 'music', 'starfall', 'crossing', {
    lines: ["Well, I think it’s only fair that we leave you with a place to revisit some of that music."] });
  scene('s5_5', 'terminus', 'terminus', { beacon: 0.4,
    transit: ["Down the last stretch of track. The lamps are all out now, but the sky is doing something very strange."],
    lines: ["And here we are. The Forgotten Terminus.", "There’s something rather strange about this place.", "|Do you see it?", "|That is The Last Light."] });
  scene('s5_6', 'observatory', 'observatory', { beacon: 0.6, lines: [
    "Long ago, this railway was a rather different place.",
    "Trains travelled along its tracks, people passed through its stations, and every destination had something waiting at the end of the line.",
    "But over time, fewer people came. The stations grew quiet. The railway was forgotten.",
    "And eventually, The Last Light began to fade.",
    "|I thought perhaps I could fix it. I tried all sorts of things. I checked the equipment, the connections, the machinery…",
    "|But nothing worked. Because I was looking in the wrong place.",
    "This light was never meant to be restored by machinery.",
    "It’s the things we carry with us. The moments we share. The memories we make. The people who make the journey worthwhile.",
    "That’s what keeps it burning.",
    "And I think we’ve brought quite a lot of that with us." ] });
  scene('s5_7', 'last_light', 'beacon', { beacon: 1, ending: 'light', endTitle: 'THE LAST LIGHT',
    lines: ["All those little stops. All those presents. All those silly moments, messages, memories and surprises.", "They weren’t just things to collect along the way.", "They were the reason for the journey.", "|And now, look."],
    after: ["We made it.", "Thank you for travelling with me, Ann.", "I couldn’t have asked for a better passenger.", "|And if I’m honest, I don’t think this railway would have been quite the same without you."],
    endText: "THE JOURNEY DOESN’T END HERE." });

  /* ---------- final experience: Haunted Couture (after ALL physical gift-opening) ---------- */
  add({ id: 'v_fashion_show', type: 'virtual', loc: 'grand_theatre', kind: 'grandtheatre', virtual: 'fashion_show', major: 7,
    transit: L(["There’s one more building on the line. Red curtains, a very long carpet, and a doorman who looks suspiciously like me."]),
    lines: L(["Now, I know what you’re thinking. Surely that must be the end?", "|Well, not quite.", "There’s one final event I think you ought to attend. An occasion of great importance. An event of exceptional style. An evening of… questionable fashion choices.", "|Welcome to Haunted Couture."]),
    after: L(["Well, there we have it.", "An absolutely unforgettable display of fashion, creativity and whatever else that was.", "I hope you enjoyed the show."]) });
  unlock('u_videos', 'videos', 'grand_theatre', 'grandtheatre', { lines: ["The management have asked me to mention that the show was filmed. For posterity. And for blackmail."], afterLines: [] });
  /* 2027 Wrapped is the final epilogue. The script puts it before the show, but the brief's test order puts the
     show -> Videos -> "final conclusion and 2027 Wrapped" last, so it is placed here (see PROJECT_STATE.md). */
  unlock('u_wrapped', 'wrapped', 'last_light', 'beacon', { beacon: 1, finale: true, lines: [
    "Well, before you leave, there’s just one more thing.",
    "I’ve been keeping a few records of the journey.",
    "Some interesting statistics, a few predictions, and perhaps some things you weren’t expecting to see." ] });

  /* Fill in the chapter for every beat from its location. */
  (function () { SEQUENCE.forEach(function (b) { if (!b.ch) b.ch = LOCATIONS[b.loc].ch; }); })();

  /* ------------------------- Completion / unlock rules ------------------------- */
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
  /* While you are still writing content, empty gift clues / write-ups show a visible [placeholder]. Set false before Christmas. */
  const SHOW_GAPS = true;

  return {
    NAMES: NAMES, CHAPTERS: CHAPTERS, LOCATIONS: LOCATIONS, PAGES: PAGES, GIFTS: GIFTS, MEDIA: MEDIA,
    SEQUENCE: SEQUENCE, MAJOR: MAJOR, VIRTUAL: VIRTUAL, COMPLETION_ID: COMPLETION_ID, GATE_PAGES: GATE_PAGES, SHOW_GAPS: SHOW_GAPS,
    STORAGE: { progress: 'xmas26_rw_v1', unlocks: 'xmas26_unlocks_v1', sound: 'xmas26_rw_sound' },
  };
});
