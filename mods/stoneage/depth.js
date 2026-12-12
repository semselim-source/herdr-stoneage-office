// Shallow 2.5D draw order (pure: no gpui, testable with node: art-src/test-depth.mjs).
//
// One coordinate system: x across the strip, y down it; on the floor, y is how far forward something stands, so a
// thing's GROUND ANCHOR (the y of its feet / its front edge) is its depth. Everything standing on the floor is drawn
// back to front by that depth. Equal depths are broken by `tie` (what belongs in front of what at the same spot:
// a chair, the person sitting on it, the desk in front of them) and then by list order, so the order never
// flickers between renders.
export const TIE = { decal: 0, chair: 1, sitter: 2, furniture: 3, walker: 4, fx: 5 };

export function depthSort(items) {
  return items.map((it, i) => [it, i])
    .sort(([a, i], [b, j]) => a.y - b.y || (a.tie ?? 0) - (b.tie ?? 0) || i - j)
    .map(([it]) => it);
}

// A walker going from depth ya (at time ta) to yb (at tb) passes other things' depths on the way; the order has to
// change right then (behind a desk → in front of it), not only when the leg ends. The first moment after `now` at
// which its depth crosses one of `lines`, or null.
export function nextCrossing(ya, yb, ta, tb, now, lines) {
  if (Math.abs(yb - ya) < 1e-6 || tb <= ta) return null;
  let best = null;
  const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
  for (const y of lines) {
    if (y <= lo || y >= hi) continue;
    const t = ta + ((y - ya) / (yb - ya)) * (tb - ta);
    if (t > now && (best == null || t < best)) best = t;
  }
  return best;
}
