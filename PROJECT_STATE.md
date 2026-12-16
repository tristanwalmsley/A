# Project state — Christmas 2026 / The Keepsake Railway

_Last updated: 16 Dec 2026, session 1 + two playthrough feedback rounds. Read this first in a fresh conversation._

## What this is
A private website for Ann. The **Keepsake Railway** (`christmas_2026_gifts.html`) is a guided journey through 5 chapters that
paces the opening of 41 physical gifts (Ann) plus 42 present turns for Tristan, unlocks website pages as she goes, and ends with
a long video (Haunted Couture). Entry is `christmas_2026.html` (the advent cabin), which links to the railway on/after 27 Dec.

## Documents and authority
| File | Role |
|---|---|
| `design_brief_v0_2.docx` | rules, intent, hierarchy of moments, acceptance tests (highest authority) |
| `journey_schedule_v0_1.docx` | running order, locations, unlock schedule |
| `script_doc_v0_1.docx` | every line of dialogue / on-screen text |
Conflicts found and how they were settled are under **Decisions** below. The docx files are not in the repo; re-upload them each session.

## Architecture (all vanilla JS, no build step)
| File | What it does |
|---|---|
| `js/railway_content.js` | **All content as data**: chapters, 30 locations, 11 page unlock rules, 41 gifts, 42 Tristan lines, dialogue, and `SEQUENCE` (the 118-beat running order). Edit here to change story/order/unlock rules. |
| `js/railway_store.js` | Progress + unlock persistence. Keys `xmas26_rw_v1` (journey) and `xmas26_unlocks_v1` (pages, read by `nav.js`). Plain localStorage, so `bestie_storage.js` syncs them to Cloudflare per person automatically. |
| `js/railway_art.js` | All artwork, drawn in code: 25 landmark illustrations, 5 palettes, parallax skylines, train, conductor. No image files. |
| `js/railway.js` | Engine/UI: dialogue, gift-stop flow, Tristan turns, unlock cards, media player, Phasmo game, chapter cards, menu, sound, particles, `?dev=1` tools. Knows nothing about specific gifts. |
| `css/railway.css` | Styling (scoped under `#rw`). |
| `js/nav.js` | **Edited**: `XMAS_GATE` seals the 11 Christmas pages until the railway unlocks them (Tristan is never locked out). |
| `phasmo.html` | **Edited**: `?railway=1` (iframe) skips the lock + nav and posts `phasmo-complete` when the case closes. This is the chapter-3 game. |
| `christmas_2026.html` | **Edited**: gift-line becomes a link into the railway on/after 27 Dec. |
| `legacy/christmas_2026_gifts_prototype.html` | The old "Besties Express" prototype, archived (not deployed). |
| `tests/railway.test.mjs` | 22 unit tests of the data + unlock logic: `node --test tests/railway.test.mjs` |
| `tests/playthrough.py` | Full browser playthrough (Playwright): plays all 118 beats. |

