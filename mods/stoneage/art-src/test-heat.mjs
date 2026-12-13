// node art-src/test-heat.mjs — machine heat from the probe's temperatures (telemetry.js)
import { readPulse, heatState, HEAT } from "../telemetry.js";
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log("FAIL", msg); } };
const node = (o) => readPulse({ tulpar: { up: true, gpu: 50, mem: 1, memTotal: 10, models: 1, ...o } })["m-tulpar"];
ok(node({ gpuTemp: 60, cpuTemp: 72 }).temp === 72, "temp = hotter of GPU and CPU");
ok(node({ gpuTemp: -1, cpuTemp: -1 }).temp === null, "unreadable temps stay unknown");
ok(node({}).temp === null, "older probe without temps: unknown");
ok(node({ gpuTemp: 40 }).temp === 40, "GPU only");
// levels
let s = null, t = 0;
const step = (temp, dt = 30000) => { t += dt; s = heatState(s, temp, t); return s.heat; };
ok(step(45) === "normal", "45 normal");
ok(step(null) === null, "unknown temp: no heat");
ok(step(HEAT.HOT) === "hot", "70 hot");
ok(step(HEAT.FEVER) === "fever", "85 fever");
ok(step(80) === "hot", "80 hot");
ok(step(74) === "hot", "74 still hot");
ok(step(69) === "cooling", "85 -> 69: cooling");
ok(step(60) === "cooling", "still cooling within 90 s");
ok(step(55, 100000) === "normal", "cooling ends after 90 s");
// a small dip is not cooling
s = null; t = 0; step(72); ok(step(66) === "normal", "72 -> 66 (6 degrees) is not cooling");
// never hot: no cooling
s = null; t = 0; step(65); ok(step(50) === "normal", "65 -> 50 never hot: normal");
// heating again ends cooling
s = null; t = 0; step(88); step(70); ok(step(60) === "cooling", "88 -> 60 cooling"); ok(step(75) === "hot", "back to hot ends cooling"); ok(step(60) === "cooling", "75 -> 60 after heating up again: a new cool-down");
console.log(fails ? `${fails} failures` : "heat ok");
process.exit(fails ? 1 : 0);
