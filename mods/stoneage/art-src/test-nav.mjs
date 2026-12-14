// node art-src/test-nav.mjs — navigation and occupancy checks for nav.js Floor (no gpui needed).
import { Floor, reached } from "../nav.js";

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log("FAIL", msg); } };
const inside = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
const mk = () => new Floor(800, 100, 300, 6, 22, 10);

// 1. an occupied seat is never handed out; a free seat is the seat itself
{
  const F = mk();
  F.put(300, 80, 200, 22, 10, 4);                       // a desk unit; its seat at (320, 195)
  const seat = { x: 320, y: 195 };
  ok(F.freeSpot(seat, []) === seat, "free seat → the seat");
  ok(F.freeSpot(seat, [{ x: 321, y: 196 }]) === null, "occupied seat → null (wait)");
}
// 2. no path onto a goal somebody stands on
{
  const F = mk();
  ok(F.plan({ x: 50, y: 250 }, { x: 500, y: 250 }, 0.16, 0, [], [{ x: 500, y: 250 }]) === null, "occupied goal → no path");
  ok(F.plan({ x: 50, y: 250 }, { x: 500, y: 250 }, 0.16, 0, [], []) !== null, "free goal → a path");
}
// 3. the way into a seat never opens a neighbouring piece of furniture
{
  const F = mk();
  F.put(300, 80, 200, 22, 10, 4);                       // the seat's desk unit
  F.put(290, 100, 240, 20, 10, 4);                      // another desk right in front of it (front row)
  const other = F.rects[1];
  const p = F.plan({ x: 600, y: 280 }, { x: 320, y: 195 }, 0.16, 0, [], []);
  const crosses = p && p.some((q, k) => k > 0 && (() => {
    const a = p[k - 1];
    for (let s = 1; s <= 20; s++) { const x = a.x + (q.x - a.x) * s / 20, y = a.y + (q.y - a.y) * s / 20; if (inside(other, x, y)) return true; }
    return false;
  })());
  ok(!crosses, "path into a seat does not cross the neighbouring desk");
}
// 4. random rooms: every straight segment of every path avoids furniture (except the seat entered/left) and people
{
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let checked = 0;
  for (let n = 0; n < 300; n++) {
    const F = mk();
    for (let k = 0; k < 6; k++) F.put(40 + rnd() * 680, 30 + rnd() * 50, 140 + rnd() * 150, 12 + rnd() * 10, 10, 4);
    const still = Array.from({ length: 3 }, () => ({ x: rnd() * 800, y: 105 + rnd() * 190 }));
    const from = { x: rnd() * 800, y: 105 + rnd() * 190 }, to = { x: rnd() * 800, y: 105 + rnd() * 190 };
    if (F.rects.some((r) => inside(r, from.x, from.y) || inside(r, to.x, to.y))) continue;
    if (still.some((q) => Math.abs(q.x - from.x) < 30 && Math.abs(q.y - from.y) < 14)) continue;
    const p = F.plan(from, to, 0.16, 0, [], still);
    if (!p) continue;
    checked++;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1], b = p[k];
      for (let s = 1; s <= 80; s++) {
        const x = a.x + (b.x - a.x) * s / 80, y = a.y + (b.y - a.y) * s / 80;
        // (the start and goal cells are opened on purpose: one may stand right beside a piece of furniture)
        const c = F.row(y) * F.cols + F.col(x), endCells = [F.row(from.y) * F.cols + F.col(from.x), F.row(to.y) * F.cols + F.col(to.x)];
        const cellBlocked = F.blocked[c] && !endCells.includes(c);
        if (cellBlocked) { ok(false, `segment through furniture at ${x.toFixed(0)},${y.toFixed(0)} (case ${n})`); s = 99; k = p.length; }
        const person = still.find((q) => Math.abs(q.x - x) < F.rx - 1 && Math.abs(q.y - y) < F.ry - 1);
        if (person) { ok(false, `segment through a person (case ${n})`); s = 99; k = p.length; }
      }
    }
  }
  ok(checked > 50, `enough random paths checked (${checked})`);
  console.log(`random paths checked: ${checked}`);
}
// 5. moving people: a planned path never comes within (rx, ry) of anyone walking, at ANY moment (checked every 1 ms,
//    not only where the planner sampled) — head-on, crossing and overtaking, with smoothing on
{
  const pos = (pts, t) => Floor.at(pts, t) ?? pts[pts.length - 1];
  const firstClash = (path, movers, F) => {
    const t0 = path[0].t, t1 = path[path.length - 1].t;
    for (let t = t0; t <= t1; t += 1) {
      const p = pos(path, t);
      for (const m of movers) { const q = pos(m.pts, t); if (Math.abs(p.x - q.x) < F.rx - 0.01 && Math.abs(p.y - q.y) < F.ry - 0.01) return t - t0; }
    }
    return -1;
  };
  // head-on in the same lane: the other walker comes straight at us
  {
    const F = mk();
    const other = F.plan({ x: 700, y: 200 }, { x: 100, y: 200 }, 0.16, 0, [], []);
    const p = F.plan({ x: 100, y: 200 }, { x: 700, y: 200 }, 0.16, 0, [{ pts: other }], []);
    const c = p ? firstClash(p, [{ pts: other }], F) : -1;
    ok(c < 0, `head-on: path meets the other walker at ${c.toFixed(0)} ms`);
  }
  // a fast walker crossing our line between two sample points
  {
    const F = mk();
    const cross = [{ x: 400, y: 110, t: 0 }, { x: 400, y: 290, t: 2400 }];
    const p = F.plan({ x: 100, y: 200 }, { x: 700, y: 200 }, 0.16, 0, [{ pts: cross }], []);
    const c = p ? firstClash(p, [{ pts: cross }], F) : -1;
    ok(c < 0, `crossing: path meets the crossing walker at ${c.toFixed(0)} ms`);
  }
  // two people who ended up side by side can still step apart (no deadlock), but not into each other
  {
    const F = mk();
    const stay = [{ x: 400, y: 200, t: 0 }, { x: 400, y: 200, t: 1 }];
    const away = F.plan({ x: 410, y: 200 }, { x: 700, y: 200 }, 0.16, 0, [{ pts: stay }], []);
    ok(away !== null, "side by side: stepping away is allowed");
    const into = F.plan({ x: 410, y: 200 }, { x: 100, y: 200 }, 0.16, 0, [{ pts: stay }], []);
    const c = into ? firstClash(into.slice(1), [{ pts: stay }], F) : -1;
    ok(c < 0, `side by side: no walking through the neighbour (${c.toFixed(0)} ms)`);
  }
  // random rooms with 1-4 people already walking
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let checked = 0, bad = 0, firstBad = "";
  for (let n = 0; n < 400; n++) {
    const F = mk();
    for (let k = 0; k < 4; k++) F.put(40 + rnd() * 680, 30 + rnd() * 50, 140 + rnd() * 150, 12 + rnd() * 10, 10, 4);
    F.budget = 1e9;
    const free = () => { for (;;) { const q = { x: rnd() * 800, y: 105 + rnd() * 190 }; if (!F.rects.some((r) => inside(r, q.x, q.y))) return q; } };
    const movers = [];
    for (let k = 0, m = 1 + Math.floor(rnd() * 4); k < m; k++) {
      const pts = F.plan(free(), free(), 0.08 + rnd() * 0.2, 0, movers, []);
      if (pts) movers.push({ pts });
    }
    const from = free(), to = free();
    if (movers.some((m) => Math.abs(m.pts[0].x - from.x) < F.rx * 1.5 && Math.abs(m.pts[0].y - from.y) < F.ry * 1.5)) continue;
    const p = F.plan(from, to, 0.16, 0, movers, []);
    if (!p) continue;
    checked++;
    const c = firstClash(p, movers, F);
    if (c >= 0) { bad++; if (!firstBad) firstBad = `case ${n} at ${c.toFixed(0)} ms`; }
  }
  ok(bad === 0, `${bad} of ${checked} random paths meet a walker (first: ${firstBad})`);
  ok(checked > 100, `enough random moving cases (${checked})`);
  console.log(`moving cases checked: ${checked}`);
}
// 7. standing people near the start: never walked through (review case: (27,15) → (27,57) past someone at (27,28)),
//    but someone the walker already overlaps can be stepped away from
{
  const through = (p, q, F) => p && p.some((b, k) => k > 0 && Array.from({ length: 200 }, (_, s) => ({ x: p[k - 1].x + (b.x - p[k - 1].x) * s / 200, y: p[k - 1].y + (b.y - p[k - 1].y) * s / 200 }))
    .some((z) => Math.abs(z.x - q.x) < F.rx - 0.01 && Math.abs(z.y - q.y) < F.ry - 0.01));
  for (const [W, top, bottom] of [[800, 0, 100], [800, 100, 300]]) {
    const F = new Floor(W, top, bottom, 6, 22, 10);
    const still = [{ x: 27, y: top + 28 }];
    const p = F.plan({ x: 27, y: top + 15 }, { x: 27, y: top + 57 }, 0.16, 0, [], still);
    ok(!through(p, still[0], F), `standing person near the start is not walked through (floor ${top}-${bottom})`);
  }
  const F = mk(), q = { x: 400, y: 200 };
  const away = F.plan({ x: 410, y: 200 }, { x: 700, y: 200 }, 0.16, 0, [], [q]);
  ok(away !== null, "overlapping a standing person: stepping away is allowed");
  const into = F.plan({ x: 410, y: 200 }, { x: 100, y: 200 }, 0.16, 0, [], [q]);
  ok(!into || !through(into.slice(1), q, F), "overlapping a standing person: no walking through them");
}
// 9. the frame limit counts planning time only: a walker planned late in a slow render still gets its turn
//    (regression: a wall-clock deadline from the frame's start starved the courier, the cat and the tortoise)
{
  const F = mk();
  F.frame(16000, 4);
  const t = performance.now(); while (performance.now() - t < 10) { /* the render's other work: 10 ms */ }
  ok(F.plan({ x: 50, y: 250 }, { x: 700, y: 250 }, 0.16, 0, [], []) !== null, "planned after 10 ms of other render work");
  ok(F.msLeft < 4 && F.msLeft > 0, `only the plan's own time was used (${(4 - F.msLeft).toFixed(2)} ms)`);
}
// 10. why a plan failed: "busy" (budget used by earlier walkers: retry next frame, not a failure) vs real failures
{
  const F = mk();
  F.frame(16000, 4);
  F.budget = 0; F.plans = 1;                              // walkers before this one used the frame's steps
  ok(F.plan({ x: 50, y: 250 }, { x: 700, y: 250 }, 0.16, 0, [], []) === null && F.fail === "busy", "budget used by others: busy");
  F.frame(16000, 4);
  ok(F.plan({ x: 50, y: 250 }, { x: 500, y: 250 }, 0.16, 0, [], [{ x: 500, y: 250 }]) === null && F.fail === "occupied", "someone on the goal: occupied");
  const G = mk(); G.frame(16000, 1000);
  // a ring of furniture around (700, 205): the goal is open floor, but nothing leads in
  G.put(640, 120, 182, 12, 0, 0); G.put(640, 120, 242, 12, 0, 0); G.put(628, 12, 242, 72, 0, 0); G.put(760, 12, 242, 72, 0, 0);
  ok(G.plan({ x: 50, y: 250 }, { x: 700, y: 205 }, 0.16, 0, [], []) === null && G.fail === "nopath", `walled-in goal on the frame's first search: nopath, counted (got ${G.fail})`);
  const H = mk(); H.frame(16000, 4);
  ok(H.plan({ x: 50, y: 250 }, { x: 700, y: 250 }, 0.16, 0, [], []) !== null && H.fail === null, "a found path: no failure reason");
}
// 11. into a seat beside other furniture (live case: the dino's nest at x 1306..1394 next to the stone tower at
//     1378..1456; the last step to the exact nest point grazes a neighbouring cell and was rejected — no way in)
{
  const F = new Floor(1800, 173, 316, 6, 22, 10);
  F.put(1306, 88, 231, 18, 0, 0);                       // nest   x 1306..1394, y 213..231
  F.put(1378, 78, 219, 20, 0, 0);                       // tower  x 1378..1456, y 199..219
  F.frame(16000, 1000);
  const p = F.plan({ x: 120, y: 300 }, { x: 1350, y: 221 }, 0.12, 0, [], []);
  ok(p !== null, `the dino reaches its nest (fail: ${F.fail})`);
}
// 8. arrival: only at the real goal — not while walking, waiting to re-plan, or stopped on an alternative spot
{
  ok(reached({ until: 100 }, 200), "path over, at the goal: reached");
  ok(!reached({ until: 300 }, 200), "still walking: not reached");
  ok(!reached({ until: 100, waitUntil: 900 }, 200), "waiting to re-plan: not reached");
  ok(!reached({ until: 100, alt: true }, 200), "stopped on an alternative spot (courier beside a taken stop): not reached");
  ok(!reached(null, 200) && !reached(undefined, 200), "no walk record: not reached");
}
// 6. bounded work: a frame's time limit stops planning (null = wait and retry), a fresh frame plans again
{
  const F = mk();
  F.frame(16000, -1);                                   // no planning time left in this frame
  ok(F.plan({ x: 50, y: 250 }, { x: 700, y: 250 }, 0.16, 0, [], []) === null, "past the frame's time limit: no plan");
  F.frame(16000, 50);
  ok(F.plan({ x: 50, y: 250 }, { x: 700, y: 250 }, 0.16, 0, [], []) !== null, "a new frame plans again");
  // an unreachable goal (walled in) stops at the step budget and well inside a generous time limit
  const G = mk(); G.frame(16000, 1000);
  G.put(560, 280, 140, 40, 0, 0);
  const t0 = performance.now(); const p = G.plan({ x: 50, y: 250 }, { x: 700, y: 120 }, 0.16, 0, [], []);
  ok(performance.now() - t0 < 200, "an unreachable goal gives up quickly");
  void p;
  // the limit covers the whole plan (A*, smoothing, its checks): crowded rooms with a 2 ms frame never run long
  let seed = 21; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let worst = 0; const all = [];
  for (let n = -3; n < 60; n++) { // (n < 0: warm-up, not counted — the first runs include JIT compilation)
    const H = new Floor(1800, 100, 300, 6, 22, 10);
    const movers = [];
    for (let k = 0; k < 40; k++) { const x = rnd() * 1800, y = 105 + rnd() * 190; movers.push({ pts: [{ x, y, t: 0 }, { x: rnd() * 1800, y: 105 + rnd() * 190, t: 4000 + rnd() * 6000 }] }); }
    H.frame(16000, 2);
    const t1 = performance.now();
    H.plan({ x: 10, y: 200 }, { x: 1790, y: 200 }, 0.16, 0, movers, []);
    if (n >= 0) { const d = performance.now() - t1; worst = Math.max(worst, d); all.push(d); }
  }
  // (90th percentile, not the single worst: one scheduling hiccup on a busy machine must not fail the suite;
  //  an unbounded phase overruns systematically and is still caught)
  all.sort((a, b) => a - b); const p90 = all[Math.floor(all.length * 0.9)];
  ok(p90 < 2 + 1, `a 2 ms frame limit holds for the whole plan (p90 ${p90.toFixed(2)} ms, worst ${worst.toFixed(2)} ms)`);
  console.log(`frame-limited plan: p90 ${p90.toFixed(2)} ms, worst ${worst.toFixed(2)} ms`);
}
{ // the extra time is shared: many walkers asking for 40 ms more in one frame stay inside the frame's own + extra time
  const H = new Floor(1800, 100, 300, 6, 22, 10);
  H.search = () => { const t = performance.now(); while (performance.now() <= H.deadline) if (performance.now() - t > 500) break; H.cut = true; return null; };
  H.frame(16000, 12, 26);
  const t = performance.now();
  for (let k = 0; k < 6; k++) H.plan({ x: 10, y: 200 }, { x: 1790, y: 200 }, 0.05, 0, [], [], 40);
  const d = performance.now() - t;
  ok(d < 12 + 26 + 8, `six long walks in one frame share 38 ms (took ${d.toFixed(1)} ms)`);
  ok(H.fail === "busy" && !H.timeCut, "a walker with no time left is told to try again, not counted as cut");
}
// 12. a walk across the whole room looks at few cells (Herdr's script engine is ~30x slower than node) and stays short
{
  const F = new Floor(1800, 216, 316, 6, 22, 10);
  for (const [x, y] of [[264, 229], [394, 290], [524, 229], [654, 290], [770, 217], [958, 229]]) F.put(x, 100, y, 22, 14, 4);
  F.frame(16000, 1e9);
  const p = F.plan({ x: 106, y: 220 }, { x: 1700, y: 300 }, 0.084, 0);
  let len = 0; for (let k = 1; p && k < p.length; k++) len += Math.hypot(p[k].x - p[k - 1].x, p[k].y - p[k - 1].y);
  ok(p && 16000 - F.budget < 800, `a long walk needs under 800 steps (${16000 - F.budget})`);
  ok(p && len < Math.hypot(1594, 80) * 1.05, `and is at most 5 % longer than the straight line (${len.toFixed(0)})`);
}
// 13. a seat reached from behind (entry "back"), with another desk right in front of it
{
  const F = mk();
  F.put(300, 80, 200, 18, 14, 4, true, "back"); F.put(300, 80, 226, 18, 14, 4);
  const p = F.plan({ x: 100, y: 250 }, { x: 350, y: 200 }, 0.16, 0);
  ok(p, "the back seat has a way in");
  ok(p && p[p.length - 2].y < 178, "…from behind");
  ok(F.plan({ x: 350, y: 200 }, { x: 100, y: 250 }, 0.16, 0), "…and a way out");
}
// 14. places to stand are off the furniture; a path the furniture moved into is noticed
{
  const F = mk(), q0 = { x: 340, y: 195 };
  const path = F.plan({ x: 100, y: 195 }, { x: 600, y: 195 }, 0.16, 0);
  ok(!F.crossesFurniture(path, 0), "an empty floor crosses nothing");
  F.put(300, 80, 200, 22, 10, 4);
  const q = F.standAt(q0.x, q0.y);
  ok(F.freeAt(q.x, q.y, []), "a spot inside a desk moves to open floor");
  ok(F.standAt(50, 250).x === 50, "an open spot stays");
  ok(F.crossesFurniture(path, 0), "a desk put in the way is noticed");
  ok(!F.crossesFurniture(path, path[path.length - 1].t - 100), "…not once it has been passed");
  ok(!F.crossesFurniture([{ x: 340, y: 198, t: 0 }, { x: 340, y: 260, t: 900 }], 0), "leaving one's own seat is fine");
}
console.log(fails ? `${fails} failures` : "nav ok");
process.exit(fails ? 1 : 0);
