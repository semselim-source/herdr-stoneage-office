// node art-src/test-seats.mjs — seat reservations (seats.js), including simultaneous arrivals.
import { Seats, seatId } from "../seats.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const S = new Seats(), a = seatId(320.2, 195.4), b = seatId(400, 195);
ok(a === "320,195", "seat ids round to the anchor");
ok(S.claim(a, "ann"), "a free seat can be claimed");
ok(!S.claim(a, "bob"), "a held seat cannot be claimed by someone else (simultaneous arrival: the second waits)");
ok(S.holder(a) === "ann", "the first claimant keeps it");
ok(S.claim(a, "ann"), "claiming one's own seat again is fine");
ok(S.claim(b, "ann") && S.holder(a) === null, "claiming another seat releases the first (one seat per walker)");
ok(S.claim(a, "bob"), "the released seat is free again");
S.release("ann");
ok(S.holder(b) === null && S.holder(a) === "bob", "release frees only the walker's own seat");
S.prune(["cat"]);
ok(S.size === 0, "holders who left the scene are pruned");
// many walkers racing for few seats: never two holders, everyone ends with at most one
const R = new Seats(), seats = ["1,1", "2,2", "3,3"];
let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const who = ["a", "b", "c", "d", "e", "f"];
for (let n = 0; n < 2000; n++) {
  const w = who[Math.floor(rnd() * who.length)];
  if (rnd() < 0.2) R.release(w); else R.claim(seats[Math.floor(rnd() * seats.length)], w);
  const held = [...R.byWho.entries()];
  ok(new Set(held.map(([, id]) => id)).size === held.length, `step ${n}: two walkers hold one seat`);
  ok(held.every(([w2, id]) => R.holder(id) === w2), `step ${n}: tables disagree`);
}
console.log(fails ? `${fails} failures` : "seats ok");
process.exit(fails ? 1 : 0);
