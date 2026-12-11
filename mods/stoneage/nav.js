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
  }

  col(x) { return Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cell))); }
  row(y) { return Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.top) / this.cell))); }
  px(i) { return { x: ((i % this.cols) + 0.5) * this.cell, y: this.top + (Math.floor(i / this.cols) + 0.5) * this.cell }; }
  clampY(y) { return Math.min(this.bottom - 1, Math.max(this.top + 1, y)); }

  // A piece of furniture standing on `base` (its front edge), `w` wide, `depth` px deep; walkers keep `pad` px away.
  put(x, w, base, depth, padX, padY, shadow = true) {
    if (shadow) this.props.push({ x, w, base, depth });
    const r = { x0: x - padX, x1: x + w + padX, y0: base - depth - padY, y1: base + padY };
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

  // Shortest free path from `from` to `to` → [{x, y, t}], starting at t0 and walking `speed` px/ms.
  // movers: [{ pts }] others already walking; still: [{ x, y }] people standing or sitting somewhere.
  // Rule: nobody walks through anybody. With no free path the walker waits (null) and tries again later;
  // there is no "walk straight through" fallback.
  plan(from, to, speed, t0, movers = [], still = []) {
    return this.search(from, to, speed, t0, movers, still);
  }

  // Whether a point is free of furniture (`own` footprints allowed) and of the people in `still`.
  freeAt(x, y, still, own = []) {
    const i = this.row(y) * this.cols + this.col(x);
    if (this.blocked[i] && !own.some((r) => inside(r, x, y))) return false;
    if (this.blocked[i] && own.length) return false; // a spot beside a seat must be open floor
    return still.every((p) => Math.abs(x - p.x) >= this.rx || Math.abs(y - p.y) >= this.ry);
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

  // The goal itself if nobody is standing there, else the nearest free spot around it (people never share a spot).
  freeSpot(to, still) {
    const own = this.rects.filter((r) => inside(r, to.x, to.y));
    if (this.freeAt(to.x, to.y, still, own)) return to;
    if (own.length) return to; // a seat is its owner's: never moved onto the furniture next to it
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
    const near = (x, y, p) => Math.abs(x - p.x) < rx * 1.2 && Math.abs(y - p.y) < ry * 2.5;
    // Passable cells for this walker: furniture is closed, except the piece it starts in or heads into (a chair,
    // the couch); people standing still close the cells around them, except right at the start and the goal.
    const pass = new Uint8Array(N);
    for (let i = 0; i < N; i++) pass[i] = this.blocked[i] ? 0 : 1;
    const fill = (x0, x1, y0, y1, v, keepEnds) => {
      if (y1 < this.top || y0 > this.bottom) return;
      const r1 = this.row(y1), c1 = this.col(x1);
      for (let r = this.row(y0); r <= r1; r++) for (let c = this.col(x0); c <= c1; c++) {
        if (keepEnds) {
          const x = (c + 0.5) * cell, y = this.top + (r + 0.5) * cell;
          if (near(x, y, from)) continue; // only to step away from where it already stands
        }
        pass[r * C + c] = v;
      }
    };
    // Getting into a chair or onto the couch (or out of it): only a narrow way in, straight from the front edge
    // of that piece to the seat. The rest of it (the desk itself, the neighbours' desks) stays solid.
    for (const p of [from, to]) {
      const r = this.rects.find((r) => inside(r, p.x, p.y));
      if (r) fill(p.x - cell, p.x + cell, p.y - cell, r.y1 + cell, 1, false);
    }
    for (const p of still) fill(p.x - rx + 1, p.x + rx - 1, p.y - ry + 1, p.y + ry - 1, 0, true);
    const clash = (x, y, t) => {
      if (!movers.length) return false;
      for (const m of movers) {
        const pts = m.pts;
        let px, py;
        if (t <= pts[0].t) { px = pts[0].x; py = pts[0].y; }
        else {
          let k = 1;
          while (k < pts.length && pts[k].t < t) k++;
          if (k === pts.length) { px = pts[k - 1].x; py = pts[k - 1].y; } // arrived: standing at its end from then on
          else {
            const a = pts[k - 1], b = pts[k], f = (t - a.t) / Math.max(1, b.t - a.t);
            px = a.x + (b.x - a.x) * f; py = a.y + (b.y - a.y) * f;
          }
        }
        if (Math.abs(px - x) < rx && Math.abs(py - y) < ry) return true;
      }
      return false;
    };
    const s = this.row(from.y) * C + this.col(from.x);
    const goal = this.row(to.y) * C + this.col(to.x);
    pass[s] = 1; pass[goal] = 1;
    const gc = goal % C, gr = (goal / C) | 0;
    const h = (c, r) => {
      const dx = Math.abs(c - gc), dy = Math.abs(r - gr);
      return (Math.max(dx, dy) + 0.41421356 * Math.min(dx, dy)) * cell;
    };
    const g = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open = new Heap();
    g[s] = 0;
    open.push({ i: s, f: h(s % C, (s / C) | 0) });
    if (this.budget <= 0) return null; // this frame's planning is used up: the walker waits a moment and retries
    let found = false, budget = Math.min(6000, this.budget);
    const startBudget = budget;
    while (open.size && budget-- > 0) {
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
          if (movers.length && clash((nc + 0.5) * cell, this.top + (nr + 0.5) * cell, t0 + ng / speed)) continue;
          g[n] = ng; prev[n] = i;
          open.push({ i: n, f: ng + h(nc, nr) });
        }
      }
    }
    this.budget -= startBudget - budget;
    if (!found) return null;
    const cells = [];
    for (let i = goal; i !== -1; i = prev[i]) cells.push(i);
    cells.reverse();
    // Corners only (where the direction changes), then straight across wherever the line stays free.
    const pts = [{ x: from.x, y: from.y }];
    for (let k = 1; k < cells.length - 1; k++) {
      const a = cells[k - 1], b = cells[k], c = cells[k + 1];
      if (b - a !== c - b) pts.push(this.px(b));
    }
    pts.push({ x: to.x, y: to.y });
    const clear = (a, b, ta) => {
      const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(len / (cell / 2));
      for (let k = 1; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n, y = a.y + ((b.y - a.y) * k) / n;
        if (k < n && !pass[this.row(y) * C + this.col(x)]) return false;
        if (clash(x, y, ta + (len * k) / n / speed)) return false;
      }
      return true;
    };
    const out = [{ x: from.x, y: from.y, t: t0 }];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !clear(pts[i], pts[j], out[out.length - 1].t)) j--;
      const a = out[out.length - 1], b = pts[j];
      out.push({ x: b.x, y: b.y, t: a.t + Math.hypot(b.x - a.x, b.y - a.y) / speed });
      i = j;
    }
    return out;
  }
}
