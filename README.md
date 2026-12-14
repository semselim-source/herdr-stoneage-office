# Taş Devri Ofisi — The Stone Age Office

*Your coding agents, as cave-dwelling coworkers.*

A pixel-art stone-age office for [Herdr](https://herdr.dev) runs across the top of the window, right above your real terminals.
Every agent you start walks in through the cave door and sits down at a stone desk. From then on, their real status decides what they do:

- **Working:** they type, and their monitor shows code bars.
- **Blocked:** they stand up and raise a hand.
- **Done:** they cheer in confetti.
- **Idle:** they wander off to chat around the water jar, and after a while they doze off on the fur couch.

![The office by day](screenshots/day.png)

## What happens in the cave

- **Real status, real time:** what you see is what your agents are doing. Three finished tasks in five minutes start a feast round the grill.
- **A grill with a life of its own:** meat cooks, gets eaten down to the bone, or burns if nobody comes. The mammoth calf, in a firefighter's helmet and neckerchief, runs to the water jar, fills its trunk and puts the fire out. Then a courier boy drags in a fresh leg through the door.
- **A full cast:** a pterodactyl in a bone cage-nest that flies laps of the room, a baby dino that naps on empty desks or in its nest, a tortoise that sweeps, and a toddler who should not be licked by the dino.
- **Click anything alive:** each creature and coworker has five little scenes. There is also a read-only `#ofis` chat full of Turkish office banter. No model writes it and no tokens are spent: everything is pre-written, and the office never types into a terminal.
- **Light that follows your clock:** minute by minute through dawn, day, golden hour, dusk and night. Hand-drawn torch flames flicker on the walls, the grill blazes, and sunlight slants in through the windows. A dim cave, a framed foreground of roots and ferns, a light haze and glowing mushrooms give the room depth.
- **One world outside:** every window looks out on the same prehistoric landscape: cliffs with caves, mammoths, a lake (keep an eye on it), a smoking volcano with pterosaurs circling, a fern forest. Two tiny runners chase each other from window to window.
- **An optional machine corner:** my own GPU servers stand against the back wall as a raptor on a treadmill wheel, a kiln and a tablet archive, and act out their real load. When a machine runs hot it gives off heat waves, with a fever above 85 °C, and puffs as it cools down. Click a machine for its card: loaded models, memory, temperature, last backup and bar graphs of the last 30 minutes. When a machine goes down or comes back, runs a fever or misses a backup, a line drops into `#ofis`. On your machine the corner shows **the machines you added to Herdr** (Settings → Machines, ssh): up to three, named after them, awake while connected and grey when not; and a **classroom** appears in front of the corner: two rows of school desks, where one person per plain shell open on those machines comes in through the door, sits down on a stool and types on a laptop (click one to peek at it; they leave when the shell closes). With your own probe script you get the full readings too (see [RECIPE.md](RECIPE.md)).
- **Time of day, your call:** the 🕐 button follows your clock, or pins the office to morning, day, sunset or night, and the office keeps that part of the day's routines: at dawn the pterodactyl calls and flies a lap, the dino gets up and stretches and the tortoise does a morning sweep, arrivals yawn; at sunset someone goes for an evening bite; at night the dino curls up in its nest, people nap sooner and fireflies blink in the windows. A new day brings back the bird that fled and the toddler who went home. By day the torches hang unlit; at dusk they flare up. A ⚙ button picks the light quality (low, balanced, high).
- **A cosy cave:** a log beam along the ceiling with ivy hanging from it, plank shelves of bark books, potions and candles, cave-painting banners and patterned rugs. The water jar stands where a window's daylight lands.
- **🍖 Feast on demand:** press the feast button and everyone comes to the grill: every agent leaves their desk, and every cast member without an agent walks in through the door as a guest. They eat the roast to the bone and go back. Çakıl brings the toddler along if she has gone home, puts her down by the grill and carries her out again.
- **🛸 Guests from the future:** press the guests button (or just wait) and a time portal opens by the wall. Out come the Yarıngiller, a family from a space age that never was: Roket the dad in hover boots, who has never tasted real meat; Nova the mum, with a jetpack and a camera; Piksel, nine, who races everyone in her hovering chair; Kozmo Dede, asleep on his flying disc; Cıvata the very polite robot butler; and Bip, who has three eyes. They look round, chat with your agents and go home through the portal. Press again to call them home early.
- **Rock-paper-scissors:** now and then two idle coworkers play taş-kağıt-makas at the water jar. The loser sulks off to the couch and gets someone up from it (they wake, stand up and step off before the loser sits down), and that one plays the winner. Two wins take the game.
- **Double-click the baby dino:** it wakes up and goes looking for the toddler (you know what happens next), or, if she has gone home, it trots off to its nest for a nap.
- **Double-click the mammoth calf:** if the pterodactyl is out flying, the calf fills its trunk and soaks it, and the bird flees through a window.
- **Kind to your eyes and CPU:** a 🐢 button stills every decorative animation (animated sprites show their first frame). Rendering takes about 2–3 ms. The scene fits strips from 170 to 900 px tall (and zooms in from 420 px) and from about 240 px wide; with many agents the desks are paged (◀ masa 1/2 ▶).
- **An alarm bird:** a little red dino-bird dozes in a bone cage beside the employee-of-the-month portrait. When an agent is blocked it wakes up screaming in its cage, and if nobody helps for five minutes it panics.
- **Never miss an approval:** when an agent starts waiting for you, macOS shows a notification (🔔 turns it off). A "waiting" button appears in the top bar and jumps to the first waiting agent's pane; clicking a coworker with a raised hand does the same.
- **Daily scorecard:** click the tally stone on the wall for today's work per agent: time spent working, waiting and idle, and tasks finished.
- **Orca at the office:** if you use Orca, its workers walk in as visitors, and an Orca button lists the latest jobs: what each was asked and the last thing it said. A daily Orca automation whose name contains "sabah kontrol" (morning check) shows its latest summary on the archive's card and in `#ofis`.
- **Solid underneath:** nobody walks through furniture or anybody else, seats are reserved before anyone sets off, and the draw order follows people as they walk past desks. The floor is laid out on five depth lanes with a clear walking corridor in the middle, and a 🐞 button shows them, with every footprint, path and anchor. Node tests cover the layout, paths, seats, depth, light, motion and the game (`mods/stoneage/art-src/test-*.mjs`).

| Golden hour | Night |
|---|---|
| ![Golden hour](screenshots/golden-hour.png) | ![Night](screenshots/night.png) |

![Guests from the future](screenshots/guests.png)

| The desks | The couch, the grill and the water jar | The machine corner and the classroom at night |
|---|---|---|
| ![Desks](screenshots/desks.png) | ![Social corner](screenshots/social.png) | ![Machines and classroom](screenshots/machines-night.png) |

## Install

One command (one ~13 MB download, then a copy and `herdr-app check`, under a minute):

```
curl -fsSL https://raw.githubusercontent.com/semselim-source/herdr-stoneage-office/main/install.sh | sh
```

Or from a clone: `git clone --depth 1 https://github.com/semselim-source/herdr-stoneage-office && sh herdr-stoneage-office/install.sh`. Or tell your agent: *"Run install.sh from github.com/semselim-source/herdr-stoneage-office"* (one step, not one file at a time).

It copies `layouts/stoneage.json` and the two mods (`stoneage`, `stoneage-irc`) into your Herdr home (mods already there go to `backups/` first) and checks them. Then pick **stoneage** in Settings or run `layout.switch stoneage`. Your own layout stays as it was. Run the same command again to update.

**Bigger or smaller:** drag the line under the office. From about 420 px tall the whole scene zooms to twice the size (sharp, whole pixels); under 210 px it drops to half.

**Agents on other machines** (ssh machines added in Herdr) sit at desks like local ones; their nameplate shows the machine's name.

**What it runs:** nothing reaches the network by default. Two features call local programs, and only if those programs exist on your machine:

- The machine corner runs a probe script every 30 s.
- The Orca parts run read-only `orca` commands (`orchestration worker-list`, `brief`, `worker-read`, `automations list` / `runs`).
- The approval alarm runs `osascript` to show a macOS notification (🔔 turns it off).

Both are described in [RECIPE.md](RECIPE.md).

## Build it yourself

[RECIPE.md](RECIPE.md) is the full brief: another agent can rebuild the office from an empty folder with it. The art pipeline (one pixel grid, one palette, three-quarter view, upper-left light) is in `mods/stoneage/art-src/`, together with its [art direction](mods/stoneage/art-src/ART-DIRECTION.md).

## Credits

Designed and directed by [@semselim-source](https://github.com/semselim-source), and built together with Claude Code.
All characters, props and landscapes are original and were made for this office. The images were generated with an image model, then refined through the project's own pixel-art pipeline. It is not based on any existing show or game.

---

**Türkçe:** Ajanların taş devrinden bir ofiste çalışıyor. Çalışan yazıyor, takılan el kaldırıyor, biten konfetiyle sevinçten zıplıyor, boşta kalan su testisinin başında sohbet edip kanepede uyukluyor. Mangal yanar, yavru mamut söndürür, kurye taze et getirir. Kolay gelsin! 🦴
