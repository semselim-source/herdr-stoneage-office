// node art-src/test-feast.mjs — the feast button (feast.js).
import { newFeast, ring, nextPhase, biteDue, GATHER_MAX, BITE_EVERY, LEAVE_MAX } from "../feast.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const CAST = ["sef", "kodcu", "yerli", "kaya", "cakil"];
{
  const f = newFeast(CAST, ["sef", "kaya"], 1000);
  ok(f.guests.join() === "kodcu,yerli,cakil", "guests = the cast members without an agent");
  ok(newFeast(CAST, CAST, 0).guests.length === 0, "everyone already here: no guests");
  ok(newFeast(CAST, [], 0).guests.length === 5, "nobody here: the whole cast comes as guests");
}
{
  const r = ring(6, 100, 50, 60, 16);
  ok(r.length === 6, "a place for everyone");
  ok(r.every((p) => p.face === (p.x < 100 ? 1 : -1)), "everyone faces the middle");
  ok(new Set(r.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)).size === 6, "no two on one place");
  ok(r.every((p) => Math.abs(((p.x - 100) / 60) ** 2 + ((p.y - 50) / 16) ** 2 - 1) < 1e-9), "all on the ellipse");
}
{
  const f = newFeast(CAST, ["sef"], 0);
  ok(nextPhase(f, { now: 3000, allThere: false, stage: "cooked" }) === "gather", "still gathering");
  ok(nextPhase(f, { now: 3000, allThere: true, stage: "cooked" }) === "eat", "everyone there: eat");
  ok(nextPhase(f, { now: GATHER_MAX, allThere: false, stage: "cooked" }) === "eat", "slow walkers do not hold the feast up");
  f.phase = "eat";
  ok(biteDue(f, { now: BITE_EVERY, stage: "cooked" }) && !biteDue({ ...f, lastBite: 1000 }, { now: BITE_EVERY, stage: "cooked" }), "a bite every BITE_EVERY");
  ok(!biteDue(f, { now: 99999, stage: "bones" }), "no bites off bones");
  ok(nextPhase(f, { now: 20000, stage: "cooked" }) === "eat" && nextPhase(f, { now: 20000, stage: "bones" }) === "leave", "bones: time to go");
  f.phase = "leave"; f.leaveAt = 20000;
  ok(nextPhase(f, { now: 21000, guestsOut: false }) === "leave" && nextPhase(f, { now: 21000, guestsOut: true }) === "over", "over once the guests are out");
  ok(nextPhase(f, { now: 20000 + LEAVE_MAX, guestsOut: false }) === "over", "a stuck guest does not keep the feast open");
}
console.log(fails ? `${fails} failures` : "feast ok");
process.exit(fails ? 1 : 0);
