// Reads the optional machine probe (main.js PULSE; JSON format in RECIPE.md) one machine at a time and turns it into a state the
// office can draw. Nothing is guessed: a missing record or a field the probe could not read (-1) stays unknown
// (null), and a machine whose numbers are unknown is drawn in its "unknown" state, never as idle or 0 %.
//
// GPU machines: unknown | offline | idle | active | high | warning
//   high:    GPU >= 80 % or VRAM >= 90 %
//   warning: VRAM >= 97 % (about to run out of memory)
// TAMGA:     unknown | offline | ok | running | failed

const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const obj = (v) => (v && typeof v === "object" ? v : null);

function gpuNode(o, extraModels = 0) {
  if (!o) return { level: "unknown" };
  if (o.up === false) return { level: "offline" };
  if (o.up !== true) return { level: "unknown" };
  const gpu = num(o.gpu), mem = num(o.mem), memTotal = num(o.memTotal), models0 = num(o.models);
  const models = models0 == null ? null : models0 + extraModels;
  const vram = mem != null && memTotal ? mem / memTotal : null;
  if (gpu == null && models == null) return { level: "unknown", gpu, models, vram };
  let level = "idle";
  if ((gpu ?? 0) >= 10 || (models ?? 0) > 0) level = "active";
  if ((gpu ?? 0) >= 80 || (vram ?? 0) >= 0.9) level = "high";
  if ((vram ?? 0) >= 0.97) level = "warning";
  return { level, gpu, models, vram };
}

function storage(o, now) {
  if (!o) return { level: "unknown" };
  if (o.up === false) return { level: "offline" };
  if (o.up !== true) return { level: "unknown" };
  if (o.backups === "warn") return { level: "failed" };
  if (o.backup === true) return { level: "running" };
  if (o.backups === "ok") return { level: "ok" };
  return { level: "unknown" };
}

// v: the parsed probe line (or null). Returns per-machine states; each one independent of the others.
export function readPulse(v, now = new Date()) {
  const p = obj(v);
  const llama = num(p?.llama) ?? 0;
  return {
    "m-tulpar": gpuNode(obj(p?.tulpar), llama > 0 ? 1 : 0),
    "m-tengri": gpuNode(obj(p?.tengri)),
    "m-tamga": storage(obj(p?.tamga), now),
    botPRs: num(p?.botPRs),
  };
}
