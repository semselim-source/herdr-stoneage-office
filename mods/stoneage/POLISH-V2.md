# Taş Devri Ofisi — AAA pixel art polish pass v2: audit and plan

Started 2026-12-11 (Asia/Dubai). Brief: owner's "SAKRU — AAA PIXEL ART POLISH PASS V2".
Before shots: noon / 18:00 / 22:00, same window, strip 320 px (`art-src/qa-shot.sh <hour> <out.png>`).

Legend: **V** verified in code or on screen · **A** assumption · **U** unknown / not testable here.

## 1. Audit

### Rendering and space
| # | Finding | Status |
|---|---|---|
| R1 | Props redrawn to one 3/4 camera, one front direction (lower-left) and one pixel grid/palette (pixfix.py). Wall decor and windows are flat front views, which is right for a wall. | V |
| R2 | Sprite scale `S` = P/2 with P ∈ {3,4,6} → S 1.5/2/3. Files are 4 px per sprite px, so on a 2× display S=2 maps 4 file px → 4 device px (exact), but S=1.5 (strip < 210 px) → 3 device px and S=3 (≥ 330 px) → 6: both resample → soft or uneven pixels. gpui-kit has no nearest-neighbour switch for `image()`. | V |
| R3 | Positions are fractional (centres, `* 0.3` etc.); still sprites can land on half device pixels → shimmer when they move. | V |
| R4 | Depth: one Y sort for floor items (feet line); desks/chairs/couch/people already interleave correctly. Wall items are not sorted (fine). | V |
| R5 | Contact shadows: `groundShadows` under footprints + `walkerBox` ellipse for walkers; sizes and opacities are hand-set per type, not one token. Seated people and critters at rest have none. | V |
| R6 | Overlaps: TAMGA (front) covers the feet of TULPAR/TENGRI; the mammoth can stand inside TAMGA's base. | V |
| R7 | Viewport: front-row nameplates and TAMGA's caption are cut by the strip's bottom edge at 320 px. | V |

### Lighting
| # | Finding | Status |
|---|---|---|
| L1 | Time of day is 3 hard steps (day, 18–20 nothing, ≥20 one flat purple veil at 42 %). Sunset looks like noon except the window sky. | V |
| L2 | Torches, the kiln and the grill fire emit no light: no pool on wall/floor, no flicker. | V |
| L3 | Windows: no daylight shafts or light on the floor. | V |
| L4 | No ambient occlusion where wall meets floor and under furniture beyond a thin lip. | V |
| L5 | Engine limits: gpui-kit offers solid fills, `linear_gradient`, opacity, rounded rects, `loop`/`transition` on opacity/position; no radial gradient, no blend modes, no per-sprite tint. Light must be built from stacked translucent shapes; sprites cannot be relit, only veiled. | V |

### Environment
| # | Finding | Status |
|---|---|---|
| E1 | Wall and floor tiles are high-contrast and busy; they compete with characters (weak figure/ground separation). | V |
| E2 | The 8 windows are slices of one desert panorama: they read as the same view. | V |
| E3 | Wall→floor transition is a flat 3 px band: no ledge, no depth. | V |
| E4 | Negative space is fair in the desk zone; the social and machine corners are crowded. | V |

### Layout
| # | Finding | Status |
|---|---|---|
| O1 | Zones (entrance 10 / agents 45 / social 30 / machines 15) read clearly. | V |
| O2 | Each agent has a desk, mug, nameplate with space colour; workstations are not otherwise personalised. | V |
| O3 | Machine corner: three machines packed into 15 %, TAMGA in front of the other two. | V |
| O4 | Paths: A*, reservations, no-overlap rule; Codex review (2026-12-11) lists 12 edge cases (stuck departures, toddler scene with a closed mother, timers, simultaneous arrivals …). | V |

### UI
| # | Finding | Status |
|---|---|---|
| U1 | Generic modern UI: white pill nameplates, dark rounded machine captions, white speech bubbles, plain `💬 #ofis` button, grey whiteboard text; "EMPLOYEE OF THE MONTH" in English. | V |
| U2 | Colours, sizes and fonts are literals spread over main.js/decor.js; strings are inline Turkish/English mixes. No central tokens or string table. | V |
| U3 | System info and dialogue look alike (both light rounded boxes). | V |
| U4 | Clipped labels at the bottom edge (R7); captions over neighbours fixed earlier today. | V |

