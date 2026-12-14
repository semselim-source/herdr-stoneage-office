// Constraint-based zone layout for the office strip (pure: no gpui, testable with node: art-src/test-layout.mjs).
//
// Four zones left to right: entrance | agents | social | machines. Each has a minimum and a preferred width, in
// logical px. Minimums are given first; spare width then goes, in order, to (1) every desk's minimum column, (2) the
// machines until they are full size, then the desks' preferred column, (3) the entrance and social preferred widths,
// (4) what is left to the social area (the desks keep their preferred, fairly close spacing). Nothing is ever placed past the strip's edges:
//
//   - desks:    same-row neighbours (two columns apart) never overlap: column >= (unit + gap) / 2. If the agents zone
//               cannot hold every desk at that minimum, desks are paged (`perPage`, `pages`); every agent stays
//               reachable through the pager and the sidebar.
//   - machines: drawn at a scale that fits (from their widest animation frame); below `MACHINE_MIN_SCALE` the
//               corner switches to compact mode (stone tablets only, hung on the wall at the right edge).
//   - scale:    below minWidth(p, 2) the office drops to sprite scale 1 (main.js), so the minimums always fit
//               down to minWidth(p, 1) (210 px).
//   - entrance / social: in compact mode the optional pieces (hearth, plant, tower, palm, nest) are dropped.
//
// Input (all widths in logical px): { W, S, cols, machinesOn, unit, door, hearth, plantPot, couch, social,
//   machineWidths: [widest frame per machine], tabletW }
export const MACHINE_MIN_SCALE = 0.45;
export const MACHINE_PREF_SCALE = 0.85; // machines a little under full size: the room goes to the desks
export const MARGIN = 6;          // sprite px kept clear at both scene edges
export const DESK_GAP = 6;        // sprite px between same-row desks

// The narrowest strip that holds the scene at sprite scale S: the door, one desk and the couch, each with its margins
// (in compact mode the machines' tablets hang on the wall, so they take no floor width). The office picks the
// largest scale whose minimum fits (see main.js), so nothing has to leave the viewport.
export function minWidth(p, S) {
  return (p.door + p.couch + p.unit) * S + 4 * MARGIN * S;
}

export function planZones(p) {
  const { W, S, machinesOn } = p;
  const margin = MARGIN * S;
  const unitW = p.unit * S;
  // same-row desks are two columns apart (>= unit + gap); neighbours in the other row may overlap in depth, but
  // not by more than ~40 % of a desk, so rugs, stools and nameplates stay readable
  const colMin = Math.max((unitW + DESK_GAP * S) / 2, unitW * 0.62);
  const colPref = Math.max(colMin, unitW * 1.25); // comfortably apart, still closer than the old wide spread
  const cols = Math.max(1, p.cols);
  const agentsFor = (n, col) => (n - 1) * col + unitW;      // first desk's left edge to last desk's right edge

  // machines: full size, or scaled, or compact (tablets only)
  // each machine's slot is at least as wide as its caption tablet (reserved label bounds), so captions never touch
  const mGap = 6 * S, labelW = p.labelW ?? 0, n = p.machineWidths.length;
  const slots = (k) => p.machineWidths.reduce((a, w) => a + Math.max(w * k, labelW), 0) + mGap * (n - 1) + 2 * margin;
  const mSum = p.machineWidths.reduce((a, b) => a + b, 0);
  const machPref = machinesOn ? slots(MACHINE_PREF_SCALE) : 0;
  const machMin = machinesOn ? slots(MACHINE_MIN_SCALE) : 0;
  const machCompact = 0; // compact: the tablets hang on the wall at the right edge (tabletsX), no floor width

  // entrance: the plant in the back-left corner, the door, the hearth right beside it (the desks start after it)
  const entMin = p.door + 2 * margin, entPref = p.plantPot + p.door + p.hearth + 8 * S + 2 * margin;
  const socMin = p.couch + 2 * margin, socPref = p.social;
  const agMin = agentsFor(1, colMin), agPref = agentsFor(cols, colPref), agAll = agentsFor(cols, colMin);

  let compact = false, machinesCompact = false;
  let ent = entMin, soc = socMin, mach = machMin, ag = agMin;
  if (ent + soc + mach + ag > W) {
    compact = true;
    if (machinesOn) { machinesCompact = true; mach = machCompact; }
  }
  let spare = W - (ent + soc + mach + ag);
  const give = (want) => { const d = Math.max(0, Math.min(spare, want)); spare -= d; return d; };
  if (spare > 0) ag += give(agAll - ag);                        // (1) every desk at least its minimum column
  if (spare > 0 && machinesOn && !machinesCompact) mach += give(machPref - mach); // (2) machines to full size
  if (spare > 0) ag += give(agPref - ag);                       //     desks to their preferred column
  if (spare > 0 && !compact) { ent += give(entPref - ent); soc += give(socPref - soc); } // (3) entrance, social
  if (spare > 0) { soc += spare; spare = 0; } // (4) the rest to the social area: desks stay at their preferred spacing

  // desks per page: as many as fit at the minimum column
  const capacity = Math.max(1, Math.floor((ag - unitW) / colMin) + 1);
  const perPage = Math.min(cols, capacity);
  const pages = Math.ceil(cols / perPage);
  const xA = Math.round(ent), xS = Math.round(ent + ag), xM = Math.round(ent + ag + soc);
  // (from the rounded zone, so a page of desks never spills a pixel past it)
  const colW = perPage > 1 ? Math.min((xS - xA - unitW) / (perPage - 1), colPref) : 0;
  // the largest scale whose slots fit the machine zone (slots never narrower than a caption)
  let mScale = 0;
  if (machinesOn && !machinesCompact) { let lo = MACHINE_MIN_SCALE, hi = 1; for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (slots(mid) <= mach + 0.5) lo = mid; else hi = mid; } mScale = Math.min(MACHINE_PREF_SCALE, slots(1) <= mach + 0.5 ? 1 : lo); }
  const tabletsX = Math.max(0, Math.round(W - margin - (p.tabletW ?? 70)));
  return { xA, xS, xM, xEnd: W, colW, perPage, pages, compact, machinesCompact, mScale, margin, unitW, mGap, labelW, tabletsX,
    fits: Math.round(ent + soc + mach + ag) <= W,
    plateMax: Math.max(40, Math.round(Math.min(2 * colW, 2 * colMin) - 6)) };
}

