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
// image generation (the probe's "comfy") on TULPAR, and who holds the memory
{ const img = (o) => cardModel(P({ comfy: o }), "m-tulpar", h, now, TX.card);
  const busy = img({ up: true, running: 1, pending: 2, mem: 3000, model: "flux-x" });
  ok(busy.models.image?.state === "busy" && busy.models.image.pending === 2 && busy.models.image.name === "flux-x", "image model: busy, queue, name");
  ok(busy.level !== "idle", "a running image job makes the machine active");
  ok(busy.lines.some(([k, v]) => k === TX.card.image && v.includes("flux-x")), "image line in the plain lines");
  const parts = Object.fromEntries(busy.memory.parts.map((q) => [q.key, q.mib]));
  ok(busy.memory.total === 32768 && parts.llm === 5000 && parts.image === 3000 && parts.other === 192, `memory split: ${JSON.stringify(parts)}`);
  ok(busy.memory.parts.reduce((a, q) => a + q.mib, 0) === busy.memory.used, "parts add up to the memory in use");
  const over = cardModel(P({ comfy: { up: true, running: 0, pending: 0, mem: 99999, model: "x" } }), "m-tulpar", h, now, TX.card).memory;
  ok(over.parts.reduce((a, q) => a + q.mib, 0) === over.used && over.parts.every((q) => q.mib >= 0), "figures that disagree never add up to more than the memory in use");
  ok(img({ up: true, running: 0, pending: 0, mem: 3000, model: "flux-x" }).models.image.state === "ready", "loaded, not running: ready");
  ok(img({ up: true, running: 0, pending: 0, mem: 30, model: "flux-x" }).models.image.state === "idle", "nothing in memory: idle");
  ok(img(null).models.image === undefined && img({ up: false }).models.image === undefined, "no answer from the image service: no image strip");
  ok(c.models.image === undefined && c.lines[1][1] === "8.0 / 32.0 GB (25 %)", "a probe without the field: the card as before");
  const tg = cardModel(P({ tengri: { up: true, gpu: 0, mem: -1, memTotal: -1, ram: 50000, ramTotal: 120000, models: 1, modelNames: ["a"], modelMem: 20000 } }), "m-tengri", h, now, TX.card);
  ok(tg.memory?.title === TX.card.unified && tg.memory.total === 120000 && tg.memory.parts[0].mib === 20000, "shared memory: split of the RAM");
  ok(t.memory === null, "no memory figures: no memory bar");
  ok(m.backups.length === 2 && m.backups.every((b) => typeof b.when === "string") && m.stats.length === 2, "tamga: backups and tiles"); }
console.log(fails ? `${fails} failures` : "card ok");
process.exit(fails ? 1 : 0);
