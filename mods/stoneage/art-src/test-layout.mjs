// node art-src/test-layout.mjs — checks planZones() over the V5 test matrix (no gpui needed).
// Sizes are the real sprite sizes from sprites.js (sprite px), machines at their widest animation frame.
import { planZones, minWidth, DESK_GAP } from "../layout.js";
import { readFileSync } from "fs";

const src = readFileSync(new URL("../sprites.js", import.meta.url), "utf8");
const size = (name) => { const m = src.match(new RegExp(`"${name}": \\[(\\d+), (\\d+)\\]`)); return m ? [+m[1], +m[2]] : null; };
const widest = (prefix) => Math.max(...[...src.matchAll(new RegExp(`"(${prefix}-[a-z]+)": \\[(\\d+), (\\d+)\\]`, "g"))].map((m) => +m[2]));
const UNIT = 52;
const sizes = (S) => ({
  unit: UNIT, door: size("door")[0] * S, hearth: size("hearth")[0] * S, plantPot: size("fig")[0] * 0.45 * S,
  couch: size("couch-lavender")[0] * S,
  social: (size("couch-lavender")[0] + size("counter")[0] + size("cooler")[0] + size("cattree")[0] + size("t-dinonest")[0] + 40) * S,
  machineWidths: ["m-tulpar", "m-tengri", "m-tamga"].map((m) => widest(m) * S),
  tabletW: 70, labelW: 62,
});

let fails = 0, cases = 0;
const MIN_W = minWidth({ door: size("door")[0], couch: size("couch-lavender")[0], unit: UNIT }, 1);
for (const W of [240, 320, 400, 480, 600, 800, 1100, 1400, 1920, 2560, 3840])
  for (const H of [170, 210, 320, 520])
    for (const n of [0, 1, 6, 12, 16, 24])
      for (const machinesOn of [true, false]) {
        // the scale main.js picks: 2 only on a tall strip whose width holds the scene's minimum at 2
        const minAt = (k) => minWidth({ door: size("door")[0], couch: size("couch-lavender")[0], unit: UNIT }, k);
        const S = H < 210 || W < minAt(2) ? 1 : 2, cols = Math.max(4, n);
        const sz = sizes(S);
        const r = planZones({ W, S, cols, machinesOn, ...sz });
        cases++;
        const errs = [];
        // machines inside the strip
        if (machinesOn && !r.machinesCompact) {
          const mw = sz.machineWidths.reduce((a, w) => a + Math.max(w * r.mScale, sz.labelW), 0) + r.mGap * 2;
          if (r.xM + r.margin + mw > W + 0.5) errs.push(`machines overflow by ${(r.xM + r.margin + mw - W).toFixed(1)}`);
        }
        if (machinesOn && r.machinesCompact && (r.tabletsX < 0 || r.tabletsX + sz.tabletW > W + 0.5)) errs.push("compact tablets outside the strip");
        if (!r.fits) errs.push(`minimums ${W} px do not fit`);
        // desks: same-row neighbours (2 columns apart) do not overlap, the page fits the agents zone
        const unitW = UNIT * S;
        if (r.perPage > 2 && 2 * r.colW < unitW + DESK_GAP * S - 0.5) errs.push(`same-row overlap: 2*col ${(2 * r.colW).toFixed(1)} < ${unitW + DESK_GAP * S}`);
        const span = (r.perPage - 1) * r.colW + unitW;
        if (span > r.xS - r.xA + 0.5) errs.push(`desks ${span.toFixed(0)} wider than agents zone ${r.xS - r.xA}`);
        if (r.perPage * r.pages < cols) errs.push("an agent has no page");
        // entrance holds the door, social the couch
        if (r.xA < sz.door) errs.push("entrance narrower than the door");
        if (r.xM - r.xS < sz.couch) errs.push("social narrower than the couch");
        if (r.xM > W) errs.push("zones past the edge");
        if (errs.length) { fails++; console.log(`FAIL W=${W} H=${H} n=${n} machines=${machinesOn}: ${errs.join("; ")}`); }
      }
// the narrowest strip at S=2 must not be laid out at S=2 (400 px used to start the machines at 420 px)
{
  const sz = sizes(2), r = planZones({ W: 400, S: 2, cols: 4, machinesOn: true, ...sz });
  if (r.fits) { fails++; console.log("FAIL 400 px at S=2 claims to fit"); }
}
console.log(`${cases - fails}/${cases} layouts ok (narrowest supported strip: ${MIN_W} px)`);
process.exit(fails ? 1 : 0);
