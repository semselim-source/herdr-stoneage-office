// node art-src/test-visit.mjs — the guests from the future (visit.js): who comes, their stops, the phases, the portal's place.
import * as V from "../visit.js";
import { ANIM, SIZE } from "../sprites.js";
import { PEOPLE } from "../talk.js";
import { POKES } from "../pokes.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
{
  const seen = {}; const came = new Set();
  for (let t = 1; t <= 3; t++) for (const w of V.pickGuests(2, seen)) { seen[w] = t; came.add(w); }
  ok(came.size === V.ALL.length, "three visits of two bring the whole family");
}
for (let k = 0; k < 200; k++) {
  const v = V.newVisit(V.ALL, 0);
  for (const [w, s] of Object.entries(v.guests)) {
    ok(s.stops.length >= 2, `${w} has something to do`);
    for (const st of s.stops) ok(ANIM[`p-${w}-${st.do}`] && st.line, `${w}: ${st.do} is drawn`);
  }
}
for (const w of V.ALL) {
  ok(SIZE[`p-${w}`] && ["walk", "walk-l", "walkup", "walkdown", "stand"].every((a) => ANIM[`p-${w}-${a}`]), `${w} can walk about`);
  ok(PEOPLE[w] && POKES[w]?.length === 5, `${w} has a nick and five scenes`);
  for (const p of POKES[w]) ok(!p.anim || ANIM[`p-${w}-${p.anim}`], `${w}: click scene ${p.anim} is drawn`);
}
{
  // a whole visit: everyone walks 3 s to each stop; nobody can ever get to Bip's
  const v = V.newVisit(["roket", "bip"], 0); let now = 0, over = 0;
  const since = {};
  for (; now < 400000 && !over; now += 500) {
    const ph = V.nextPhase(v, now);
    if (ph !== v.phase) { v.phase = ph; if (ph === "close") v.closeAt = now; if (ph === "over") over = now; }
    if (v.phase !== "tour") continue;
    for (const [w, s] of Object.entries(v.guests)) {
      if (!V.stopOf(v, w, now)) { since[w] ??= now; if (now - since[w] > 3000) s.out = true; continue; }
      V.stepGuest(v, w, w === "roket" && s.began && now - s.began > 3000, now);
    }
  }
  ok(over && over < V.VISIT_MAX, "the visit ends by itself, out-of-reach stops are skipped");
}
{
  const v = V.newVisit(["nova"], 0); v.phase = "tour";
  ok(V.stopOf(v, "nova", V.VISIT_MAX + 1) === null, "time is up: everyone goes home");
  ok(V.nextPhase(v, V.VISIT_MAX + V.GONE_MAX) === "close", "someone stuck does not keep the portal open");
}
{
  const R = (x0, x1, y0 = 0) => ({ x0, x1, y0, y1: y0 + 20 });
  ok(V.portalX([R(0, 100), R(150, 300), R(420, 500)], 30, 0, 500, 60) === 360, "the widest free stretch of wall");
  ok(V.portalX([R(0, 100), R(160, 300), R(420, 500)], 30, 0, 500, 60, [90, 170]) === 130, "the preferred zone first");
  ok(V.portalX([R(0, 490)], 30, 0, 500, 60) === null, "no room: no portal");
  ok(V.portalX([R(0, 490, 80)], 30, 0, 500, 60) === 250, "what stands in front of the corridor does not count");
}
console.log(fails ? `${fails} failed` : "ok");
process.exit(fails ? 1 : 0);