### Living infrastructure (telemetry)
Probe `SAKRU-AI-LAB/scripts/lab-pulse.sh` returns per node: `up`, `gpu` %, `mem`/`memTotal` MiB, `gpuTemp`/`cpuTemp` °C (2026-12-12; -1 when unreadable), `models`; `llama`; TAMGA `up`, `backup` (03:30–04:00 window), `backups` ok/warn/unknown; `botPRs`.
| # | Finding | Status |
|---|---|---|
| T1 | A partial probe JSON (e.g. missing `tulpar`) throws in `machines()` every render (Codex review #1). | V (code) |
| T2 | Unknown is shown as `…` only when the whole probe is missing; per-field −1 values print as 0 %. | V |
| T3 | No temperature in the probe → temperature-driven fire/cooling cannot be shown truthfully. Adding `temperature.gpu` to the nvidia-smi query is a lab-repo change (needs a plan + owner approval). | V |
| T4 | No storage capacity for TAMGA in the probe → storage gauge must say "unknown" until the probe has it. | V |
| T5 | VRAM use is available (`mem/memTotal`) → a real "high load / warning" state is possible now. | V |
| T6 | Agent states from Herdr: working, blocked, done, idle (+ walking, chatting, napping derived). "Thinking" and "error" are not reported by Herdr → not shown (no fabrication). | V |

### Engineering
| # | Finding | Status |
|---|---|---|
| G1 | No OS reduced-motion flag reachable from gpui-kit. | V |
| G2 | Render budget rules already in place (A* budget, wakeAt, loop ≥100 ms). Element count will grow with lights; must be measured. | V |
| G3 | Display scaling: only this Mac's 2× display is available; 1×/1.5× not testable here. | U |

## 2. Prioritised plan (each step: change → `herdr-app check` → screenshots → note here)

**P0 — correctness first (no visible style change)**
1. Telemetry ingestion: validate each machine record; missing/−1 fields → explicit "bilinmiyor/unknown" state with its own look (T1, T2).
2. Keep everything inside the strip: nameplates and captions never below the bottom edge (R7, U4).
3. Codex review fixes that can freeze a scene: stuck departure (#3), toddler scene with closed mother (#7), duplicate wakes (#4).

**P1 — rendering consistency**
4. Integer pixel scale: S ∈ {1, 2} (and 3 only on 1× screens), positions snapped to device px (R2, R3).
5. One contact-shadow token (size ∝ footprint, one opacity) for furniture, walkers, seated people, critters (R5).
6. Machine corner: three machines side by side on one baseline, no overlap; critters kept out of footprints (R6, O3).

**P2 — lighting**
7. Continuous day cycle: sky and room veil interpolated by minute: dawn, day, golden hour, dusk, night (L1).
8. Light sources: torch pools on wall and floor with gentle flicker; kiln and grill glow; screen glow kept; lamp (L2).
9. Window daylight: soft shafts and floor patches by day, warm at sunset, moonlight at night (L3).
10. Ambient occlusion: darker band under the wall ledge and soft dark pads under furniture (L4).

**P3 — environment**
11. Lower tile contrast and saturation at build time, keep detail (E1).
12. Rock ledge between wall and floor (depth), small colour variation patches (E3).
13. Eight distinct window views (desert, lake, volcano, forest, snowy peaks, sea cliffs, savanna, waterfall), day+night (E2).

**P4 — prehistoric UI**
14. `ui.js` design tokens (palette, type sizes, status colours) + `strings.js` (tr default, en) (U2).
15. Components: wooden nameplate plank, stone caption tablets for machines (system info), parchment speech bubbles (dialogue), bone-and-leather `#ofis` button, slate whiteboard (U1, U3).

**P5 — living infrastructure**
16. Machine states: idle / active / high-load (GPU ≥ 80 % or VRAM ≥ 90 %) / warning / offline / unknown; model tokens (one stone per loaded model) (T5).
17. TAMGA: backup running / OK / failed / unknown; storage gauge shows "unknown" (T4).
18. Temperature (T3): **needs owner approval** for the lab-pulse change; until then not shown.

**P6 — engineering**
19. Reduced motion: a manual switch (`#ofis` window → "Hareketi azalt"), stored in shared state; loops and flicker stop, walks stay (G1).
20. Measure element count and render time before/after (G2).

**P7 — QA**: strip 200 / 320 / 480 px, two window widths; checklist from the brief; before/after shots.

## 3. Log
- 2026-12-11: audit written; before shots taken.
- 2026-12-11 13:21 (Asia/Dubai): P0–P7 implemented and checked (`herdr-app check` passes, `herdr-app status` no errors after each step).
  Before/after sheet: `art-src/qa/polish-v2-before-after.png` (noon / 18:00 / 22:00, before above after).

| Step | Change | Files |
|---|---|---|
| P0.1 | `telemetry.js` reads each machine on its own; missing record or -1 field → `unknown` (never 0 %); states idle/active/high/warning/offline/unknown, TAMGA ok/running/failed/unknown. Unit-checked with null, partial, -1 and real records. | telemetry.js, main.js |
| P0.2 | Front row 8 px higher (`floorY = H - 30`): nameplates clear of the strip edge. | main.js |
| P0.3 | Codex review: #3 and #7 were already fixed; added a 60 s end to the toddler's cry phase; `wakeAt` keeps one live timer per key and stale timers no longer redraw (#4); strip resize re-places everyone (#9, a calf was left on the wall). | main.js |
| P1.4 | Whole-number sprite scale S ∈ (1, 2) (was 1.5/2/3); sprite positions snapped to whole px. | main.js, art.js |
| P1.5 | One contact-shadow token (`U.contactShadow`) for furniture, machines and walkers. | ui.js, main.js |
| P1.6 | Machines side by side on one baseline (zone 18 %, social 27 %), captions above, no overlap. | main.js |
| P2 | `light.js`: minute-by-minute day cycle (night, dawn, day, golden hour, dusk); torch pools on wall and floor with flicker; grill and kiln fire glow (kiln by load); window light shafts and floor patches; ambient occlusion at the wall's foot. Old stepped sky/veil removed. | light.js, main.js |
| P3 | Wall/floor tiles: lower contrast and saturation (originals in `art-src/old-bg/`); faint rock colour patches; lit rock ledge; 8 distinct window views (desert, lake, volcano, fern forest, glacier, sea cliffs, savanna, waterfall), day + night, on the sprite grid (`art-src/views/`, old windows in `art-src/old-windows/`). | assets, build_windows.py, main.js |
| P4 | `ui.js` tokens (colour, status, level, type) and pieces: wooden nameplate plank, stone tablet captions with state dot and model pips, parchment speech bubbles, leather buttons; `strings.js` (tr default, en). Labels drawn above the light layer (readable at night). Nappers' z's no longer cover the whiteboard. "EMPLOYEE OF THE MONTH" → "AYIN ELEMANI". | ui.js, strings.js, main.js, decor.js |
| P5 | Machine visuals follow the real states; one pip per loaded model; unknown = half-faded + "bilinmiyor", offline = greyed + "kapalı". | main.js, ui.js |
| P6 | 🐢 button: reduced motion (shared `stoneage.reducedMotion`); while on, every decorative `.loop()` is skipped (flag only set during the office's own render). Render time measured: avg 2.7 ms, max 4.1 ms (19 frames, 320 px strip). | ui.js, main.js |
| P7 | Strip 200 / 320 / 480 px: fixed exit sign under the buttons (short strip), one-line tablets when S = 1, calf on the wall after resize. `art-src/qa-shot.sh`, `art-src/qa-sizes.sh`. | decor.js, main.js |

Not done, with reasons:
- **Temperature-driven fire/cooling (T3):** the probe has no temperature; adding `temperature.gpu` to `lab-pulse.sh` is a
  SAKRU-AI-LAB change → needs the owner's approval and a plan entry. Nothing is shown until then.
- **TAMGA storage gauge (T4):** no capacity data in the probe → not drawn (no fabricated gauge).
- **Agent "thinking" / "error" animations (T6):** Herdr reports working / blocked / done / idle only.
- **Display scaling 1× / 1.5× (G3), memory use:** not testable on this machine / not measurable per mod (U).
- **Relighting sprites:** not possible in gpui-kit; light is a translucent veil (see light.js).
