// Floor navigation for the Stone Age office.
// The floor is a band with depth: y is how far forward something stands (the back wall at the top, the room's
// front edge at the bottom). A grid over that band marks furniture footprints (inflated by a walker's size);
// walkers take the shortest free path with A*, around furniture, around people standing still, and out of the way
// of everyone already walking (each planned path is a space-time reservation that later planners respect).

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(n) {
    const a = this.a; a.push(n);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= n.f) break; a[i] = a[p]; i = p; }
    a[i] = n;
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        const fm = () => (m === i ? last.f : a[m].f);
        if (l < a.length && a[l].f < fm()) m = l;
        if (r < a.length && a[r].f < fm()) m = r;
        if (m === i) break;
        a[i] = a[m]; i = m;
      }
      a[i] = last;
    }
    return top;
  }
}

const inside = (r, x, y) => r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

// Whether a walk record has really reached its goal: the path is over, it is not waiting to re-plan, and it did
// not stop on an alternative spot (a seat or stop that was taken / blocked: `alt` — the walker is beside its goal,
// still trying for it). Interactions (sit, type, deliver, spray, leave) start only when this is true.
export const reached = (at, now) => Boolean(at) && now >= at.until && !at.waitUntil && !at.alt;

// How strongly the search heads for its goal (1 = the exactly shortest path). Herdr's script engine is slow: at 1 a walk
// across the whole room looked at ~4000 cells, ran out of its frame's time again and again, and the walker stood
// still. At 1.3 it looks at a fraction of them and the path is at most a few percent longer (test-nav.mjs, 12).
const EAGER = 1.3;

export class Floor {
  // W wide, walkable from y = top (back) to y = bottom (front), in square cells `cell` px.
  // rx/ry: how close (px) two people may get, sideways and in depth.
  constructor(W, top, bottom, cell, rx, ry) {
    Object.assign(this, { W, top, bottom, cell, rx, ry });
    this.cols = Math.max(1, Math.ceil(W / cell));
    this.rows = Math.max(1, Math.ceil((bottom - top) / cell));
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.rects = []; // inflated footprints
    this.props = []; // real footprints, for contact shadows: { x, w, base, depth }
    this.budget = 16000; // A* expansions left for this frame, shared by every walker that plans in it
    this.msLeft = Infinity; // and planning TIME left in this frame (ms actually spent planning); see frame()
    this.extraLeft = Infinity; // extra time (plan()'s extraMs) still to hand out in this frame, over all walkers
    this.deadline = Infinity; // (set by plan(): now + msLeft, for the search running now)
  }

  // Start a new frame's planning budget: at most `expansions` A* steps and `ms` milliseconds OF PLANNING over all
  // walkers who plan in it. Only time spent inside plan() counts — not the time the render spends on other things
  // before a walker gets its turn (a wall-clock deadline from the frame's start starved every walker planned late
  // in the render: the courier, the cat, the tortoise). A search that runs out returns null; the walker waits a
  // moment and tries again (bounded work: a goal that cannot be reached right now must not eat the frame).
  // `extra`: the most extra time (plan()'s extraMs) all walkers together may use in it. Without this cap two long walks
  // planned in one render took 30 ms more EACH, Herdr cut the render off ("interrupted", at about 60 ms), and the next
  // render started the same two searches again: the scene stood still until somebody gave up.
  frame(expansions = 16000, ms = 4, extra = 26) {
    this.budget = expansions;
    this.msLeft = ms;
    this.extraLeft = extra;
    this.plans = 0; // searches started in this frame
  }

