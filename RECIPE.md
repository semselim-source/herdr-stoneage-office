# Taş Devri Ofisi

A stone-age office in pixel art runs across the top of the Herdr window, above the real terminals. Every coding agent is a cave-dweller coworker at a stone desk. Their real status drives what they do: they type, stand with a hand up, cheer, or wander off to chat by the water jar, play rock-paper-scissors and nap on the fur couch. Around them a grill cooks and burns, a mammoth calf puts out fires, a pterodactyl lives in a cage-nest, a baby dino naps in its nest, a tortoise sweeps, a toddler crawls, and a courier boy brings meat. Light follows the clock, and one continuous prehistoric landscape shows through every window. The lines in the `#ofis` chat are pre-written Turkish banter: no model writes them and nothing in the office touches a terminal.

![Taş Devri Ofisi](preview.png)

## What you see

The layout `layouts/stoneage.json` (title "Taş Devri Ofisi", preview `layouts/stoneage.png`) is a row on `canvas` with no titlebar, traffic lights at `[12, 16]`, terminal padding `[14, 12]` and 1 px `border` dividers.

- **Sidebar**: a column 268 px wide (44–480, not resizable) on `chrome`. From top to bottom:
  - a brand bar (`workspace-chrome`, 46 px, drags the window);
  - the spaces list (`spaces`, flexible, min 90);
  - a footer (`workspace-chrome` with `props.footer: true`, 69 px).
- **Work column**, from top to bottom:
  - tabs (`tabs`, 42 px, drags the window);
  - **the office strip** (mod `stoneage`, 320 px, resizable 170–900);
  - a row (padding 8, gap 8) with the active tab's panes and a hidden 368 px panel (280–900). Panes have the `pane` header (always shown, 30 px, top), a 1 px border and a focus ring. The panel stacks `files` over `changes`;
  - the status bar (`workspace-status`, 28 px).

**Inside the strip.** A sandstone cave wall sits over a packed-earth floor. Where they meet there is a lit rock ledge with a soft shadow. The floor is split left to right into four zones, and front to back into five depth lanes (below):

- **Entrance:**
  - a tall slender tree fern in a clay pot in the back-left corner;
  - the door in the wall beside it, with a carved stone "ÇIKIŞ" sign, and the stone hearth right beside the door;
  - the tortoise's moss hut at the front.
