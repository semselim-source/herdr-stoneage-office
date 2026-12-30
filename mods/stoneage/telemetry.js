// Reads the optional machine probe (main.js PULSE; JSON format in RECIPE.md) one machine at a time and turns it into a state the
// office can draw. Nothing is guessed: a missing record or a field the probe could not read (-1) stays unknown
// (null), and a machine whose numbers are unknown is drawn in its "unknown" state, never as idle or 0 %.
//
// GPU machines: unknown | offline | idle | active | high | warning
//   high:    GPU >= 80 % or VRAM >= 90 %
//   warning: VRAM >= 97 % (about to run out of memory)
// TAMGA:     unknown | offline | ok | running | failed
// MERGEN:    unknown | idle | active | high (localNode)

const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const obj = (v) => (v && typeof v === "object" ? v : null);

// img: the image-generation record of this machine (the probe's "comfy": up, running, pending, mem MiB, model) or null.
// A model it holds in GPU memory counts as a loaded model; a running job makes the machine "active".
const IMG_LOADED_MIB = 512;
function imageState(img) {
  if (!img || img.up !== true) return null;
  const running = num(img.running) ?? 0, pending = num(img.pending) ?? 0, mem = num(img.mem) ?? 0;
  return { busy: running > 0, loaded: mem >= IMG_LOADED_MIB, pending, mem, model: typeof img.model === "string" ? img.model : "" };
}
function gpuNode(o, extraModels = 0, img = null) {
  if (!o) return { level: "unknown" };
  if (o.up === false) return { level: "offline" };
  if (o.up !== true) return { level: "unknown" };
  const gpu = num(o.gpu), mem = num(o.mem), memTotal = num(o.memTotal), models0 = num(o.models);
  const image = imageState(img);
  const models = models0 == null ? null : models0 + extraModels + (image?.loaded ? 1 : 0);
  const vram = mem != null && memTotal ? mem / memTotal : null;
  // temperature: the hotter of GPU and CPU (whole °C); null when the probe could not read either
  const gt = num(o.gpuTemp), ct = num(o.cpuTemp);
  const temp = gt == null && ct == null ? null : Math.max(gt ?? 0, ct ?? 0);
  if (gpu == null && models == null) return { level: "unknown", gpu, models, vram, temp, image };
  let level = "idle";
  if ((gpu ?? 0) >= 10 || (models ?? 0) > 0 || image?.busy) level = "active";
  if ((gpu ?? 0) >= 80 || (vram ?? 0) >= 0.9) level = "high";
  if ((vram ?? 0) >= 0.97) level = "warning";
  return { level, gpu, models, vram, temp, image };
}

// This computer (MERGEN, the control station; main.js LOCAL_PROBE): no GPU reading, so the load is the CPU's.
//   unknown | idle | active | high
//   active: a model is loaded in the local Ollama, or CPU >= 50 %
//   high:   CPU >= 85 %, or a loaded model with memory >= 90 %
function localNode(o) {
  if (!o) return { level: "unknown" };
  if (o.up !== true) return { level: "unknown" };
  const cpu = num(o.cpu), models = num(o.models), mem = num(o.mem), memTotal = num(o.memTotal);
  const ram = mem != null && memTotal ? mem / memTotal : null;
  if (cpu == null && models == null) return { level: "unknown", gpu: null, cpu, models, vram: ram, temp: null };
  let level = "idle";
  if ((models ?? 0) > 0 || (cpu ?? 0) >= 50) level = "active";
  if ((cpu ?? 0) >= 85 || ((models ?? 0) > 0 && (ram ?? 0) >= 0.9)) level = "high";
  // gpu: the tablet's load bar and the card's history take this machine's CPU load in the GPU's place
  return { level, gpu: cpu, cpu, models, vram: ram, temp: null };
}

// Heat (drawn on the machine, independent of the load level):
//   normal < HOT °C <= hot < FEVER °C <= fever
//   cooling: for COOL_MS after the temperature fell by COOL_DROP °C or more from a peak of HOT °C or more (a machine
//   that worked hard and is now cooling off); ends early if it heats up to hot again.
export const HEAT = { HOT: 70, FEVER: 85, COOL_DROP: 8, COOL_MS: 90000, PEAK_MS: 300000 };
// prev: the last result for this machine (or null); temp: °C or null; now: ms. Returns { heat, temp, peak, peakAt, coolUntil }.
export function heatState(prev, temp, now) {
  const p = prev ?? { peak: null, peakAt: 0, coolUntil: 0 };
  if (temp == null) return { heat: null, temp: null, peak: p.peak, peakAt: p.peakAt, coolUntil: p.coolUntil };
  let { peak, peakAt, coolUntil } = p;
  if (peak == null || temp >= peak || now - peakAt > HEAT.PEAK_MS) { peak = temp; peakAt = now; }
  if (temp >= HEAT.HOT) coolUntil = 0;
  else if (peak >= HEAT.HOT && peak - temp >= HEAT.COOL_DROP && now - peakAt <= HEAT.PEAK_MS) {
    coolUntil = Math.max(coolUntil, now + HEAT.COOL_MS);
    peak = temp; peakAt = now; // the cool-down was seen; a new peak has to build up before the next one
  }
  const heat = temp >= HEAT.FEVER ? "fever" : temp >= HEAT.HOT ? "hot" : now < coolUntil ? "cooling" : "normal";
  return { heat, temp, peak, peakAt, coolUntil };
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
    "m-mergen": localNode(obj(p?.mergen)),
    "m-tulpar": gpuNode(obj(p?.tulpar), llama > 0 ? 1 : 0, obj(p?.comfy)),
    "m-tengri": gpuNode(obj(p?.tengri)),
    "m-tamga": storage(obj(p?.tamga), now),
    botPRs: num(p?.botPRs),
  };
}