// ── Floor lanes (shallow 2.5D ground plane) ──────────────────────────────────────────────────────────────────────
// Five equally spaced depth reference lines across the floor, from the wall to the front row:
//   1 wall-side objects (jar, stone tower, nest) · 2 rear workstations (back desks, couch, machines) ·
//   3 the main walking corridor (kept clear of solid furniture) · 4 social (grill) and secondary circulation ·
//   5 front workstations.
// They are reference lines, not tracks: walkers move freely (A* over the whole floor, diagonals included).
// Lane 5 is the front row's feet; lane 1 lies 22 sprite px below the wall's foot, or nearer the wall when the floor
// is shallow, so that the corridor still clears the deepest furniture in front of it (LANE_SPAN sprite px from
// lane 1 to lane 5). At 320 px: 209, 229, 250, 270, 290.
export const LANE_SPAN = 40;      // sprite px between lane 1 and lane 5 at least (where the floor allows)
export const PAD_Y = 2;           // sprite px every footprint is grown by in depth (nav: walkers keep this far)
export const PERSON_RY = 5;       // sprite px: a walker's half-depth (nav ry)
// Footprint depths (sprite px, from the piece's base up), shared by the collision grid and the tests.
export const DEPTH = { desk: 11, counter: 16, shrooms: 5, cooler: 6, couch: 11, tree: 6, dinonest: 5, tortoisehome: 10,
  plantL: 5, plantS: 5, umbrellas: 4, hearth: 9, machine: 10, interns: 4 };

export function planLanes({ wallBottom, floorY, S }) {
  const l5 = floorY;
  const l1 = Math.max(wallBottom + 2 * S, Math.min(wallBottom + 22 * S, floorY - LANE_SPAN * S));
  const step = (l5 - l1) / 4;
  const lanes = [0, 1, 2, 3, 4].map((k) => Math.round(l1 + k * step));
  // the corridor band: nothing solid (grown by PAD_Y) may reach into lane 3 ± a walker's half-depth
  const corridor = { y0: lanes[2] - PERSON_RY * S, y1: lanes[2] + PERSON_RY * S };
  return { lanes, corridor, step };
}

// The base (front edge) a solid piece of `depth` sprite px may stand on in front of the corridor, at least `want`.
export const baseInFront = (L, want, depth, S) => Math.max(want, L.corridor.y1 + (depth + PAD_Y) * S);
// …and behind it, at most `want`.
export const baseBehind = (L, want, S) => Math.min(want, L.corridor.y0 - PAD_Y * S);