- **Agents (the rest, from constraints):**
  - at least 4 desks (stone and wood in turn, in the school desks' projection: front edge parallel to the back wall, the long side running back up-right) in two staggered rows (back and front), all facing the same way, starting right after the hearth;
  - each desk has a monitor along its left edge and a keyboard before it, the screen turned to the sitter, who sits at the desk's right side in full side view with both hands on the keys (in this projection the visible face of anything standing along the depth points right, so the sitter has to be on the right), a fur stool, a patterned rug at the same angle, and a wooden nameplate with a status dot, a space-colour tile and `space · tab`;
  - zone widths come from `layout.js` (`planZones`): real sprite widths, minimum and preferred widths per zone, desks paged when they do not fit (`◀ masa 1/2 ▶`).
- **Social (gets what is left; it runs to the right wall when there is no machine corner):**
  - a log couch with fur cushions, parallel to the back wall and right against it;
  - along the wall right of the couch: the grill on wheels, the stone cat tower with an egg in its nest, a painted water jar on a tiger rug in a patch of window daylight, and the baby dino's nest. The tower stands halfway between grill and jar. Everyone walks past in front of them. (Where the strip is too narrow, the tower goes right of the jar, then the grill to the front lane.)
- **Machines (optional, see Watch out):**
  - TULPAR, a raptor in a treadmill wheel;
  - TENGRI, a domed kiln with a face;
  - TAMGA, a tablet archive with an owl-like keeper.

  The three stand side by side in the last row, against the back wall, each with a stone tablet caption above it. They are drawn in the school desks' projection: the front flat to the viewer and parallel to the wall, the depth running back up-right at 45 degrees. The wall's windows and pictures keep clear of them. The body is the same size in every state; pictures that reach beyond it (the drinking raptor, the overload flames) are offset by `MACHINE_SHIFT` in `main.js`. Without a machine corner a tall palm in a stone pot stands there instead.

**Depth lanes** (`layout.js` `planLanes`): five equally spaced reference lines from the wall to the front row, computed from the floor's depth (at 320 px: y = 209, 229, 250, 270, 290). 1 wall-side objects; 2 rear desks, couch, machines; 3 the walking corridor, which no solid footprint may reach into (bases are clamped from the real footprint depths in `layout.js` `DEPTH`); 4 social (the grill, only where it finds no room by the wall); 5 front desks. On a shallow floor lane 1 moves nearer the wall so the lanes still span 40 sprite px. Everything behind the corridor has a footprint that reaches back to the wall, so nobody squeezes through behind it. They are references, not tracks: walkers move freely over the whole floor, diagonals included.

**On the wall** (all flat front views):
- a log beam along the ceiling with ivy hanging from it;
- plank shelves of bark books, scrolls, potions and candles, one above each desk;
- cave-painting banners (a hand print, a spiral sun), one per picture slot;
- rock windows;
- torches between the desks;
- an "AYIN ELEMANI" (employee of the month) portrait of the agent with the most turns, with the pterodactyl's bone cage-nest beside it;
- a clock;
- a slate whiteboard counting ÇALIŞAN / BİTEN / BEKLEYEN / MOLADA / UYUYAN (working / done / blocked / idle / napping);
- the alarm bird: a little red dino-bird in a bone cage left of the portrait, with a stone tag counting the days without an incident;
- a tally stone and cave paintings.

**Top left:** leather buttons `💬 #ofis`, `🐢` (reduced motion), the time of day (`saat` / `sabah` / `gündüz` / `gün batımı` / `gece`), the light quality (`düşük` / `dengeli` / `yüksek`), `🍖 şölen` (a feast on demand), `🐞` (developer view), and, when the desks are paged, `◀ masa n/m ▶`.

All furniture and props are drawn in one fixed three-quarter top-down view, with light from the upper left. Desks, rugs, the couch and the machines stand with their front edge parallel to the back wall. Characters are side or three-quarter views. One sprite pixel is 2 screen px (1 px when the strip is under 210 px tall, or narrower than the scene's minimum at 2 px: `minWidth`, 420 px).

With no agents, a parchment sign reads "Henüz kimse yok. Bir ajan başlat, gelsin." ("Nobody here yet. Start an agent and they'll come in.").

## How it behaves

**Agents** (from `agents()`, every render):

| Status | At the desk |
|---|---|
| working | Seated in side view on the stool, typing. The monitor shows moving code bars; nameplate dot `#3d8be0`. After 30 min of continuous work, sweat drops appear. |
| blocked | Stands with a hand up; red `!` on the monitor and a pulsing red `!` bubble; dot `#e05252`. Smoke signals rise from the grill in puffs of three, faster with three or more waiting. The alarm bird wakes and screams in its cage ("KİİİK!", tag "ALARM!"). After 5 min: the room pulses red, "HELP!!", bouncing, and the bird panics (harder swinging, a red glow). |
| done | Stands cheering in falling confetti, a green `✓`; dot `#58c26b`. Three finishes within 5 min start an 8-min feast: everyone gathers round the grill and eats. |
| idle | Walks to the water jar and chats in a full ring around it (rotating parchment bubbles, drinking); dot `#9aa0aa`. After 10 min idle: takes one of the two couch seats (on the cushion) and naps, with small z's beside the head. Typing is only ever drawn at one's own desk. |
| unknown | Herdr reports four statuses; a pane that runs an agent program and reports none is "unknown" (`unknownAgents()` from `panes()`). Stands at the desk holding a conch "phone" up for signal, an amber pulsing `?` bubble; dot `#d9a441`; the whiteboard gains a `BELİRSİZ n` row. |

- **Characters:** an agent's program picks its character when that one is free (`claude`→Patron, a second one→Şef, `codex`→Kodcu, `opencode`→Yerli, `antigravity`→Kaya, `gemini`→Çakıl). Each wears a stone-age joke about its job: Patron a red tie, a lanyard with a stone badge and a seashell earpiece (middle manager); Şef a wolf-pelt hoodie and a wooden duck on the belt (rubber-duck debugging); Kodcu conch headphones and a bone-key keyboard on her back; Yerli a rack of firefly jars on her back (self-hosting); Kaya a boulder floating on a string like a balloon (antigravity); Çakıl twin braids, twin shells and a starry shawl (Gemini); the courier a turtle-shell helmet and a cube delivery basket. No text, no logos, no existing characters.
- **Arriving and leaving:** new agents (on this computer or on an ssh machine; the nameplate then names the machine) walk in through the door and take the lowest free desk; desks never swap. Closed agents carry a box out through the door.
- **Sub-agents** sit as small interns in front of their parent's desk (up to 3 shown, then `+N`). When they finish they bow in a graduation cap and hop out.

**Walking:**
- Everyone walks on an A* grid around furniture and around each other; nobody walks through anybody. Speeds are in sprite px per ms times S (people 0.042, dino 0.0219, calf 0.0167, tortoise 0.0107, toddler 0.0096): exactly what the planted foot travels back per ms in each walk cycle, so feet stay put on the floor at any zoom. Change a cycle's frame time or stride and its speed has to follow. People alternate both legs over 8 frames; the four-legged ones lift one foot after the other (hind, front, other hind, other front) over 10. Walks use four directions (side, away from you, towards you), and draw order follows the feet.
- When the strip is resized, everyone reappears at their place in the new room.

**The cast and the scenes:**
- **Grill:**
  - Raw meat cooks in 4 min.
  - Eaten during a feast or as an idle snack, it goes full → half → a little → bones.
  - Left uneaten for 25 min, it chars, then catches fire.
  - The mammoth calf fills its trunk at the jar (60 of the fire's 100 HP per trip) and sprays the fire out.
  - The courier boy drags a fresh leg in through the door and takes the burnt one away.
- **Bird:** the pterodactyl sits in its cage-nest beside the portrait and flies a lap of the room now and then (and when clicked). If the mammoth sprays it, it flees through a window and stays away until the next day.
- **Baby dino:** naps on empty desks (hopping along the desk tops) or curled up in its own nest beside the stone tower. If it licks the sitting toddler, she cries and Çakıl carries her out.
- **Double-click the dino:** if it is asleep, it wakes up. If the toddler is about, it runs to her and the licking scene follows by itself. If she isn't, it goes from wherever it is (a desk, the floor) to its nest and sleeps there for 3 min.
- **Tortoise:** comes out of its hut when something is spilled (crumbs, a bone, the puddle after a fire) and sweeps it, from the nearest open floor when the mess lies under furniture; then goes home.
- **Rock-paper-scissors** (`rps.js`): a minute after load, then every 4–8 min, the two longest-idle people at the jar face each other in front of it. A count, both show a hand (🪨 📄 ✂️), a tie is replayed (a coin toss after three). The loser sulks to the couch, gets a sitter up and takes their seat; the one who got up plays the winner (nobody on the couch: the loser lies down, the next bystander plays). Two wins end it (🏆). A party, the pizza or a player going back to work ends it too. The lines go to `#ofis`.
- **🍖 şölen** (`feast.js`): a fresh cooked roast goes on the grill; every agent (any status) leaves their desk for a ring round the grill, and every cast member without an agent walks in through the door as a guest. Once everyone is there (or after 10 s) they eat, a bite every 4 s, down to the bones; then the guests leave through the door and the agents go back. If Çakıl is a guest and the toddler has gone home today, Çakıl carries her in, puts her down by the grill, and on leaving picks her up (she stays put) and carries her out.
- **Taking a seat from someone** (rock-paper-scissors, or any swap): the newcomer waits beside the seat, the sitter wakes and gets up on the couch (hand raised), steps off to the other side, and only then does the newcomer sit down. Nobody sits on a seat anybody is still physically on.
- **Double-click the mammoth calf:** if the bird is flying, the calf fills its trunk at the jar and soaks it; the bird flees through a window. The water jet: the stream shoots out of the trunk, a tapering body with a travelling ripple that breaks up into pixel drops (some falling away), a splash crown, rings and mist where it lands, steam over a fire.

**Clicks and hovers:**
- Click a person or their desk: focus their pane (`pane.focus`).
- Click an intern: peek at its terminal (`terminal.peek`).
- Hover a person: a thought cloud shows what they are working on (tab title, else tab name, else program).
- Click any living thing: it plays one of five little scenes at random, never the same twice in a row (`pokes.js`): a line in `#ofis`, a bubble, a body move and an effect.
- `💬 #ofis` opens the read-only chat window (mod `stoneage-irc`, 560×300, mIRC look, nick list `@%+` first). A red dot marks unseen lines.
- `🐢` switches reduced motion on or off (shared `stoneage.reducedMotion`). While it is on: decorative loops rest, text cycles show their first entry, animated `.webp` sprites draw their first frame (`assets/still/`, made by `art-src/stills.sh`), outdoor life and the bird's random lap are not scheduled. Walking continues. The policy is `motion.js`; nothing patches gpui-kit.
- The time button: the scene time — by the clock, or pinned to morning (07:00), day (12:00), sunset (18:15) or night (22:00) (shared `stoneage.timeMode`). It sets the light and the part of the day (`daypart.js`: morning 05:30–10, day 10–17, sunset 17–20, night 20–05:30). On entering a part (also by the button, never just by opening the office) its routines run once: morning — the bird's dawn call and a lap, the dino out of its nest and stretching, crumbs for the tortoise's morning sweep; sunset — an evening bite at the grill (or the courier is sent for meat); night — the dino to its nest. Always on: arrivals yawn in the morning, jar chat lines by part, couch naps after 10 min by day, 4 at sunset, 1 at night, no random bird laps at night, fireflies in the windows at night. A new scene day (entering the morning, or evening / night → day) brings back the bird that fled and the toddler who went home. The wall clock and TAMGA's backup check stay on real time. The quality button: `low` (no flicker, no moonlight shafts, no outdoor life), `balanced`, `high` (shared `stoneage.quality`).

**Time of day:**
- Light is interpolated minute by minute: night → dawn (06:30) → day (08:00–16:30) → golden hour (18:00) → dusk (19:30) → night (21:00).
- Torches burn only while the room is dark enough (by the clock, roughly before 07:20 and after 17:40). Lit, they throw flickering warm pools on the wall and floor. By day they hang unlit with charred tips, and so does the torch beside the door.
- The grill and the kiln mouth glow; the kiln glows brighter under load. By day, the windows cast slanted shafts and floor patches.
- At night, busy screens glow.
- Labels and plates are drawn above the light layer, so they stay readable at night.

**Windows:**
- Every window shows the part of one continuous landscape (`art-src/world.png` → `w-window-<k>.webp`, lossless) that lies behind its place on the wall: cliffs with caves and standing stones, mammoths, a lake, a smoking volcano, a fern forest, snowy peaks.
- Two small runners chase each other across all the windows on one ground line.
- The lake creature lifts its head for ~4 s every 150 s. By day, a pterosaur flock glides near the volcano. Both are shown only in the one window nearest to them.
- At night the windows show darkened versions of the views.

**Machine corner** (optional, see Watch out): each machine acts out its real state, read every 30 s.
- Without the probe: the machines added to Herdr (`machines()`, ssh) take the three sprites in order, named after them. `ready` → active while any terminal runs there, else idle; `loading` → unknown; `unavailable` → offline. The tablet reads "n terminal"; the card says connected or not and counts agents and shells. With the probe, a Herdr machine of the same name adds those two lines to its card.
- **Classroom** (only while machines are added to Herdr): one column of desks under each machine, two rows of up to three in front of the machine zone, front row first, the back row 15 sprite px behind it and a step to the right (it may reach into the corridor there: nobody passes the room's right end). Each column is drawn in its machine's style (`t-class-<machine>` and `t-classstool-<machine>`, cut by `art-src/classdesks.py` from generated art: timber for the raptor, sandstone with a gold sun for the kiln, rosy stone with tusks and a seal for the tablet archive), shifted by `CLASS_X`. On each desk stands an obsidian seeing mirror instead of a laptop. Each plain shell on a Herdr machine (a terminal there that is not an agent) sits under its own machine's column first, else at the lowest free desk, never swapped, with a cast member not yet in the class: they walk in through the door, sit at the desk on its stool and type (`typeside-l`); while someone sits there the mirror wakes (`t-class-<machine>-on`, 8 frames, runes in the machine's colour running down the glass, glowing at night via `MIRRORS`); a click peeks at the terminal; when the shell closes they walk out and the mirror sleeps black again. Empty desks show their stool; more shells than desks: `+n`. Agents on those machines sit at the big desks. While the machines are on, the hanging roots at the top right rise so the tablet archive's owl stays visible.
- GPU machines: idle / active / high load (GPU ≥ 80 % or VRAM ≥ 90 %) / warning (VRAM ≥ 97 %) / offline (greyed) / unknown (half-faded, "bilinmiyor").
- TAMGA: backup running / OK / failed / unknown.
- The caption tablet shows the reading in the state colour, with one pip per loaded model.
- Unknown values are never shown as 0.
- Heat (`telemetry.js` `heatState`, from the hotter of `gpuTemp`/`cpuTemp`): heat waves from 70 °C, a fever from 85 °C, cool-down puffs for 90 s after a drop of 8 °C or more. Drawn above the light layer so they show at night.
- Click a machine for its card (`machinecard.js`, closes after 2 min): loaded models with their memory, memory, temperatures, last backup, and bar graphs of the last 30 minutes (kept in `localStorage` `office.pulseHist`). TAMGA's card also shows the latest morning check.
- Lab events (`labevents.js`) drop into `#ofis` as green or red notices: a machine down (after two missed probes) or back (with how long it was gone), fever / cooled down, backup warning / OK again, new bot pull requests. The first probe after a start says nothing.

**Agents and Orca:**
- When an agent turns blocked, a macOS notification names it (`osascript`, at most once a minute per agent). 🔔 / 🔕 switches it (shared `stoneage.notify`).
- While anyone waits, a "bekliyor" button in the top bar shows how many and jumps to the first one's pane (`pane.focus`); clicking a blocked coworker does the same.
- The tally stone opens today's scorecard (`scorecard.js`): per agent, time working, waiting and idle, and tasks finished. Kept in `localStorage` `office.scorecard`, saved at most every 30 s.
- The Orca button lists the latest Orca jobs, newest first (`orcacard.js`): state, the task's title from its brief and the worker's last words.
- Morning check (`morning.js`): every 10 min the office reads the latest run of an Orca automation whose name matches /sabah kontrol/ and shows its time, summary lines or error on TAMGA's card; a new run posts a notice in `#ofis`. An `Error:` line in the output counts as failed, even when Orca says "completed".

**Seasons:** decorations for New Year, Halloween and Valentine's.

## Built from

- **Layout** `layouts/stoneage.json`: the node tree above. It uses the shipped mods `workspace-chrome`, `spaces`, `tabs`, `pane`, `files`, `changes` and `workspace-status`, plus the two mods here.
- **Mod `stoneage`** (`mod.json`: `{ "place": "none", "title": "Tas Devri Ofisi" }`):
  - `main.js`: the scene. Seats agents by address; tracks status times; computes the geometry (`geometry()`, zones, desks `D2 = {unit 52, deskX 1, w 35, h 46, surface 20, seat 37, stool 44.5, lift 3, span 51, screens}`, where `screens` holds the middle and half width of each desk's slanted screen); runs walkers, grill, bird, critters, toddler, courier, Orca visitors and the machine corner; `render()`.
  - `layout.js`: `planZones` / `minWidth`, the constraint zone layout (pure, tested).
  - `nav.js`: `Floor`, an A* depth grid with inflated footprints and a seat way-in corridor. Walks are checked exactly in space and time against everyone walking (`sweep`: no sampling) and standing; paths collapse to corners before smoothing; `reached()` is the one arrival test (an alternative spot is not arrival); a per-frame planning budget in steps and milliseconds of planning time, with failures labelled `busy` / `occupied` / `nopath` / `blocked` (the 🐞 view shows them beside anyone who waits). The search leans towards its goal (`EAGER`), so a walk across the room looks at ~300 cells. Goals that fall inside furniture move to open floor (`standAt`), except real seats; walkers re-plan when furniture appears in their way (`crossesFurniture`).
  - `seats.js`: seat reservations (claimed before setting off, one per walker).
  - `depth.js`: stable ground-depth draw order and the moment a walker crosses another thing's depth.
  - `light.js` + `daylight.js`: the only light code. `backLight` (window shafts, dust motes, moonlight, the strip's dark ends) behind people; `lightLayer` (AO, veil, moonlit views, torches, fire, monitor glow) above them. `daylight.js` is the pure time-of-day table.
  - `motion.js`: the animation policy (`loop`, `frames`, reduced motion).
  - `rps.js`: rock-paper-scissors rules. `feast.js`: the feast button (guests, ring, phases). `irclog.js`: the `#ofis` log with sequence numbers (unread = newer than the last line read).
  - `ui.js`: design tokens; wood plank, stone tablet, parchment bubble, leather button; contact shadow.
  - `telemetry.js`: probe JSON → per-machine state, and the heat state.
  - `machinecard.js`, `labevents.js`, `orcacard.js`, `scorecard.js`, `morning.js`: pure helpers for the machine cards, lab notices, the Orca list, the daily scorecard and the morning check.
  - `strings.js`: UI text (tr; en kept beside it).
  - `talk.js`: `#ofis` cast and lines.
  - `pokes.js`: click scenes.
  - `decor.js`: wall pieces and the windows with their runners.
  - `art.js`: sprite access and scale.
  - `sprites.js`: generated sprite sizes, `ANIM` anchors and `LIVE` (animated `.webp`) list.
  - `windows.js`: generated slice positions in the world image.
  - `assets/`: built sprites, 4 file px per sprite px.
- **Mod `stoneage-irc`** (`mod.json` `{ "place": "none" }`): the read-only chat window. It reads `shared("stoneage.irc")` and its only action is closing.
- **Herdr functions:**
  - data: `agents`, `terminals` (sub-agent parents), `spaces`, `panes`;
  - actions: `setAgentOrder`, `run("pane.focus" | "terminal.peek")`, `openOverlay`;
  - state and timing: `shared` / `setShared` (`stoneage.irc`, `stoneage.birdGone`, `stoneage.babyGone`, `stoneage.reducedMotion`, `stoneage.timeMode`, `space.icons`, `space.colors`), `checking()` (no timers or probes under `herdr-app check`);
  - external: `exec`, `home`.
- **Views:** `View`, `div`, `image`, `PathBuilder`, `Background` (for linear-gradient light) from `gpui-kit`.
- **Art:** all original, generated for this office.
  - The pipeline is in the repo's top-level `art-src/` (the installed mod carries only what it draws, about 13 MB, and its node tests); it builds into the installed mod (`STONEAGE_MOD` or `HERDR_APP_HOME` picks another). `build.py` for characters, `cast_cut.py` to cut their pose sheets (drink, eat, help, cheer, no signal, nap) into loops, `typeside.py` for the seated typing loop, `build_props.py` for props and animals, `build_windows.py` for the windows, `apply_sizes.py` to write `sprites.js`.
  - `pixfix.py` gives every sprite the same pixel grid (2 file px per grid pixel) and a shared 96-colour palette, with hard alpha. The kiln uses `palette-fire.png` (made on first use): the same palette with warm flame yellows in place of its lime.
  - Walk cycles: `walk_guide.py` draws pose guides for an image generator, `walksheet.py` cuts the generated 4 × 2 sheets into loops on one ground line. The side walks of the dino, calf, tortoise and toddler are put together by `quadwalk.py` from three drawn parts (body without legs, hind leg, front leg); it prints the matching walking speeds.
  - `dehalo.sh` removes leftover background around generated frames.
  - `door_day.sh` makes the daytime doors (`door-day`, `door-open-day`) from the built door sprites: it mirrors the left pillar over the torch side and hangs the unlit torch (`w-torch-off`) there. Re-run it after rebuilding the doors or the torch.
  - `ART-DIRECTION.md` holds the style rules and prompt prefix.
  - `hearth.sh` lights the fireplace beside the door: the grill's own flames inside the drawn stones (front parallel to the back wall, like the kiln), over a flickering glow.
  - `deskscreen.py` finds the dark glass on each built desk and paints the slanted screen pictures on it (`desk-ang-<a|b>-<code|alert|done|rest>`: running code, red `!`, green tick, sleeping screen). Run it after `build_props.py`, then `apply_sizes.py`, `mirror_props.sh` and `stills.sh`; it prints the `screens` numbers for `main.js`.
  - `typeside.py` makes the seated typing loops from one drawn side-view pose per person (`typing/<who>.png`, not in this repo): the forearms hinge at the elbow on the sprite's own pixel grid and strike the keys in turns, the head nods now and then.
  - `mirror_props.sh` makes the mirrored copies of the desks, stools and rugs (the scene uses the stool's); `stills.sh` the first-frame stills for reduced motion.
  - The raw source art is not included: rebuild it with your own generator, or use the built `assets/`.
- **Tests and QA** (tests in `mods/stoneage/art-src/`, run from the mod folder; QA scripts in the top-level `art-src/`): `node art-src/test-<layout|lanes|nav|crowd|seats|depth|light|daypart|motion|rps|feast|irclog|heat|card|labevents|orcacard|scorecard|morning>.mjs` (`crowd`: 6, 12 and 24 people walking at once), no gpui needed. `qa-layout.sh`, `qa-atmos.sh`, `qa-shot.sh`, `qa-matrix.sh` patch the installed `main.js` for a moment to take screenshots; `qa-guard.sh` restores it on any exit (Ctrl+C included) and recovers after a hard kill. `bench.py` times renders and plans in the live window (it must be visible: macOS does not draw a hidden window).

## Watch out

- **Programs it runs:**
  - Machine corner: every 30 s `exec("sh", ["<home>/SAKRU-AI-LAB/scripts/lab-pulse.sh"])`. That is the author's own lab script. Without it (or until it has once answered valid JSON) the corner is not drawn at all, and the social area takes its room. The choice is remembered in `localStorage` `office.machines`.
  - The computer the office runs on stands in the corner as well (a stone-slab laptop with a fox scribe: asleep when idle, typing when busy). It needs no lab script: `main.js` `LOCAL_PROBE` reads it every 30 s with one read-only `sh -c` (models loaded and installed in a local Ollama on `127.0.0.1:11434`, memory in use, CPU load); without Ollama it still shows the CPU load. Each machine's card lists what is in memory and what is installed as separate things.
  - To use the corner, point `PULSE` in `main.js` at your own script that prints one JSON line:
    `{"tulpar":{"up":true,"gpu":<0-100|-1>,"mem":<MiB|-1>,"memTotal":<MiB|-1>,"models":<n|-1>,"gpuTemp":<°C|-1>,"cpuTemp":<°C|-1>,"modelNames":[…],"modelMem":[<MiB>…],"lastBackup":"<time>"},"tengri":{…same…},"llama":<n>,"botPRs":<n>,"tamga":{"up":true,"backup":<bool>,"backups":"ok|warn|unknown"}}`.
    Missing records and `-1` values show as unknown, never as 0.
  - Orca visitors: every 30 s `exec("/usr/local/bin/orca", ["orchestration","worker-list","--environment","local","--json"])`, read-only. If Orca is absent, nothing happens.
  - Orca list (on click): `orchestration brief --dispatch <id>` and `orchestration worker-read --dispatch <id>`; morning check every 10 min: `automations list` and `automations runs --id <id> --limit 1`. All read-only, all in `cx.spawn` (a click's `cx` is no longer valid after an await).
  - Approval alarm: `osascript -e 'display notification …'`.
- **Network:** none by default. `WEATHER = true` in `main.js` sends your IP to ipapi.co and asks Open-Meteo for the weather.
- **Rendering rules:**
  - Never call `cx.notify()` during render; schedule a redraw with `wakeAt(key, time, cx)`, which keeps one live timer per key.
  - gpui `loop` is a round trip with a period of at least 100 ms, so it can't move things one way. One-way travel (bird laps, runners) is a new element per pass with a linear `transition`.
  - Keep render fast; it measured 2.2–2.8 ms on average here (4–24 desks). Geometry and the collision grid are cached by their inputs.
  - A plan cut short by time is "busy", not "no way": that walker gets more planning time on its next tries (up to 40 ms), and only repeated cuts count as a failure. The extra time is shared by all walkers in a render (`Floor.frame`, 26 ms): Herdr cuts a render off at about 60 ms ("interrupted") and the scene would stand still.
  - Herdr's script engine runs this code far slower than node (a walk across the room plans in 7–10 ms in the app, 0.2 ms in node). Set time budgets from in-app measurements; a budget tuned in node starves every long walk.
  - Lay out nothing until `on_size_change` has reported the strip's real size. Laying out for a default size first puts people on the wall for a frame.
  - The bird's nest is placed from the portrait's wall slot, which is only known after the wall is drawn. When that slot moves, redraw once.
  - A double-click arrives as `on_click` with `click_count` 2, after a first `click_count` 1 click.
- **Pixels:** keep the sprite scale whole (S = 1 or 2). Fractional scales resample the 4× files into soft or uneven pixels, and gpui `image()` has no nearest-neighbour switch.
- **Light:** sprites can't be relit. Light is translucent shapes and gradients laid over the scene, so keep it subtle.
- **Hard rule:** nobody overlaps. Use goal deconfliction, wait-and-retry, and animals moving out of a doorway after two waits. There is no straight-line fallback through people.
- **Language:** all character text is Turkish (`talk.js`, `pokes.js`). UI text is in `strings.js`, with `LANG = "tr"` (`en` is provided).
- **Sizes:** the strip works from 170 to 900 px tall and from about 240 px wide. From 420 px tall (and wide enough for the scene at that scale) it zooms to S = 4 (sprite files 1:2 on a 2x display). Under 210 px tall, or narrower than 420 px, the scale drops to S = 1: the status board becomes one line at the top right, and with a compact machine corner it carries the three machines' status dots. There are 4 desks minimum, more as agents join, paged when they do not fit.

## Done when

- `herdr-app check mods/stoneage` and `herdr-app check mods/stoneage-irc` pass, and `layout.switch stoneage` shows sidebar, tabs, the office strip, terminals and status bar.
- With no agents the parchment sign shows. Starting an agent makes a coworker walk in through the door and sit at the first free desk.
- Working types with code bars; blocked stands with `!` (and the alarm after 5 min); done cheers in confetti; idle walks to the jar and chats in a ring, then naps seated on the couch cushion after 10 min.
- Nobody walks through furniture or another person. Closing an agent sends them out with a box.
- The grill goes raw → cooked → eaten to bones, or charred → fire → mammoth sprays it out → courier swaps the meat.
- Clicking a living thing plays one of its five scenes. `💬 #ofis` opens the chat window; `🐢` stops the decorative loops.
- Double-clicking the dino sends it to the toddler (lick → cry → her mother carries her out) or, without her, to its nest.
- `☀️ gündüz` shows unlit torches and no torch light; `🌙 gece` lights them, with pools on the wall.
- The light changes with the hour (try 07:00, 12:00, 18:00, 22:00). The windows show one continuous landscape, and labels stay readable at night.
- Without a probe script the corner shows the machines added to Herdr (none added: no corner), and no errors appear in `herdr-app status`.
- Resizing the strip (`layout.resize office`) to 200 and 480 px keeps everyone on the floor and every label inside the strip.
- Idle people play rock-paper-scissors at the jar; the loser gets a sitter up from the couch (no overlap), two wins end the game.
- `🍖 şölen` brings every agent and the rest of the cast to the grill; they eat it to the bone and leave.
- `🐞` shows the five lanes, the corridor band, the collision footprints, the walking paths and the anchors; the corridor band holds no footprint.
- `node art-src/test-*.mjs` all pass.
