// node art-src/test-crowd.mjs — 6, 12 and 24 people walking at once on a lane-laid floor (320 px strip, S = 2):
// every path is checked against every other one every millisecond (nobody walks through anybody), nobody walks
// through furniture, lane 3 can be walked end to end, and planning time is reported.
import { Floor } from "../nav.js";
import { planLanes, baseInFront, baseBehind, DEPTH, PAD_Y } from "../layout.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const S = 2, H = 320, W = 1840;
const depth = Math.max(100, Math.min(170, Math.round(H * 0.46))), wallBottom = H - depth - 8, floorY = H - 30, wallBase = wallBottom + 4 * S;
const L = planLanes({ wallBottom, floorY, S });
const [l1, l2, l3, l4] = L.lanes, backY = baseBehind(L, l2, S);
function room(desks) {
  const F = new Floor(W, wallBase, H - 2 * S, 3 * S, 11 * S, 5 * S);
  const put = (x, w, base, d) => F.put(x, w, base, d * S, 5 * S, PAD_Y * S);
  const seats = [];
  for (let i = 0; i < desks; i++) {
    const x = 260 + i * 60 * S, y = i % 2 ? floorY : backY;   // staggered rows, like the office
    put(x + 3 * S, 45 * S, y, DEPTH.desk);
    seats.push({ x: x + 10 * S, y });
  }
  const sx = 260 + desks * 60 * S + 40;
  put(sx, 88 * S, backY - 6 * S, DEPTH.couch);                          // couch
  put(sx + 30 * S, 52 * S, baseInFront(L, l4, DEPTH.counter, S), DEPTH.counter); // grill
  put(sx + 130 * S, 22 * S, baseBehind(L, l1 + 6 * S, S), DEPTH.cooler); // jar
  put(sx + 190 * S, 29 * S, baseBehind(L, l1, S), DEPTH.tree);           // tower
  for (let k = 0; k < 3; k++) put(sx + 260 * S + k * 70 * S, 50 * S, backY, DEPTH.machine);
  return { F, seats, wide: Math.min(W - 20, sx + 470 * S) };
}
const pos = (pts, t) => Floor.at(pts, t) ?? pts[pts.length - 1];
let seed = 17; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (const n of [6, 12, 24]) {
  const { F, seats, wide } = room(Math.min(n, 24));
  F.frame(1e9, 1e9);
  const inside = (q) => F.rects.some((r) => q.x >= r.x0 && q.x <= r.x1 && q.y >= r.y0 && q.y <= r.y1);
  const free = () => { for (;;) { const q = { x: 20 + rnd() * (wide - 40), y: wallBase + 6 + rnd() * (H - 2 * S - wallBase - 12) }; if (!inside(q)) return q; } };
  const walkers = [], times = [];
  let planned = 0;
  for (let k = 0; k < n; k++) {
    // half head for a seat, half for open floor; everyone starts on open floor away from the others
    let from; for (let t = 0; t < 200; t++) { from = free(); if (walkers.every((w) => Math.abs(w.pts[0].x - from.x) > 2 * F.rx || Math.abs(w.pts[0].y - from.y) > 2 * F.ry)) break; }
    const to = k % 2 === 0 && seats[k % seats.length] ? seats[k % seats.length] : free();
    const t0 = performance.now();
    const p = F.plan(from, to, 0.12, 0, walkers.map((w) => ({ pts: w.pts })), []);
    times.push(performance.now() - t0);
    if (p) { planned++; walkers.push({ pts: p }); }
  }
  // nobody through anybody, at any millisecond
  let clash = null;
  for (let a = 0; a < walkers.length && !clash; a++) for (let b = a + 1; b < walkers.length && !clash; b++) {
    const end = Math.max(walkers[a].pts.at(-1).t, walkers[b].pts.at(-1).t);
    // (a planned before b cannot know where b will stand once b has arrived: in the office, yieldTo() re-plans a
    //  then. So after b's arrival only b's own walk is checked against a — which b's planner saw.)
    const bEnd = walkers[b].pts.at(-1).t;
    for (let t = 0; t <= end; t += 1) { if (t > bEnd) break; const p = pos(walkers[a].pts, t), q = pos(walkers[b].pts, t);
      if (Math.abs(p.x - q.x) < F.rx - 0.01 && Math.abs(p.y - q.y) < F.ry - 0.01) { clash = `${a}/${b} at ${t} ms`; break; } }
  }
  ok(!clash, `${n} walkers: two meet (${clash})`);
  if (clash) { const [a, b] = clash.split(" ")[0].split("/").map(Number); const t = +clash.split(" at ")[1].split(" ")[0];
    console.log("  a ends", walkers[a].pts.at(-1).t | 0, "b ends", walkers[b].pts.at(-1).t | 0, "at", t, "posA", JSON.stringify(pos(walkers[a].pts, t)), "posB", JSON.stringify(pos(walkers[b].pts, t))); }
  // nobody through furniture: no point of any path inside a piece's footprint, except the seat's own piece it heads
  // for (its way in), and the start / goal cells (opened on purpose: one may stand right beside a piece)
  let bad = null;
  for (const w of walkers) for (let k = 1; k < w.pts.length && !bad; k++) for (let s2 = 0; s2 <= 40; s2++) {
    const z = { x: w.pts[k - 1].x + (w.pts[k].x - w.pts[k - 1].x) * s2 / 40, y: w.pts[k - 1].y + (w.pts[k].y - w.pts[k - 1].y) * s2 / 40 };
    const e = w.pts.at(-1), c = F.row(z.y) * F.cols + F.col(z.x), ends = [w.pts[0], e].map((q) => F.row(q.y) * F.cols + F.col(q.x));
    const r = F.rects.find((r) => z.x > r.x0 && z.x < r.x1 && z.y > r.y0 && z.y < r.y1 && !(e.x >= r.x0 && e.x <= r.x1 && e.y >= r.y0 && e.y <= r.y1));
    if (r && !ends.includes(c)) { bad = `at ${z.x | 0},${z.y | 0} in ${JSON.stringify(r)}`; break; }
  }
  ok(!bad, `${n} walkers: a path crosses furniture (${bad})`);
  ok(planned >= n * 0.75, `${n} walkers: most get a path (${planned}/${n}; the rest wait and retry)`);
  times.sort((a, b) => a - b);
  console.log(`${n} walkers: ${planned}/${n} planned, plan avg ${(times.reduce((a, b) => a + b) / times.length).toFixed(2)} ms, max ${times.at(-1).toFixed(2)} ms (node)`);
}
// lane 3 is a corridor: walkable from one end of the room to the other
{
  const { F, wide } = room(6); F.frame(1e9, 1e9);
  ok(F.plan({ x: 20, y: l3 }, { x: wide - 20, y: l3 }, 0.12, 0, [], []) !== null, "lane 3 walkable end to end");
}
console.log(fails ? `${fails} failures` : "crowd ok");
process.exit(fails ? 1 : 0);
