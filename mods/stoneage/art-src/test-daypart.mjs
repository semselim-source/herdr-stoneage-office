// node art-src/test-daypart.mjs — scene time → part of the day and its routines (daypart.js).
import { partOf, NAP_AFTER, CHAT, ON_ENTER, entering, PARTS } from "../daypart.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
// the time button's fixed times land in their own parts
ok(partOf(7 * 60) === "morning" && partOf(12 * 60) === "day" && partOf(18 * 60 + 15) === "sunset" && partOf(22 * 60) === "night", "07:00 / 12:00 / 18:15 / 22:00");
// every minute belongs to exactly one part, and the day goes morning → day → sunset → night → morning
let prev = partOf(1439), changes = [];
for (let m = 0; m < 1440; m++) { const p = partOf(m); ok(PARTS.includes(p), `${m}: a part`); if (p !== prev) changes.push(p); prev = p; }
ok(changes.join() === "morning,day,sunset,night", `the day's order (${changes})`);
ok(partOf(0) === "night" && partOf(1440 + 420) === "morning" && partOf(-60) === "night", "midnight and wrap-around");
// naps come sooner as the day goes on
ok(NAP_AFTER.night < NAP_AFTER.sunset && NAP_AFTER.sunset < NAP_AFTER.day, "naps sooner at sunset, soonest at night");
for (const p of PARTS) ok(CHAT[p]?.length >= 5, `${p}: chat lines`);
// routines run on entering a part, never on the first look
ok(entering(null, "morning").length === 0, "first look after loading: no routines replayed");
ok(ON_ENTER.morning.every((r) => entering("night", "morning").includes(r)), "night → morning: the morning routines");
ok(entering("day", "day").length === 0, "staying in a part: nothing again");
ok(entering("day", "sunset").includes("eveningSnack") && entering("sunset", "night").includes("dinoToNest"), "sunset and night routines");
// a new day brings back whoever left for the rest of the day
ok(entering("night", "morning")[0] === "newDay", "night → morning: a new day");
ok(entering("night", "day").includes("newDay") && entering("sunset", "day").includes("newDay"), "night / sunset → day (time button): a new day");
ok(!entering("morning", "day").includes("newDay") && !entering("day", "sunset").includes("newDay") && !entering("sunset", "night").includes("newDay"), "the day going on: no new day");
ok(!entering(null, "morning").includes("newDay"), "first look: nothing");
console.log(fails ? `${fails} failures` : "daypart ok");
process.exit(fails ? 1 : 0);
