// The machine card (click a machine): what the probe knows about it now, and its last 30 minutes. Pure: no gpui, so
// node can test it (art-src/test-card.mjs). The history is a list of samples per machine, one per probe (~30 s).
import { readPulse } from "./telemetry.js";

export const HIST_MS = 30 * 60 * 1000;
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

// hist: { "m-tulpar": [{ t, gpu, temp, up }], … } → a new hist with this probe's sample added and anything older
// than 30 minutes (or from the future: a changed clock) dropped.
export function addSample(hist, pulse, now) {
  const st = readPulse(pulse);
  const out = {};
  for (const m of ["m-mergen", "m-tulpar", "m-tengri", "m-tamga"]) {
    const s = st[m] ?? {};
    const up = s.level === "offline" ? false : s.level === "unknown" ? null : true;
    const keep = (hist?.[m] ?? []).filter((x) => x && x.t > now - HIST_MS && x.t <= now);
    out[m] = [...keep, { t: now, gpu: s.gpu ?? null, temp: s.temp ?? null, up }];
  }
  return out;
}

// The model lines of a card: what is in memory now, then what is installed (two names a line; the ones in memory
// marked ●). "Installed" comes from the probe's `installed` list; a probe without it (null) shows no such lines.
const cleanList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : null);
// a model's name as shown: without the default tag
export const modelName = (x) => x.replace(/:latest$/, "");

function modelLines(tx, loaded, installed, known) {
  const out = [[tx.models, loaded.length ? loaded.join(", ") : known ? tx.noModels : "?"]];
  const inst = Array.isArray(installed) ? installed.filter((x) => typeof x === "string" && x) : null;
  if (!inst) return out;
  if (!inst.length) return [...out, [tx.installed(0), tx.noneInstalled]];
  const base = (x) => x.replace(/:latest$/, "");
  const on = new Set(loaded.map(base));
  const names = inst.map((x) => (on.has(base(x)) ? `● ${base(x)}` : base(x)));
  for (let i = 0; i < names.length; i += 2) out.push([i === 0 ? tx.installed(inst.length) : "", names.slice(i, i + 2).join(", ")]);
  return out;
}

