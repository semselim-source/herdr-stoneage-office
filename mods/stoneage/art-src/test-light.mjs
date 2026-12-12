// node art-src/test-light.mjs — time-of-day light (daylight.js): every minute of the day, deterministic dates.
import { dayLight, hex } from "../daylight.js";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const at = (h, m) => dayLight(new Date(2000, 0, 1, h, m));
const dist = (a, b) => Math.max(...hex(a).map((v, i) => Math.abs(v - hex(b)[i])));

// 1. no jumps: from one minute to the next nothing changes by more than a small step (the whole day, and across
//    midnight: 23:59 → 00:00 must match like any other minute)
let prev = at(23, 59);
for (let m = 0; m < 24 * 60; m++) {
  const L = at(Math.floor(m / 60), m % 60);
  const tag = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  ok(Math.abs(L.veilA - prev.veilA) < 0.01, `${tag} veil alpha jumps ${prev.veilA.toFixed(3)} → ${L.veilA.toFixed(3)}`);
  ok(Math.abs(L.torch - prev.torch) < 0.02, `${tag} torch jumps`);
  ok(Math.abs(L.winA - prev.winA) < 0.01, `${tag} window light jumps`);
  ok(dist(L.veil, prev.veil) <= 12, `${tag} veil colour jumps ${prev.veil} → ${L.veil}`);
  ok(dist(L.sky.top, prev.sky.top) <= 12 && dist(L.sky.bottom, prev.sky.bottom) <= 12, `${tag} sky jumps`);
  // values stay in range
  ok(L.veilA >= 0 && L.veilA <= 1 && L.torch >= 0 && L.torch <= 1 && L.winA >= 0 && L.winA <= 1, `${tag} out of range`);
  prev = L;
}
// 2. the fixed modes of the time button
ok(at(22, 0).dark && at(22, 0).sky.stars && at(22, 0).torch >= 0.5, "22:00 (night mode) is dark, starry, torches lit");
ok(at(0, 0).dark && at(3, 0).dark, "after midnight it is still night");
ok(!at(12, 0).dark && !at(12, 0).sky.stars && at(12, 0).torch < 0.5, "12:00 (day mode) is light, torches out");
ok(!at(7, 0).dark && !at(18, 15).dark, "morning (07:00) and sunset (18:15) modes are not night");
ok(at(7, 0).veilA < at(5, 0).veilA, "07:00 is lighter than 05:00");
ok(at(18, 15).veilA > at(12, 0).veilA, "sunset is warmer/darker than noon");
// 3. midnight: identical either side of the date change
const a = at(23, 59), b = at(0, 0);
ok(a.veil === b.veil && Math.abs(a.veilA - b.veilA) < 1e-9 && a.sky.stars === b.sky.stars, "23:59 and 00:00 match");
console.log(fails ? `${fails} failures` : "light ok (1440 minutes)");
process.exit(fails ? 1 : 0);
