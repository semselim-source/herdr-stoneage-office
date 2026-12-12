// node art-src/test-lanes.mjs — the five floor lanes (layout.js planLanes) and the corridor (lane 3) clear of every
// solid footprint, at every supported strip height. Bases follow main.js geometry().
import { planLanes, baseInFront, baseBehind, DEPTH, PAD_Y } from "../layout.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
for (const H of [170, 200, 210, 260, 320, 400, 480, 520]) {
  const S = H < 210 ? 1 : 2;
  const depth = Math.max(100, Math.min(170, Math.round(H * 0.46)));
  const wallBottom = H - depth - 8, floorY = H - 30, wallBase = wallBottom + 4 * S;
  const L = planLanes({ wallBottom, floorY, S });
  const [l1, l2, l3, l4, l5] = L.lanes;
  ok(l1 >= wallBottom && l5 === floorY, `H=${H}: lanes inside the floor (${L.lanes})`);
  const gaps = [l2 - l1, l3 - l2, l4 - l3, l5 - l4];
  ok(Math.max(...gaps) - Math.min(...gaps) <= 1, `H=${H}: lanes equally spaced (${gaps})`);
  if (H === 320) ok(L.lanes.join() === "209,229,250,270,290", `320 px: 209,229,250,270,290 (got ${L.lanes})`);
  const backY = baseBehind(L, l2, S);
  const pieces = {
    "back desk": [backY, DEPTH.desk], "front desk": [floorY, DEPTH.desk], couch: [backY - 6 * S, DEPTH.couch],
    jar: [baseBehind(L, l1 + 6 * S, S), DEPTH.cooler], tower: [baseBehind(L, l1, S), DEPTH.tree], nest: [baseBehind(L, l1 + 6 * S, S), DEPTH.dinonest],
    grill: [baseInFront(L, l4, DEPTH.counter, S), DEPTH.counter], machines: [backY, DEPTH.machine], palm: [backY - 12 * S, DEPTH.plantS],
    "tortoise hut": [baseInFront(L, floorY - 2 * S, DEPTH.tortoisehome, S), DEPTH.tortoisehome], hearth: [wallBase + 8 * S, DEPTH.hearth], umbrellas: [wallBase + 2 * S, DEPTH.umbrellas],
    "corner plant": [wallBase + 4 * S, DEPTH.plantL], "interns (back)": [Math.min(backY + 3 * S, L.corridor.y0 - PAD_Y * S), DEPTH.interns], "interns (front)": [floorY + 3 * S, DEPTH.interns],
  };
  for (const [name, [base, d]] of Object.entries(pieces)) {
    const y0 = base - (d + PAD_Y) * S, y1 = base + PAD_Y * S;
    ok(y1 <= L.corridor.y0 + 1e-9 || y0 >= L.corridor.y1 - 1e-9, `H=${H}: ${name} [${y0}..${y1}] reaches into the corridor [${L.corridor.y0}..${L.corridor.y1}]`);
  }
  ok(L.corridor.y1 - L.corridor.y0 >= 2 * 5 * S, `H=${H}: the corridor is a walker's depth wide`);
}
console.log(fails ? `${fails} failures` : "lanes ok (8 heights, 15 kinds of footprint)");
process.exit(fails ? 1 : 0);
