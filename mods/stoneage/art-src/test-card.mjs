// node art-src/test-card.mjs — the machine card's model and its 30-minute history (machinecard.js)
import { addSample, cardModel, HIST_MS } from "../machinecard.js";
import { t as TX } from "../strings.js";
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log("FAIL", msg); } };
const P = (o = {}) => ({ t: 0, tulpar: { up: true, gpu: 40, mem: 8192, memTotal: 32768, gpuTemp: 61, cpuTemp: 50, models: 1, modelNames: ["qwen:7b"], modelMem: 5000, lastBackup: "2026-12-12T03:48:48+04:00" },
  tengri: { up: true, gpu: 0, mem: -1, memTotal: -1, gpuTemp: 46, cpuTemp: 48, models: 1, modelNames: ["medgemma2:26b"], modelMem: 19076, lastBackup: "2026-12-12T03:39:42+04:00" },
  llama: 0, tamga: { up: true, backup: false, backups: "ok" }, ...o });
const now = Date.parse("2026-12-12T20:00:00+04:00");
let h = {};
for (let k = 0; k < 80; k++) h = addSample(h, P(), now - (79 - k) * 30000);
ok(h["m-tulpar"].length === 60 || h["m-tulpar"].length === 59, `30 min kept (${h["m-tulpar"].length})`);
ok(h["m-tulpar"].every((x) => x.t > now - HIST_MS), "nothing older than 30 min");
h = addSample(h, P(), now + 1); ok(addSample(h, P(), now).length !== 0, "runs");
const c = cardModel(P(), "m-tulpar", h, now, TX.card);
ok(c.lines[0][1] === "qwen:7b", "model names");
ok(c.lines[1][1] === "8.0 / 32.0 GB (25 %)", `vram: ${c.lines[1][1]}`);
ok(c.lines[2][1] === "GPU 61° · CPU 50°", "temps");
{ const d = new Date("2026-12-12T03:48:48+04:00"), hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  ok(c.lines[3][1] === `${hm} (16 sa önce)`, `last backup in local time: ${c.lines[3][1]}`); }
ok(c.graphs[0].values.length === 60 && c.graphs[0].values[59] === 0.4, "gpu series, newest right");
const t = cardModel(P(), "m-tengri", h, now, TX.card);
ok(t.lines[1][1] === "18.6 GB modeller bellekte", `tengri memory from models: ${t.lines[1][1]}`);
const l = cardModel(P({ llama: 1 }), "m-tulpar", h, now, TX.card);
ok(l.lines[0][1].includes("gpt-oss-120b"), "llama container counted");
const e = cardModel(P({ tulpar: { up: true, gpu: 0, mem: 1, memTotal: 10, models: 0, modelNames: [] } }), "m-tulpar", {}, now, TX.card);
ok(e.lines[0][1] === TX.card.noModels && e.lines[2][1] === "?" && e.lines[3][1] === TX.card.noBackup, "empty / older probe");
ok(e.graphs[0].values.every((v) => v === null), "no history: empty graph");
const m = cardModel(P(), "m-tamga", h, now, TX.card);
ok(m.lines[0][1] === TX.card.reachable && m.lines.length === 4, "tamga lines");
const off = cardModel(null, "m-tengri", {}, now, TX.card);
ok(off.lines.every(([, v]) => typeof v === "string"), "no probe: still strings");
ok(cardModel(P({ tengri: { up: true, gpu: 0, mem: -1, memTotal: -1, models: 0, modelNames: [], modelMem: 0 } }), "m-tengri", {}, now, TX.card).lines[1][1] === "—", "no model: no memory figure");
console.log(fails ? `${fails} failures` : "card ok");
process.exit(fails ? 1 : 0);