**Per-stop flow (revised after Tristan's playthrough):** the train travels to the stop's *own* scene while the Conductor speaks (train keeps moving, old scenery slides away) → parcel appears, tap it → "Find your present" card (clue + "Found it") → video straight away → name + write-up → continue. Tristan's turn is one card (his line + "Continue journey") and goes straight to the next stop's travel.
Locations are broad: each Ann stop gets its own scenery, cycling through `[kind, ...alt]` per location (`LOCATIONS[*].alt` in the content file; enforced by a unit test).
Resume works at every sub-stage (refresh mid-video returns to the video). Dev tools: add `?dev=1` (jump to any beat, unlock all, reset, list missing content).

## Status
**Done and tested** (25 unit tests; full 1,030-step browser playthrough; gating, iframe hook and entry link each tested in Chromium; mobile 390px checked visually):
- complete journey engine and running order (41 Ann / 42 Tristan incl. the extra turn 18 / 3 virtual experiences / 1 game)
- all 5 chapters with distinct palettes, effects and landmarks; major-moment treatments (ranks 1–7); haunted mood for chapter 3
- persistence, resume, unlock logic with prerequisites (Phasmo needs the game; Music needs ann37 + ann38 + music video + song; Videos needs the show)
- page gating, Phasmo game integration, entry-page link, menu (progress + pages found), sound toggle, reduced-motion support

**Not done — needs content from Tristan**
1. **Gift content for all 41 gifts**: `hint` (how to spot the wrapped present), `desc` (write-up), optional `extra`, in `GIFTS` in `railway_content.js`. Until supplied, Ann sees a generic prompt / no write-up (dev mode shows bracketed placeholders).
2. **Media files** (none are in the zip). Convention paths — drop files in and they work, no code change:
   - `media/christmas_2026/gifts/ann01.mp4` … `ann41.mp4`
   - `media/christmas_2026/music_video.mp4`, `thank_you_song.mp3`, `haunted_couture.mp4`
   - Missing files degrade gracefully (message + "Continue anyway"), so nothing can soft-lock Ann.
3. **Three pages don't exist yet**: `cards.html`, `time_capsule.html`, `year_in_review2.html` (2027 Wrapped). Their unlocks are recorded and shown in the menu as "coming soon". When built: add each to `NAV` in `js/nav.js` and set `built: true` in `PAGES` (content file) so the DISCOVER button links to it.
4. The brief mentions two further placeholder pages with no purpose yet — left unassigned.

**Not tested**: real gift videos/audio, long video resume on a real file, iOS Safari/audio autoplay behaviour, real Cloudflare sync across devices (needs the deployed Worker), the full Phasmo game played to "case closed" (only the lock bypass, iframe load and completion message were verified), tablet/landscape-phone layouts beyond one phone size.

## Decisions made (change in `railway_content.js` if you disagree)
- **Shrine placement**: script puts it at the end of chapter 1; schedule says "early journey". Followed the script.
- **2027 Wrapped placement**: script has it before the fashion show; the brief's test order has the show → Videos → final conclusion/Wrapped. Placed **last**.
- **Haunted Couture location**: schedule only says "a theatre", so a dedicated `grand_theatre` location was added in chapter 5.
- **Gift-to-location allocation** was open; spread sensibly across each chapter's locations (`ANN_LOC`).
- **Chapter-3 game** = the existing van game (`phasmo.html`) run in an iframe. The brief says its format is "finalised later", so confirm this is intended.
- **Tristan turn numbering** follows running order (script labels run one behind from chapter 3).
- "Entry page" is taken to be `christmas_2026.html`.
- A faint distant beacon appears from chapter 2 and brightens, to foreshadow the Last Light (brief §12.11).
- Unlock card button opens the page in the same tab (progress is saved first); "Keep riding" stays on the railway.

## Open questions for Tristan
1. **`XMAS_GATE` is on**, so Dutch, Shrine, Snow Globe, etc. are sealed for Ann until she reaches them on the railway. Dutch and Shrine already work today; if she's using them now, set `XMAS_GATE = false` in `js/nav.js` until deployment.
2. Should the railway itself be date-locked to 27 Dec? (Currently only the entry link is date-aware; the page is open.)
3. Anything in the "decisions" list above you want changed?

## Known issues / housekeeping
- **SECURITY**: `wrangler.jsonc` contains a plaintext `RESEND_API_KEY` in `vars`. If this repo is on GitHub, treat it as exposed: rotate the key at resend.com and move it to a secret (`wrangler secret put RESEND_API_KEY`). Not changed here to avoid breaking the deploy.
- Root `nav.js` is a stale copy (references pages that no longer exist); pages load `js/nav.js`. Safe to delete after checking nothing links to it.
- Old-site guard: `bestie_storage.js` blocks all pages on `*.github.io`, so test on the Cloudflare host, not GitHub Pages.

## Playthrough feedback log
**Round 1 (stopped at Stop 04) — all addressed, re-check by eye:**
- Start button: now sits in the dialogue slot; hover no longer moves it (the old hover transform fought its centring). All buttons restyled calmer; no hover movement anywhere.
- Art: train redrawn facing right (it was backwards, with doubled wheels); scenery now stands on its own horizon behind a foreground track instead of overlapping the train; snow caps only in chapter 1; 4 new generic scenery types (woodland, bridge, water tower, hills). _The art is still procedural SVG; if it still feels weak, the real fix is hand-made or AI-generated illustration files dropped in per scenery kind._
- Find card: removed "Gift x of y" and the emoji; "I've found it" → quiet "Found it"; the "open it" middle screen is gone (found → video).
- Gift write-up appears blank because `desc` isn't filled in yet (not a bug); same for the find-it `hint`. Dev mode (`?dev=1`) shows bracketed placeholders.
- Tristan card: wording "hand Tristan his present" removed; one card with his line + Continue journey, then straight on.
- Every stop is its own scene with travel + in-transit dialogue (previously stops at one location shared a static scene).
**Still unverified in this round:** transit timing feel (3–6 s per stop × 41 stops may feel long; tune the `sleep()` values in `setScene`), and whether in-transit dialogue should also have its own extra lines (none exist in the script; currently the stop's existing lines play during travel).

## Round 2 (script/story pass) — what changed
**Script rewritten** (`js/railway_content.js`, ~2x the dialogue): every Ann stop now has TRANSIT lines (spoken while the train travels there) and STOP lines (spoken when she taps the parcel); scenes have transit lines too; Tristan's turns got second lines with running gags. Voice: warm, dry, British. Story bible + running gags are at the top of the rewritten section of the content file:
- The Keepsake Railway carries keepsakes; the Last Light at the end of the line is fading; the Conductor only ever glances at it until the reveal.
- The Last Light is visible on the far horizon from the start and **brightens automatically with every gift opened** (scripted scenes can override with `beacon`).
- Running gags: Department of Questionable Correspondence (postcards), Biscuit Ledger (biscuit "numbers" are a strict RANKING: Custard Creams #1 ... Raspberry #6; _assumed — change if the numbers mean something else_), Sign Department (stage-prop signs; Sleepy Ann sign part 1 foreshadows part 2), Railway Regulation Twelve (Tristan's own turns), Lost Property (Mogsweep).
**Unlocks are no longer lumped at chapter ends.** Order now: Shrine (after turn 2), Snow Globe (turn 6), Bestle (turn 11), Pairs (13), Dutch (15), Phasmo (right after the Hollow Estate), Time Capsule (30), Cards (32), then the specials: Music (after the song), Videos (after the show), 2027 Wrapped (last). A unit test enforces spacing. (Schedule said Shrine = "early journey": now honoured.)
**Hollow Estate / Phasmo reworked:** no van, no lobby, no contracts / ghost log / shop / statistics in railway mode. Story: a telegram says the Mogsweep package fell off a previous train and the house is keeping it → one train carriage opens (animated doors, equipment glowing) → Ann investigates (equipment carriage screen → house → identify the ghost) → the package is returned as the reward → Mogsweep stop (no "find it" step) → video → reveal → Phasmo page unlocks. The ghost's name is saved and available to later dialogue as `{ghost}`. _The ghost is random per playthrough._ In `phasmo.html` this is all behind `?railway=1` (the standalone Phasmo page is unchanged, including its lobby). All "van/truck/lobby" wording is reworded at runtime by `Z()`.
**Fixed:** the "leave the van" button never worked because its confirm card rendered behind the game overlay (now "step outside", and the card sits above).
**UI:** the cream popups are gone. Tristan's turn = his line in the dialogue box + one button; "Find your present" = a prompt in the dialogue slot with the parcel icon + "Found it"; reveal/unlock cards use the same dark-glass style. While a gift's clue/write-up is missing the prompt shows a visible bracketed placeholder (`SHOW_GAPS = true` in the content file; set it to false before Christmas).
**Where to add the missing text:** `GIFT_CONTENT` at the top of `railway_content.js` — `ann05: { hint: "...", desc: "..." }`.

## Open questions after round 2
1. Mogsweep: I merged your two ideas (dropped off a previous train + reward for identifying the ghost). Is the Mogsweep package the right gift to hide in the house?
2. Biscuit "numbers" treated as a ranking. Correct?
3. Stage-prop signs: I assumed "Sleepy Ann sign" parts 1 and 2 join up. Correct?
4. I don't know what several gifts mean to you (screwdriver, baked beans, flamingo stickers, ...). Their lines are light and generic; tell me the story behind any and I'll write to it.