  col(x) { return Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cell))); }
  row(y) { return Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.top) / this.cell))); }
  px(i) { return { x: ((i % this.cols) + 0.5) * this.cell, y: this.top + (Math.floor(i / this.cols) + 0.5) * this.cell }; }
  clampY(y) { return Math.min(this.bottom - 1, Math.max(this.top + 1, y)); }

  // A piece of furniture standing on `base` (its front edge), `w` wide, `depth` px deep; walkers keep `pad` px away.
  // entry "back": its seat is reached from behind instead of from the front edge (something stands right in front).
  put(x, w, base, depth, padX, padY, shadow = true, entry = "front") {
    if (shadow) this.props.push({ x, w, base, depth });
    const r = { x0: x - padX, x1: x + w + padX, y0: base - depth - padY, y1: base + padY, entry };
    this.rects.push(r);
    if (r.y1 < this.top || r.y0 > this.bottom) return;
    for (let row = this.row(r.y0); row <= this.row(r.y1); row++)
      for (let c = this.col(r.x0); c <= this.col(r.x1); c++) this.blocked[row * this.cols + c] = 1;
  }

  // Where a reservation (timed path) is at time t; null once it is over.
  static at(pts, t) {
    if (t <= pts[0].t) return pts[0];
    for (let i = 1; i < pts.length; i++) {
      const b = pts[i];
      if (t <= b.t) {
        const a = pts[i - 1], k = (t - a.t) / Math.max(1, b.t - a.t);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
    }
    return null;
  }

  // Where a reservation is at time t, standing at its start before it and at its end after it.
  static pos(pts, t) {
    if (t <= pts[0].t) return pts[0];
    const n = pts.length;
    if (t >= pts[n - 1].t) return pts[n - 1];
    const i = Floor.after(pts, t); // pts[i - 1].t < t <= pts[i].t (binary search: paths can be long)
    const a = pts[i - 1], b = pts[i], k = (t - a.t) / Math.max(1e-6, b.t - a.t);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }

  // The first index whose time is >= t (pts sorted by time).
  static after(pts, t) {
    let lo = 0, hi = pts.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (pts[mid].t < t) lo = mid + 1; else hi = mid; }
    return lo;
  }

  // Shortest free path from `from` to `to` → [{x, y, t}], starting at t0 and walking `speed` px/ms.
  // movers: [{ pts }] others already walking; still: [{ x, y }] people standing or sitting somewhere.
  // Rule: nobody walks through anybody. With no free path the walker waits (null) and tries again later;
  // there is no "walk straight through" fallback.
  // `this.fail` says why the last plan() returned null:
  //   "busy"     the frame's shared planning budget (steps or time) was used up by walkers planned before this one:
  //              not this walker's problem — it should simply try again next frame, without counting a failure
  //   "occupied" somebody stands on the goal          "nopath" no free way (or this search alone hit its own cap)
  //   "blocked"  a way exists but stays crossed by walkers for longer than a wait
  // extraMs: more time for this one search, beyond the frame's budget (a walker whose long walk keeps running out of
  // time gets a little more on each try — see walk() — instead of being counted as having no way).
  // `this.timeCut` says the last null was a time / step cut (not a real "no way").
  plan(from, to, speed, t0, movers = [], still = [], extraMs = 0) {
    const now = () => globalThis.performance?.now() ?? Date.now();
    this.plans = (this.plans ?? 0) + 1;
    this.fail = null; this.timeCut = false;
    const extra = Math.max(0, Math.min(extraMs, this.extraLeft)), own = Math.max(0, this.msLeft);
    if ((own <= 0 && extra <= 0) || this.budget <= 0) { this.fail = "busy"; return null; }
    const start = now();
    this.deadline = start + own + extra;
    try {
      const out = this.search(from, to, speed, t0, movers, still);
      // cut short by time or by the frame's shared steps: "busy" — try again (with more time), not "no way"
      if (!out && this.cut) { this.fail = "busy"; this.timeCut = true; }
      return out;
    } finally { const ms = now() - start; this.msLeft -= ms; this.extraLeft -= Math.max(0, ms - own); this.deadline = Infinity; this.cut = false; }
  }

  // Whether a point is free of furniture (`own` footprints allowed) and of the people in `still`.
  freeAt(x, y, still, own = []) {
    const i = this.row(y) * this.cols + this.col(x);
    if (this.blocked[i] && !own.some((r) => inside(r, x, y))) return false;
    if (this.blocked[i] && own.length) return false; // a spot beside a seat must be open floor
    return still.every((p) => Math.abs(x - p.x) >= this.rx || Math.abs(y - p.y) >= this.ry);
  }

  // Somebody standing or sitting on this spot.
  occupied(p, still) {
    return still.some((q) => Math.abs(p.x - q.x) < this.rx && Math.abs(p.y - q.y) < this.ry);
  }

  // The nearest open-floor point near `to` (outside every piece of furniture) that nobody stands on: the fallback
  // for someone who cannot get onto a seat because its way in stays blocked.
  openSpotNear(to, still) {
    for (let d = 1; d <= 30; d++) {
      for (const [dx, dy] of [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, 2], [-2, 1], [2, 1]]) {
        const x = to.x + dx * d * this.cell, y = to.y + dy * d * this.ry * 0.6;
        if (y < this.top || y > this.bottom || x < 0 || x > this.W) continue;
        if (this.freeAt(x, y, still)) return { x, y };
      }
    }
    return null;
  }

  // A place to stand, off every piece of furniture: the point itself on open floor, else the nearest open floor.
  // (Only depends on the furniture, so it is the same on every frame.)
  standAt(x, y) {
    const p = { x, y: this.clampY(y) };
    return this.freeAt(p.x, p.y, []) ? { x, y } : this.openSpotNear(p, []) ?? { x, y };
  }

  // Whether the rest of a timed path (from `now` on) runs through furniture other than the pieces it starts or ends
  // in: the furniture changed after the path was planned (a class desk, somebody's interns).
  crossesFurniture(pts, now) {
    const a = Floor.pos(pts, now), end = pts[pts.length - 1];
    const solid = this.rects.filter((r) => !inside(r, a.x, this.clampY(a.y)) && !inside(r, end.x, this.clampY(end.y)));
    if (!solid.length) return false;
    let p = a;
    for (const q of pts) {
      if (q.t <= now) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (this.cell / 2)));
      for (let k = 1; k <= n; k++) {
        const x = p.x + ((q.x - p.x) * k) / n, y = p.y + ((q.y - p.y) * k) / n;
        if (solid.some((r) => inside(r, x, y))) return true;
      }
      p = q;
    }
    return false;
  }

  // The goal itself if nobody is standing there, else the nearest free spot around it (people never share a spot).
  freeSpot(to, still) {
    const own = this.rects.filter((r) => inside(r, to.x, to.y));
    if (this.freeAt(to.x, to.y, still, own)) return to;
    // A seat (inside a piece of furniture) is never swapped for the furniture next to it: it is the seat itself
    // when nobody is on it, and nothing (wait) while somebody is.
    if (own.length) return this.occupied(to, still) ? null : to;
    // Beside the taken spot first (people queue up side by side), then a step forward or back.
    const tries = [];
    for (let k = 1; k <= 24; k++) tries.push([k, 0], [-k, 0]);
    for (let r = 1; r <= 4; r++) for (let k = 0; k <= 24; k++) tries.push([k, r], [-k, r], [k, -r], [-k, -r]);
    for (const [dx, dy] of tries) {
      const x = to.x + dx * this.cell, y = to.y + dy * this.ry;
      if (y < this.top || y > this.bottom || x < 0 || x > this.W) continue;
      if (this.freeAt(x, y, still, own)) return { x, y };
    }
    return null; // nowhere free near it right now: the caller waits and tries again
  }

  search(from, to, speed, t0, movers, still) {
    const { cols: C, rows: R, rx, ry, cell } = this;
    const N = C * R;
    // Passable cells for this walker: furniture is closed, except the piece it starts in or heads into (a chair,
    // the couch); people standing still close the cells around them, except right at the start and the goal.
    const pass = new Uint8Array(N);
    for (let i = 0; i < N; i++) pass[i] = this.blocked[i] ? 0 : 1;
    const fill = (x0, x1, y0, y1, v) => {
      if (y1 < this.top || y0 > this.bottom) return;
      const r1 = this.row(y1), c1 = this.col(x1);
      for (let r = this.row(y0); r <= r1; r++) for (let c = this.col(x0); c <= c1; c++) {
        pass[r * C + c] = v;
      }
    };
    // Getting into a chair or onto the couch (or out of it): only a narrow way in, straight from the front edge
    // of that piece to the seat (or from its back edge: put()'s `entry`). The rest of it (the desk itself, the neighbours' desks) stays solid.
    for (const p of [from, to]) {
      const r = this.rects.find((r) => inside(r, p.x, p.y));
      if (!r) continue;
      const back = r.entry === "back";
      const r1 = this.row(back ? p.y : r.y1 + cell), c1 = this.col(p.x + cell);
      for (let rr = this.row(back ? r.y0 - cell : p.y - cell); rr <= r1; rr++) for (let c = this.col(p.x - cell); c <= c1; c++) {
        const x = (c + 0.5) * cell, y = this.top + (rr + 0.5) * cell;
        if (this.rects.some((o) => o !== r && inside(o, x, y))) continue; // (a neighbour's desk stays solid)
        pass[rr * C + c] = 1;
      }
    }
    // People standing still close the cells around them. Someone the walker already overlaps at its start (two
    // people who ended up too close) cannot be closed off — the walker could never move — so they are left to the
    // exact check below, as people who never move: from them the walker may only step AWAY, never through.
    // Everyone standing still takes part in that check, so smoothing cannot cut through anybody either.
    const overlapsStart = (p) => Math.abs(p.x - from.x) < rx && Math.abs(p.y - from.y) < ry;
    for (const p of still) if (!overlapsStart(p)) fill(p.x - rx + 1, p.x + rx - 1, p.y - ry + 1, p.y + ry - 1, 0);
    // Two lists for the exact check: A* edges only need the people the grid does not already keep it away from (the
    // walkers, and anyone standing who overlaps the start); smoothing shortcuts cross many cells, so they are checked
    // against everyone standing as well. (Sweeping every standing person on every A* edge made long walks — the
    // courier from the door to the grill — take ~15 ms and fail the frame's time limit every time.)
    const standing = (p) => ({ pts: [{ x: p.x, y: p.y, t: -1e15 }] });
    const edgeMovers = [...movers, ...still.filter(overlapsStart).map(standing)];
    const allMovers = [...movers, ...still.map(standing)];
    // Whether walking a→b from time ta to tb brings this walker within (rx, ry) of anybody already walking, at ANY
    // moment (not only at sample points: a quick head-on pass fits between samples). Between two consecutive
    // breakpoints (either walker turning) both move in straight lines, so the gap between them changes linearly and
    // each axis gives one exact time window where they are too close; they clash when the x and y windows overlap.
    // (A walker who has arrived stands at its end point from then on; before it starts, at its start point.)
    const sweep = (a, ta, b, tb, movers = allMovers) => {
      if (!movers.length) return false;
      const span = Math.max(1e-6, tb - ta);
      const walkerAt = (t) => { const f = Math.min(1, Math.max(0, (t - ta) / span)); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; };
      // the window (s0, s1) of s in [0, 1] where |d0 + (d1 - d0) s| < r, or null
      const win = (d0, d1, r) => {
        const dd = d1 - d0;
        if (Math.abs(dd) < 1e-9) return Math.abs(d0) < r ? [0, 1] : null;
        let s0 = (-r - d0) / dd, s1 = (r - d0) / dd;
        if (s0 > s1) [s0, s1] = [s1, s0];
        s0 = Math.max(0, s0); s1 = Math.min(1, s1);
        return s0 < s1 ? [s0, s1] : null;
      };
      for (const m of movers) {
        const pts = m.pts;
        // quick reject: this piece of the walk vs where the mover can be at all in [ta, tb] (its path's points in
        // that window plus its positions at both ends), each grown by the personal space
        const k0 = Floor.after(pts, ta + 1e-9);
        let x0 = Math.min(a.x, b.x) - rx, x1 = Math.max(a.x, b.x) + rx, y0 = Math.min(a.y, b.y) - ry, y1 = Math.max(a.y, b.y) + ry;
        const pa = Floor.pos(pts, ta), pb = Floor.pos(pts, tb);
        let mx0 = Math.min(pa.x, pb.x), mx1 = Math.max(pa.x, pb.x), my0 = Math.min(pa.y, pb.y), my1 = Math.max(pa.y, pb.y);
        for (let k = k0; k < pts.length && pts[k].t < tb; k++) { const p = pts[k]; mx0 = Math.min(mx0, p.x); mx1 = Math.max(mx1, p.x); my0 = Math.min(my0, p.y); my1 = Math.max(my1, p.y); }
        if (mx1 <= x0 || mx0 >= x1 || my1 <= y0 || my0 >= y1) continue;
        // the breakpoints inside [ta, tb]: only the mover's points in that window (binary search, not a full scan)
        const times = [ta];
        for (let k = k0; k < pts.length && pts[k].t < tb; k++) times.push(pts[k].t);
        times.push(tb);
        for (let k = 0; k + 1 < times.length; k++) {
          const t1 = times[k], t2 = times[k + 1];
          const w1 = walkerAt(t1), w2 = walkerAt(t2), m1 = Floor.pos(pts, t1), m2 = Floor.pos(pts, t2);
          const wx = win(w1.x - m1.x, w2.x - m2.x, rx);
          if (!wx) continue;
          const wy = win(w1.y - m1.y, w2.y - m2.y, ry);
          if (!wy || Math.max(wx[0], wy[0]) >= Math.min(wx[1], wy[1])) continue;
          // already too close when this piece starts (two people who ended up side by side): stepping apart is
          // allowed — otherwise neither could ever move again (a deadlock) — stepping closer is not
          // "apart" = neither |dx| nor |dy| shrinks (each is |linear|, so not shrinking at the start means never), and
          // one grows; sliding past the neighbour (one axis shrinking) is walking through them and stays forbidden
          const dx0 = w1.x - m1.x, dy0 = w1.y - m1.y, vx = w2.x - m2.x - dx0, vy = w2.y - m2.y - dy0;
          const grows = (d, v) => d * v > 1e-9 || (Math.abs(d) < 1e-9 && Math.abs(v) > 1e-9), keeps = (d, v) => grows(d, v) || Math.abs(v) < 1e-9;
          if (wx[0] === 0 && wy[0] === 0 && keeps(dx0, vx) && keeps(dy0, vy) && (grows(dx0, vx) || grows(dy0, vy))) continue;
          return true;
        }
      }
      return false;
    };
    const s = this.row(from.y) * C + this.col(from.x);
    const goal = this.row(to.y) * C + this.col(to.x);
    // the start is always left open (one can always step off where one stands); the goal only if nobody is on it
    if (this.occupied(to, still)) { this.fail = "occupied"; return null; }
    pass[s] = 1; pass[goal] = 1;
    const gc = goal % C, gr = (goal / C) | 0;
    const h = (c, r) => {
      const dx = Math.abs(c - gc), dy = Math.abs(r - gr);
      return (Math.max(dx, dy) + 0.41421356 * Math.min(dx, dy)) * cell * EAGER;
    };
    const g = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open = new Heap();
    g[s] = 0;
    open.push({ i: s, f: h(s % C, (s / C) | 0) });
    const clock = () => globalThis.performance?.now() ?? Date.now();
    if (this.budget <= 0 || clock() > this.deadline) { this.cut = true; return null; } // frame's planning used up
    let found = false, budget = Math.min(6000, this.budget), timeUp = false;
    const shared = this.budget < 6000; // (this search's step cap is the frame's leftover, not its own 6000)
    const startBudget = budget;
    while (open.size && budget-- > 0) {
      if ((budget & 31) === 0 && clock() > this.deadline) { timeUp = true; break; } // out of time for this frame
      const i = open.pop().i;
      if (closed[i]) continue;
      closed[i] = 1;
      if (i === goal) { found = true; break; }
      const c = i % C, r = (i / C) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        const nr = r + dy;
        if (nr < 0 || nr >= R) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nc = c + dx;
          if (nc < 0 || nc >= C) continue;
          const n = nr * C + nc;
          if (closed[n] || !pass[n]) continue;
          if (dx && dy && (!pass[r * C + nc] || !pass[nr * C + c])) continue; // no corner cutting
          const ng = g[i] + (dx && dy ? 1.41421356 : 1) * cell;
          if (ng >= g[n]) continue;
          if (edgeMovers.length && sweep(i === s ? from : this.px(i), t0 + g[i] / speed, this.px(n), t0 + ng / speed, edgeMovers)) continue;
          g[n] = ng; prev[n] = i;
          open.push({ i: n, f: ng + h(nc, nr) });
        }
      }
    }
    this.budget -= startBudget - budget;
    if (!found) {
      // ran out of the frame's shared time or steps (not its own 6000-step cap, not an emptied search): cut short
      if (open.size && (timeUp || (shared && budget <= 0))) this.cut = true;
      else this.fail = "nopath";
      return null;
    }
    const cells = [];
    for (let i = goal; i !== -1; i = prev[i]) cells.push(i);
    cells.reverse();
    // Corners only (where the direction changes), then straight across wherever the line stays free.
    // Every cell centre of the A* path (all of them valid), from the walker's spot to the exact goal point.
    const all = [{ x: from.x, y: from.y }, ...cells.slice(1, -1).map((c) => this.px(c)), { x: to.x, y: to.y }];
    // Corners only: a straight run of A* cells (same step direction) collapses to its two ends. Every cell of the run
    // was checked by A* (and diagonal runs never cut corners), so the walk between consecutive corners is still one
    // A* stretch; smoothing then compares a handful of corners instead of every cell centre (it was O(cells²): a
    // walk across the room took several ms). The first and last steps (to / from the exact points) are kept.
    const pts = [all[0]];
    for (let k = 1; k < all.length - 1; k++) {
      const a = all[k - 1], b = all[k], c = all[k + 1];
      const d1x = Math.sign(Math.round(b.x - a.x)), d1y = Math.sign(Math.round(b.y - a.y));
      const d2x = Math.sign(Math.round(c.x - b.x)), d2y = Math.sign(Math.round(c.y - b.y));
      if (k === 1 || k === all.length - 2 || d1x !== d2x || d1y !== d2y) pts.push(b);
    }
    if (all.length > 1) pts.push(all[all.length - 1]);
    // A straight segment is usable when every sample on it, its end included, is on passable floor and clear of
    // everyone walking at that moment. (The exact goal point may sit inside its own seat: that cell was opened.)
    // every grid cell the segment a→b touches (exact traversal: a diagonal that clips a cell's corner counts)
    const cellsOk = (a, b) => {
      const ox = a.x / cell, oy = (a.y - this.top) / cell, dx = (b.x - a.x) / cell, dy = (b.y - a.y) / cell;
      let cx = Math.floor(ox), cy = Math.floor(oy);
      const ex = Math.floor(b.x / cell), ey = Math.floor((b.y - this.top) / cell);
      const sx = Math.sign(dx), sy = Math.sign(dy);
      let tMaxX = sx ? ((sx > 0 ? cx + 1 : cx) - ox) / dx : Infinity, tMaxY = sy ? ((sy > 0 ? cy + 1 : cy) - oy) / dy : Infinity;
      const tDX = sx ? Math.abs(1 / dx) : Infinity, tDY = sy ? Math.abs(1 / dy) : Infinity;
      for (let guard = 0; guard < 4 * (C + R); guard++) {
        const c = Math.min(C - 1, Math.max(0, cx)), r = Math.min(R - 1, Math.max(0, cy));
        if (!pass[r * C + c]) return false;
        if (cx === ex && cy === ey) return true;
        if (Math.abs(tMaxX - tMaxY) < 1e-9) { // exactly through a corner: both neighbours must be open too
          const c2 = Math.min(C - 1, Math.max(0, cx + sx)), r2 = Math.min(R - 1, Math.max(0, cy + sy));
          if (!pass[r * C + c2] || !pass[r2 * C + c]) return false;
          cx += sx; cy += sy; tMaxX += tDX; tMaxY += tDY;
        } else if (tMaxX < tMaxY) { cx += sx; tMaxX += tDX; } else { cy += sy; tMaxY += tDY; }
      }
      return true;
    };
    // A straight walk a→b leaving at ta: on open floor all the way and clear of everyone walking at every moment.
    const clear = (a, b, ta) => cellsOk(a, b) && !sweep(a, ta, b, ta + Math.hypot(b.x - a.x, b.y - a.y) / speed);
    // One A* step (neighbouring path points): A* already checked those cells, and the exact start / goal points sit
    // in cells opened for them (a seat's way in), so only the people are checked again — the timing changes with
    // smoothing. (cellsOk here rejected the last step into a seat whose point grazes a neighbouring cell's corner:
    // the dino could never reach its nest.)
    const stepClear = (a, b, ta) => !sweep(a, ta, b, ta + Math.hypot(b.x - a.x, b.y - a.y) / speed);
    const out = [{ x: from.x, y: from.y, t: t0 }];
    let i = 0;
    while (i < pts.length - 1) {
      // The farthest point reachable in a straight line. Smoothing changes the timing (a shortcut arrives earlier
      // than A* assumed), so even the next path point is checked again: if it is not clear now, the walker waits
      // where it stands (a safe spot: the wait itself is swept too) and leaves a little later; if no wait of up to
      // 3 s helps, there is no safe path right now (null: the caller retries later).
      // (smoothing and its checks count against the same frame time limit as A*: out of time → no plan this
      // frame, the walker retries; a half-checked path is never returned)
      if (clock() > this.deadline) { this.cut = true; return null; }
      const a = out[out.length - 1];
      let j = pts.length - 1;
      while (j > i + 1 && !clear(pts[i], pts[j], a.t)) { j--; if (clock() > this.deadline) { this.cut = true; return null; } }
      const ok = (ta) => (j === i + 1 ? stepClear(pts[i], pts[j], ta) : clear(pts[i], pts[j], ta));
      let ta = a.t;
      if (!ok(ta)) {
        let w = 0;
        for (w = 100; w <= 3000; w += 100) {
          if (clock() > this.deadline) { this.cut = true; return null; }
          if (!sweep(pts[i], a.t, pts[i], a.t + w) && ok(a.t + w)) break;
        }
        if (w > 3000) { this.fail = "blocked"; return null; }
        ta = a.t + w;
        out.push({ x: a.x, y: a.y, t: ta });
      }
      const b = pts[j];
      out.push({ x: b.x, y: b.y, t: ta + Math.hypot(b.x - a.x, b.y - a.y) / speed });
      i = j;
    }
    return out;
  }
}
