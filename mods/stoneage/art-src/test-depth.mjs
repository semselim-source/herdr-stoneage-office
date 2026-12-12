// node art-src/test-depth.mjs — draw order (depth.js): behind / in front of furniture, sitting, crossing rows.
import { depthSort, nextCrossing, TIE } from "../depth.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const order = (items) => depthSort(items).map((i) => i.id).join(" < ");
const desk = { id: "desk", y: 150, tie: TIE.furniture };
// walking behind / in front of a desk
ok(order([desk, { id: "ann", y: 140 }]) === "ann < desk", "a walker behind a desk is drawn before it (hidden by it)");
ok(order([{ id: "ann", y: 160 }, desk]) === "desk < ann", "a walker in front of a desk covers it");
// sitting at a desk: chair, the sitter, then the desk, all on one depth
ok(order([desk, { id: "sitter", y: 150, tie: TIE.sitter }, { id: "chair", y: 150, tie: TIE.chair }]) === "chair < sitter < desk", "chair < sitter < desk at the same depth");
// sleeping on the couch: the sleeper over the couch, under someone standing in front
ok(order([{ id: "walker", y: 120 }, { id: "sleeper", y: 100, tie: TIE.sitter }, { id: "couch", y: 100, tie: TIE.chair }]) === "couch < sleeper < walker", "couch < sleeper < someone in front");
// an animal going round an obstacle: behind on one side, in front on the other
ok(order([{ id: "grill", y: 200 }, { id: "cat", y: 195 }]) === "cat < grill" && order([{ id: "grill", y: 200 }, { id: "cat", y: 205 }]) === "grill < cat", "an animal round the grill: behind then in front");
// foreground vegetation (a palm at the front edge) covers whoever passes behind it
ok(order([{ id: "palm", y: 290 }, { id: "ann", y: 250 }]) === "ann < palm", "foreground plant drawn over people behind it");
// stable: equal depth and tie keep list order, render after render
const a = [{ id: "x", y: 5 }, { id: "y", y: 5 }, { id: "z", y: 5 }];
ok(order(a) === "x < y < z" && order(a) === order(a), "equal depths keep a stable order");
// crossing rows during one leg: the order must change at the moment the walker passes the desk's depth
const t = nextCrossing(100, 200, 0, 1000, 0, [150, 300, 50]);
ok(Math.abs(t - 500) < 1e-6, `crossing the desk line at 500 ms (got ${t})`);
ok(nextCrossing(100, 200, 0, 1000, 600, [150]) === null, "no crossing left after passing it");
ok(nextCrossing(200, 100, 0, 1000, 0, [180, 120]) === 200, "walking backwards: first crossing first (180 at 200 ms)");
ok(nextCrossing(100, 100, 0, 1000, 0, [100]) === null, "walking sideways crosses no depth");
// and at those moments the sort flips
const before = order([desk, { id: "ann", y: 149 }]), after = order([desk, { id: "ann", y: 151 }]);
ok(before === "ann < desk" && after === "desk < ann", "the order flips as the depth line is crossed");
console.log(fails ? `${fails} failures` : "depth ok");
process.exit(fails ? 1 : 0);