// pulse: the probe line; m: machine; hist: addSample's result; now: ms; tx: strings (TX.card).
// Returns { title, level, lines: [[label, value]], graphs: [{ label, values: [0..1 | null], kind }] }.
// GPU machines and this computer also carry the same facts in parts, for the drawn card (main.js machineCard):
//   stats:  [{ label, value, frac: 0..1 | null }]   the tiles under the title (load, memory, temperature)
//   models: { loaded: [names], installed: [names] | null, known }   null installed: the probe has no such list
//   rows:   [[label, value]]                         what is left for plain rows (last backup)
//   role:   one line under the name (what this machine is for)
//   memory: { title, total, used, parts: [{ key: "llm" | "image" | "other", mib }] } | null   who holds the memory (MiB)
//   models.image: { name, state: "busy" | "ready" | "idle", pending, mem } | undefined   the image model (ComfyUI)
// TAMGA carries stats and `backups: [{ name, when, frac: 0..1 | null, late }]` (how fresh each node's last backup is).
export function cardModel(pulse, m, hist, now, tx) {
  const st = readPulse(pulse)[m] ?? { level: "unknown" };
  const name = m.slice(2).toUpperCase();
  const samples = (hist?.[m] ?? []).filter((x) => x.t > now - HIST_MS);
  const ago = (iso) => {
    const t = Date.parse(iso ?? "");
    if (!Number.isFinite(t)) return tx.noBackup;
    const d = new Date(t), hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm} (${tx.ago(Math.max(0, now - t) / 3600000)})`;
  };
  // 60 slots of 30 s over the half hour, oldest left; a slot without a sample stays empty (null)
  const series = (f) => {
    const out = Array(60).fill(null);
    for (const x of samples) { const k = 59 - Math.floor((now - x.t) / 30000); if (k >= 0 && k < 60) out[k] = f(x); }
    return out;
  };
  // who holds the memory: parts never add up to more than `used` (the probe's figures come from different sources)
  const memParts = (title, used, total, llm, image) => {
    if (used == null || !total) return null;
    const a = Math.min(used, Math.max(0, llm ?? 0)), b = Math.min(used - a, Math.max(0, image ?? 0));
    return { title, total, used, parts: [{ key: "llm", mib: a }, { key: "image", mib: b }, { key: "other", mib: Math.max(0, used - a - b) }] };
  };
  if (m === "m-tamga") {
    const o = pulse?.tamga ?? {};
    const fresh = (iso) => { const t = Date.parse(iso ?? ""); if (!Number.isFinite(t)) return { frac: null, late: false };
      const h = Math.max(0, now - t) / 3600000; return { frac: Math.max(0.04, 1 - h / 30), late: h > 26 }; };
    const nodes = ["tengri", "tulpar"].map((n) => [n.toUpperCase(), `${tx.lastBackup.toLowerCase()} ${ago(pulse?.[n]?.lastBackup)}`]);
    return {
      title: name, level: st.level,
      lines: [[tx.state, o.up === true ? tx.reachable : o.up === false ? tx.unreachable : "?"], ...nodes, ["", tx.window]],
      role: tx.role?.[m] ?? "", hero: false,
      stats: [
        { label: tx.state, value: o.up === true ? tx.reachable : o.up === false ? tx.unreachable : "?", frac: null, bad: o.up === false },
        { label: tx.backupsShort, value: tx.backupWord?.[o.backup === true ? "running" : o.backups] ?? "?", frac: null, bad: o.backups === "warn" },
      ],
      backups: ["tengri", "tulpar"].map((n) => ({ name: n.toUpperCase(), when: ago(pulse?.[n]?.lastBackup), ...fresh(pulse?.[n]?.lastBackup) })),
      rows: [[tx.windowShort, tx.windowHours]],
      graphs: [{ label: tx.upGraph, kind: "up", values: series((x) => (x.up == null ? null : x.up ? 1 : 0)) }],
    };
  }
  if (m === "m-mergen") {
    // this computer: the models loaded in its Ollama, memory in use, CPU load (no GPU or temperature reading)
    const o = pulse?.mergen ?? {};
    const ns = Array.isArray(o.modelNames) ? o.modelNames.filter((x) => typeof x === "string" && x) : [];
    const mem = num(o.mem), memTotal = num(o.memTotal), modelMem = num(o.modelMem), cpu = num(o.cpu);
    const gb = (mib) => (mib / 1024).toFixed(1);
    return {
      title: name, level: st.level,
      lines: [
        ...modelLines(tx, ns, o.installed, st.models != null),
        ...(modelMem ? [["", `${gb(modelMem)} GB ${tx.modelMem}`]] : []),
        [tx.ram, mem != null && memTotal ? `${gb(mem)} / ${gb(memTotal)} GB (${Math.round((mem / memTotal) * 100)} %)` : "?"],
        [tx.cpu, cpu == null ? "?" : `${cpu} %`],
        [tx.ollama, st.models == null ? tx.ollamaDown : tx.ollamaUp],
      ],
      role: tx.role?.[m] ?? "", hero: true,
      memory: memParts(tx.ram, mem, memTotal, modelMem, 0),
      stats: [
        { label: tx.cpuLoad, value: cpu == null ? "?" : `${cpu}`, unit: "%", frac: cpu == null ? null : cpu / 100 },
        { label: tx.ollama, value: st.models == null ? tx.ollamaDown : tx.ollamaUp, frac: null, bad: st.models == null },
        { label: tx.modelsShort, value: st.models == null ? "?" : `${ns.length} / ${cleanList(o.installed)?.length ?? "?"}`, frac: null },
      ],
      models: { loaded: ns, installed: cleanList(o.installed), known: st.models != null },
      rows: [],
      graphs: [{ label: tx.cpuGraph, kind: "gpu", values: series((x) => (x.gpu == null ? null : Math.min(1, x.gpu / 100))) }],
    };
  }
  const p = pulse?.[m.slice(2)] ?? {};
  const names = Array.isArray(p.modelNames) ? p.modelNames.filter((x) => typeof x === "string" && x) : [];
  if (m === "m-tulpar" && (num(pulse?.llama) ?? 0) > 0) names.push("gpt-oss-120b (llama.cpp)");
  const mem = num(p.mem), memTotal = num(p.memTotal), modelMem = num(p.modelMem);
  const gb = (mib) => (mib / 1024).toFixed(1);
  const vram = mem != null && memTotal ? `${gb(mem)} / ${gb(memTotal)} GB (${Math.round((mem / memTotal) * 100)} %)`
    : modelMem != null ? (modelMem > 0 ? `${gb(modelMem)} GB ${tx.modelMem}` : "—") : "?";
  const gt = num(p.gpuTemp), ct = num(p.cpuTemp);
  const ram = num(p.ram), ramTotal = num(p.ramTotal), img = st.image ?? null;
  // a GPU with its own memory (TULPAR): who holds the VRAM. Shared memory (TENGRI: no VRAM figure): who holds the RAM.
  const memory = mem != null && memTotal ? memParts(tx.vram, mem, memTotal, modelMem, img?.mem ?? 0)
    : memParts(tx.unified, ram, ramTotal, modelMem, 0);
  const imageLine = img ? [[tx.image, `${img.model || "?"} · ${tx.imgState[img.busy ? "busy" : img.loaded ? "ready" : "idle"]}`]] : [];
  const third = mem != null && memTotal
    ? { label: tx.sysRam, value: ram != null && ramTotal ? `${Math.round(ram / 1024)} / ${Math.round(ramTotal / 1024)} GB` : "?", frac: ram != null && ramTotal ? ram / ramTotal : null }
    : { label: tx.llmMem, value: modelMem != null ? (modelMem > 0 ? `${gb(modelMem)} GB` : "—") : "?", frac: modelMem != null && ramTotal ? modelMem / ramTotal : null };
  const temp = gt == null && ct == null ? "?" : `GPU ${gt ?? "?"}° · CPU ${ct ?? "?"}°`;
  return {
    title: name, level: st.level,
    lines: [
      ...modelLines(tx, names, p.installed, st.models != null),
      ...imageLine,
      [tx.vram, vram],
      [tx.temp, temp],
      [tx.lastBackup, ago(p.lastBackup)],
    ],
    role: tx.role?.[m] ?? "", hero: true, memory,
    stats: [
      { label: tx.gpuLoad, value: st.gpu == null ? "?" : `${st.gpu}`, unit: "%", frac: st.gpu == null ? null : st.gpu / 100 },
      { label: "GPU · CPU", value: gt == null && ct == null ? "?" : `${gt ?? "?"}° · ${ct ?? "?"}°`, frac: gt == null && ct == null ? null : Math.max(0, Math.min(1, (Math.max(gt ?? 0, ct ?? 0) - 30) / 60)),
        hot: Math.max(gt ?? 0, ct ?? 0) },
      third,
    ],
    models: { loaded: names, installed: cleanList(p.installed), known: st.models != null,
      ...(img ? { image: { name: img.model, state: img.busy ? "busy" : img.loaded ? "ready" : "idle", pending: img.pending, mem: img.mem } } : {}) },
    rows: [[tx.lastBackup, ago(p.lastBackup)]],
    graphs: [
      { label: tx.gpuGraph, kind: "gpu", values: series((x) => (x.gpu == null ? null : Math.min(1, x.gpu / 100))) },
      { label: tx.tempGraph, kind: "temp", values: series((x) => (x.temp == null ? null : Math.max(0, Math.min(1, (x.temp - 30) / 60)))), raw: series((x) => x.temp) },
    ],
  };
}
