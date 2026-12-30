// The office: every agent is a coworker with a desk of their own. Working: typing.
// Idle: they walk to the water cooler and chat; idle long enough, they nap on the couch.
// Blocked: hand up at their desk (five minutes and the fire alarm goes). Done: cheering in
// confetti until you look. New agents come in the door; closed ones leave with a box.
// Sub-agents sit by their parent's desk as interns and graduate when they finish.
// Three finishes in five minutes and it is feast time: everyone tears a leg off the roast at the hearth. A cat lives here. Lights go down after
// dark, the windows show the real weather, and the office decorates for the season.
// Hover anyone to see what they're working on; click them to go to their terminal.
import * as M from "./motion.js";
import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { agents, terminals, spaces, panes, shared, setShared, openOverlay, run, setAgentOrder, exec, checking, home, machines as herdrMachines } from "herdr";
import * as A from "./art.js";
import * as D from "./decor.js";
import { Floor, reached } from "./nav.js";
import { IrcLog } from "./irclog.js";
import * as RPS from "./rps.js";
import * as FEAST from "./feast.js";
import * as DP from "./daypart.js";
import { Seats, seatId } from "./seats.js";
import { depthSort, nextCrossing } from "./depth.js";
import * as T from "./talk.js";
import * as P from "./pokes.js";
import { readPulse, heatState } from "./telemetry.js";
import { addSample, cardModel, modelName } from "./machinecard.js";
import { labEvents } from "./labevents.js";
import { taskTitle, lastWords, orcaRows } from "./orcacard.js";
import { observe as scoreObserve, scoreView, hm } from "./scorecard.js";
import { morningRun } from "./morning.js";
import { t as TX } from "./strings.js";
import * as U from "./ui.js";
import { dayLight, lightLayer, backLight } from "./light.js";
import { SLICES } from "./windows.js";
import { planZones, minWidth, planLanes, baseInFront, baseBehind, DEPTH, PAD_Y } from "./layout.js";

// Real weather in the windows. Off by default: it sends your IP address to ipapi.co for a
// rough location, then asks Open-Meteo for the current conditions there.
const WEATHER = false;
// Walking speeds in sprite px per ms, times the scene scale (A.S): the same pace at every window size. Each is
// what its walk cycle's planted foot covers (art-src/walksheet.py and, for four legs, quadwalk.py: travel per frame / frame time), so feet don't skate.
const pace = (v) => v * A.S;
const SEAT_SPOT = /^(desk$|couch$|class-|nest-|dock$|door$)/; // walk goals that lie inside a piece of furniture on purpose
const WALK = 0.042, CAT_WALK = 0.0219, PET_WALK = { mammoth: 0.0167, baby: 0.0096 }, TORTOISE_WALK = 0.0107;
// The lab's machines stand in the machine corner and act out their real state, read every 30 s
// by a read-only probe in the lab repo (GPU use, loaded models, TAMGA reachable, backup window).
// The machine corner is optional: it appears only on a computer where this probe script exists and has once
// answered with valid JSON (remembered in localStorage "office.machines"); elsewhere the corner is not drawn and
// the social area takes its room. See RECIPE.md for the JSON it expects.
const PULSE = "SAKRU-AI-LAB/scripts/lab-pulse.sh";
const MACHINES = ["m-mergen", "m-tulpar", "m-tengri", "m-tamga"];
// the machines reached over the network: the three a Herdr machine can stand on, each with its row of school desks
const REMOTE_MACHINES = MACHINES.filter((k) => k !== "m-mergen");
// MERGEN is the computer this office runs on, so the lab probe does not report it; this second, local probe does:
// the models loaded in its Ollama and the ones installed (raw /api/ps and /api/tags answers, or null), free memory in % (macOS memory_pressure), total
// memory in bytes, the 1-minute load average and the number of cores. Read-only; a part it cannot read stays -1.
const LOCAL_PROBE = `ps=$(curl -s -m 3 http://127.0.0.1:11434/api/ps 2>/dev/null); case "$ps" in '{'*) ;; *) ps=null;; esac
tg=$(curl -s -m 3 http://127.0.0.1:11434/api/tags 2>/dev/null); case "$tg" in '{'*) ;; *) tg=null;; esac
free=$(memory_pressure 2>/dev/null | sed -n 's/.*free percentage: \\([0-9]*\\)%.*/\\1/p')
printf '{"ps":%s,"tags":%s,"free":%s,"memTotal":%s,"load":%s,"ncpu":%s}' "$ps" "$tg" "\${free:--1}" "$(sysctl -n hw.memsize 2>/dev/null || echo -1)" "$(sysctl -n vm.loadavg 2>/dev/null | awk '{print $2+0}')" "$(sysctl -n hw.ncpu 2>/dev/null || echo -1)"`;
// LOCAL_PROBE's line → the record telemetry.js reads for "m-mergen" (same field names as the lab probe's nodes)
function localRecord(stdout) {
  let v; try { v = JSON.parse(stdout.trim()); } catch { return null; }
  if (!v || typeof v !== "object") return null;
  const n = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
  const ms = Array.isArray(v.ps?.models) ? v.ps.models : null;
  const total = n(v.memTotal), free = n(v.free), load = n(v.load), ncpu = n(v.ncpu);
  const mib = (b) => Math.round(b / 1048576);
  return {
    up: true,
    cpu: load != null && ncpu ? Math.min(100, Math.round((load / ncpu) * 100)) : -1,
    mem: total != null && free != null ? mib(total * (1 - Math.min(100, free) / 100)) : -1,
    memTotal: total != null ? mib(total) : -1,
    models: ms ? ms.length : -1,
    modelNames: ms ? ms.map((m) => m?.name).filter((x) => typeof x === "string") : [],
    modelMem: ms ? mib(ms.reduce((a, m) => a + (n(m?.size) ?? 0), 0)) : -1,
    installed: Array.isArray(v.tags?.models) ? v.tags.models.map((m) => m?.name).filter((x) => typeof x === "string" && x).sort().slice(0, 16) : null,
  };
}
// states whose picture reaches beyond the machine's body (the drinking raptor and its bowl, flames and pebbles):
// [x, y] in sprite px from the body's left foot to the picture's, so the machine never jumps between states
const MACHINE_SHIFT = { "m-tulpar-drink": [-8, 5], "m-tengri-overload": [-6, 3] };
const TIME_MODES = ["auto", "morning", "day", "sunset", "night"];
// Places in the world outside (art-src/world.png, fractions of the image): the lake creature's spot on the water,
// where the pterosaur flock glides (left of the volcano's smoke). Both are far away, so drawn at half / 60 % scale.
const WORLD = { lake: { x: 0.47, y: 0.665 }, flock: { x: 0.53, y: 0.27 } };
const NAP_AFTER = 10 * 60 * 1000;
const ALARM_AFTER = 5 * 60 * 1000;
const SWEAT_AFTER = 30 * 60 * 1000;
const MUGS_AFTER = 60 * 60 * 1000;
const PARTY_FINISHES = 3, PARTY_WINDOW = 5 * 60 * 1000, PARTY_LENGTH = 8 * 60 * 1000;
// The roast shrinks while they eat (full → half → a little → bones); after EAT_TIME the courier brings a fresh lamb.
const EAT_TIME = 6 * 60 * 1000, PLACE_TIME = 2500;
// The grill's own life: fresh meat goes on raw and cooks; nobody eats it for a long time and it chars, then
// catches fire; the mammoth calf puts it out with water from the jar (a trunk holds TRUNK of FIRE_HP, so a
// big fire takes two trips); the courier swaps burnt meat or bare bones for a fresh raw leg.
const COOK_TIME = 4 * 60 * 1000, STALE_TIME = 25 * 60 * 1000, CHAR_TIME = 4 * 60 * 1000;
const FIRE_HP = 100, TRUNK = 60, SNACK_TIME = 20 * 1000;
const BIRD_PERIOD = 42000;
const ROAST = ["counter", "counter-half", "counter-little", "counter-bones"];
const GRAD_BOW = 2500;
const COUCH_SEATS = 2;
const MIN_DESKS = 4;
// Changes on every load of this module: a reload can keep the view object (and its caches), so cached geometry and
// the collision grid are keyed on it too — new layout code always lays the room out afresh.
const LOAD_ID = `${Date.now()}-${Math.random()}`;
// Desk unit, in sprite px: the desk on the left, its long side running back up-right; whoever works there sits at that
// side, on the right, in full side view facing left. The monitor stands along the desk's far (left) edge, so the face we
// see of it, the screen, is the one turned to the sitter. seat: the sitter's anchor; stool: the middle of the stool;
// lift: how far up the desk's side (into the room) the stool stands; span: the whole unit, desk and stool.
const D2 = { unit: 52, deskX: 1, w: 35, h: 46, surface: 20, seat: 37, stool: 44.5, lift: 3, span: 51,
  // the middle of each desk's screen (px from the desk's left edge, px above the floor) and its half width: printed by art-src/deskscreen.py
  screens: { "desk-ang-a": [14, 31.5, 5], "desk-ang-b": [14.5, 30.5, 4.5] } };
// The classroom's smaller desks stand the same way: the pupil's anchor, from the slot's left edge.
const CLASS_SEAT = 28;
// …its desk's left edge from there, and each desk's mirror: the middle of the glass (px from the desk's left edge, px
// above the floor), its half width (printed by art-src/classdesks.py) and the colour it glows in after dark.
const CLASS_X = -4;
const MIRRORS = { tulpar: [11, 25, 4, "#9a9cf0"], tengri: [12, 27.5, 4.5, "#7fd0f0"], tamga: [11.25, 24.4, 4.25, "#6fe0b0"] };
const deskName = (i) => (i % 2 === 0 ? "desk-ang-a" : "desk-ang-b");
// Fire animations (own art): the wall torches' flame (w-torch-fx over w-torch-off) and the blaze on a burning grill
// (counter-fx over counter-charred). false = the older single-sprite flames (w-torch, counter-fire).
const FIRE_FX = true;
// Floor zones across the strip (fractions of the width): entrance, agents, social corner, machine room.
const ZONES = { entrance: 0.13, agents: 0.42, social: 0.27, machines: 0.18 };
const FRONT_ROW = 6;
const DAY = 86400000;
const CHAT = ["…", "🍖", "lgtm", "ateş?", "🦴", "ship it", "harika", "brb", "taş > kağıt", "🎉", "su?", "hmm", "🦕", "yont!"];
const PIZZA_CHAT = ["🍖", "nom", "but!", "🍖", "şölen!", "nom nom", "mangal!"];
const CODE = ["#7fd1b9", "#f2b866", "#9aa8ff", "#e88fb0"];
const CONFETTI = ["#e05252", "#e0b43d", "#58b368", "#3d8be0", "#9b6bdc", "#e05c8c"];
// Pictures on the wall; some have something to say.
const PICTURES = [["pic-cave", "SHIP IT"], ["pic-cave", "LGTM"], ["pic-cave", "AJANLARINIZA\nNAZİK OLUN"], ["pic-cave", "push --force?\nhayır."]];
// What fills the wall either side of the room when the strip is wide, in this order.
const WALL_FURNITURE = ["w-shelf", "w-totem", "w-drum", "w-shelf", "w-totem", "w-drum"];
const HANGING = ["hang-ivy", "hang-pink"];
const COURIER = "courier";
const HANDOVER_TIME = 8000; // ms the boss stands at a worker's desk with the job card
// Boxes, in sprite px: how far above the floor a desk's box reaches, and an intern's box.
const DESK_TOP = 96;
const INTERN_W = 30, INTERN_H = 44;
const STATUS = { working: "#3d8be0", blocked: "#e05252", done: "#58c26b", idle: "#9aa0aa", unknown: "#d9a441" };
// The sidebar's space colors (mods/my-spaces), by stored name.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };


// WMO weather codes (Open-Meteo) to what the windows show.
function weatherKind(code) {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 51) return "rain";
  if (code === 45 || code === 48) return "fog";
  if (code >= 2) return "clouds";
  return "clear";
}

function season(d) {
  const m = d.getMonth(), day = d.getDate();
  if ((m === 11 && day === 31) || (m === 0 && day <= 2)) return "newyear";
  if (m === 11) return "winter";
  if (m === 9 || (m === 10 && day <= 7)) return "halloween";
  if (m === 1 && day === 14) return "valentine";
  return null;
}

const rotate = (list, n) => list.map((_, i) => list[(i + n) % list.length]);
const clock = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
const remote = (address) => address.includes("/");
// At a desk you sit and type unless there's news: done and blocked stand up.
// (unknown: an agent program that reports no status stands by its desk, looking for a signal)
const sits = (status) => status !== "done" && status !== "blocked" && status !== "unknown";
const mugOf = (a) => {
  const names = `${a?.program?.key ?? ""} ${a?.app ?? ""}`;
  return Object.entries(A.MUGS).find(([k]) => names.includes(k))?.[1] ?? "t-mug";
};
// Live sub-agents under `addr`, however deep.
// One index per terminal list (rebuilt only when Herdr hands us a new list), walked iteratively with a visited set.
let KIDS = { all: null, by: new Map() };
const descendants = (all, addr) => {
  if (KIDS.all !== all) {
    const by = new Map();
    for (const k of all) if (k.state === "live" && k.parent) { if (!by.has(k.parent)) by.set(k.parent, []); by.get(k.parent).push(k); }
    KIDS = { all, by };
  }
  const out = [], seen = new Set([addr]), stack = [...(KIDS.by.get(addr) ?? [])];
  while (stack.length) {
    const k = stack.shift();
    if (seen.has(k.address)) continue;
    seen.add(k.address); out.push(k);
    stack.push(...(KIDS.by.get(k.address) ?? []));
  }
  return out;
};

function loadNumber(key) {
  try { return Number(localStorage.getItem(key)) || null; } catch { return null; }
}
function saveNumber(key, n) {
  try { localStorage.setItem(key, String(n)); } catch {}
}

export default class Office extends View {
  init(_props, cx) {
    this.size = { width: 1400, height: 250 };
    this.desk = {}; // address -> desk index, kept while the agent lives
    this.who = {}; // address -> which coworker they are, kept while the agent lives
    this.at = {}; // walker -> { spot, x, y, fromX, until, dur, face }
    this.seen = {}; // address -> what we knew last render: { status, who }
    this.idleSince = {};
    this.blockedSince = {};
    this.finishes = []; // when agents finished, for the pizza
    this.party = null; // { start }
    this.leaving = {}; // address -> who: closed agents on their way out
    this.kids = {}; // intern address -> { x, y, name } where it sat last render
    this.grads = {}; // intern address -> { x, y, name, start }
    this.away = [];
    this.hovered = null;
    this.weather = null;
    this.started = false;
    this.cat = { goal: "sit", desk: null, since: Date.now() };
    this.now = new Date();
    this.incident = loadNumber("office.incident") ?? Date.now();
    this.probeOn = loadNumber("office.machines") === 1; // the lab probe has answered here once (its machines stand in the corner)
    this.machinesOn = this.probeOn; // the corner is drawn: the probe's machines, else the machines added to Herdr
    saveNumber("office.incident", this.incident);
    cx.timer.every(30000, (cx) => { this.now = new Date(); cx.notify(); });
    this.pulse = null;
    if (!checking()) {
      const probe = (cx) => Promise.all([exec("sh", [`${home()}/${PULSE}`], { timeout: 20000 }),
        exec("sh", ["-c", LOCAL_PROBE], { timeout: 8000 }).then((l) => localRecord(l.stdout)).catch(() => null)])
        .then(([r, local]) => {
          // Kept as read; telemetry.js checks each machine on its own (a missing or unreadable part is "unknown").
          try {
            const v = JSON.parse(r.stdout.trim());
            this.pulse = v && typeof v === "object" ? v : null;
            if (this.pulse && local) this.pulse.mergen = local; // this computer's own reading (LOCAL_PROBE)
          } catch { this.pulse = null; }
          if (this.pulse && !this.probeOn) { this.probeOn = true; saveNumber("office.machines", 1); }
          // the machine cards' last 30 minutes (machinecard.js), kept across reloads
          if (this.pulseHist === undefined) { try { this.pulseHist = JSON.parse(localStorage.getItem("office.pulseHist") ?? "null"); } catch { this.pulseHist = null; } }
          this.pulseHist = addSample(this.pulseHist && typeof this.pulseHist === "object" ? this.pulseHist : {}, this.pulse, Date.now());
          try { localStorage.setItem("office.pulseHist", JSON.stringify(this.pulseHist)); } catch {}
          // lab events (a node down / back, fever, backup warning, a new bot PR) as notices in #ofis
          const le = labEvents(this.labState ?? null, this.pulse, Date.now(), TX.lab);
          this.labState = le.state;
          for (const e of le.events) this.post({ who: "lab", text: e.text, kind: "notice", good: e.good }, cx);
          // A new draft PR from an issue bot (count from the probe's botPRs): the courier brings a sealed tablet to the chief's desk.
          const n = readPulse(this.pulse).botPRs;
          if (n != null) {
            if (this.lastBotPRs != null && n > this.lastBotPRs) {
              // One courier trip per new PR; a second one waits until the first is out of the door.
              if (this.delivery) this.deliveryQueue = (this.deliveryQueue ?? 0) + (n - this.lastBotPRs);
              else { this.delivery = { start: Date.now() }; this.deliveryQueue = (this.deliveryQueue ?? 0) + (n - this.lastBotPRs - 1); }
            }
            this.lastBotPRs = n;
          }
          cx.notify();
        })
        .catch(() => { this.pulse = null; cx.notify(); });
      probe(cx);
      cx.timer.every(30000, (cx) => probe(cx));
    }
    cx.timer.every(9000, (cx) => { if (this.wanderCat()) cx.notify(); });
    // Orca (optional, only if /usr/local/bin/orca exists): watch the real worker list every 30 s (read-only) and tell handovers in #ofis.
    this.orca = null; // dispatchId -> { who, state, label }
    if (!checking()) {
      const watch = (cx) => exec("/usr/local/bin/orca", ["orchestration", "worker-list", "--environment", "local", "--json"], { timeout: 15000 })
        .then((r) => { try { const ws = JSON.parse(r.stdout)?.result?.workers ?? []; this.orcaWorkers = ws; this.orcaUpdate(ws, cx); } catch {} })
        .catch(() => {});
      watch(cx);
      cx.timer.every(30000, (cx) => watch(cx));
      // The morning check (Orca automation "SAKRU sabah kontrolu", PLAN-025): its latest run every 10 minutes,
      // read-only. Shown on TAMGA's card; a new run is told in #ofis (also when it failed — Orca calls it "completed").
      const ORCA = "/usr/local/bin/orca";
      const morning = async (cx) => {
        try {
          if (!this.morningId) {
            const l = JSON.parse((await exec(ORCA, ["automations", "list", "--json"], { timeout: 15000 })).stdout);
            const list = l?.result?.automations ?? l?.result ?? [];
            this.morningId = (Array.isArray(list) ? list : []).find((x) => /sabah kontrol/i.test(String(x?.name ?? x?.title ?? "")))?.id ?? null;
            if (!this.morningId) return;
          }
          const r = JSON.parse((await exec(ORCA, ["automations", "runs", "--id", this.morningId, "--limit", "1", "--json"], { timeout: 15000 })).stdout);
          const runs = r?.result?.runs ?? r?.result ?? [];
          const run = Array.isArray(runs) ? runs[0] : null;
          if (!run) return;
          const m = morningRun(run);
          const fresh = this.morning && this.morningRunId !== run.id;
          this.morning = m; this.morningRunId = run.id;
          if (fresh && m) this.post({ who: "lab", kind: "notice", good: m.ok,
            text: m.ok ? `🌅 ${TX.morning.title}: ${m.lines.join(" · ")}` : `⚠ ${TX.morning.title} ${TX.morning.failed}: ${m.error}` }, cx);
          cx.notify();
        } catch {}
      };
      cx.spawn(async (cx) => { await morning(cx); });
      cx.timer.every(600000, (cx) => { cx.spawn(async (cx) => { await morning(cx); }); });
    }
    // #ofis: the coworkers' mIRC-style channel (talk.js): pre-written lines, no model, no actions — plus real lab events
    // as -lab- notices (labevents.js, from the machine probe).
    this.ircLog = new IrcLog(150); // (unread = a line newer than the last one read: see irclog.js)
    this.irc = this.ircLog.lines;
    this.saying = {}; // character -> { text, until }
    if (!checking()) {
      cx.timer.every(26000, (cx) => {
        if (Math.random() < 0.8) this.say(T.scene(this.present ?? [], this.idleWho ?? []), cx);
      });
      cx.timer.every(47000, (cx) => {
        const k = ["cat", "mammoth", "baby"][Math.floor(Math.random() * 3)];
        if (Math.random() < 0.6) this.say(T.animal(k), cx);
      });
    }
    // Hunger: now and then someone idle walks over for a bite of the cooked roast.
    if (!checking()) {
      cx.timer.every(90000, (cx) => {
        const gr = this.grill, idle = (this.hereNow ?? []).filter((a) => a.status === "idle");
        if (gr?.stage === "cooked" && !this.party && !this.snack && idle.length && Math.random() < 0.4) {
          const a = idle[Math.floor(Math.random() * idle.length)];
          this.snack = { addr: a.address, until: Date.now() + SNACK_TIME };
          cx.notify();
        }
      });
      // The bird stretches its wings now and then: one lap of the room.
      cx.timer.every(150000, (cx) => { if (!this.reducedMotion && this.dayPart !== "night" && Math.random() < 0.5) { this.birdFly(Date.now(), cx); cx.notify(); } }); // (decoration: none under reduced motion)
      // The calf gets bored: water up, aim at the pterodactyl.
      cx.timer.every(60000, (cx) => {
        if (!this.mTask && !this.birdGoneToday() && Math.random() < 0.35) { this.mTask = { kind: "bird", phase: "toJar" }; cx.notify(); }
      });
    }
    // The family's little ones: the toddler crawls about, the mammoth calf trots after people and naps by the couch.
    this.critters = { baby: { since: 0 }, mammoth: { since: 0 } };
    cx.timer.every(13000, (cx) => { if (this.wanderCritters()) cx.notify(); });
    if (WEATHER) {
      this.refreshWeather(cx);
      cx.timer.every(30 * 60 * 1000, (cx) => this.refreshWeather(cx));
    }
  }

  refreshWeather(cx) {
    cx.spawn(async (cx) => {
      try {
        if (!this.where) {
          const r = await fetch("https://ipapi.co/json/");
          const j = await r.json();
          if (typeof j.latitude === "number") this.where = { lat: j.latitude.toFixed(1), lon: j.longitude.toFixed(1) };
        }
        if (!this.where) return;
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${this.where.lat}&longitude=${this.where.lon}&current=weather_code`);
        const j = await r.json();
        this.weather = weatherKind(j.current?.weather_code ?? 0);
        cx.notify();
      } catch {}
    });
  }

  // Desks are handed out once, lowest free first, so nobody swaps seats. Agents that
  // closed head for the door with a box.
  seat(list, door, cx) {
    const live = new Set(list.map((a) => a.address));
    for (const k of Object.keys(this.desk)) {
      if (live.has(k)) continue;
      const at = this.at[k];
      // (Orca visitors are not tracked like agents; their character is in `this.who`.)
      const whoLeaving = this.seen[k]?.who ?? (k.startsWith("orca:") ? this.who[k] : null);
      if (this.started && at && whoLeaving) {
        this.leaving[k] = whoLeaving;
        this.say([{ ...T.partLine(whoLeaving), delay: 0 }], cx);
        this.walk(`leave:${k}`, "door", door.x, door.y, pace(WALK), cx, this.posOf(at, Date.now()));
      }
      delete this.desk[k]; delete this.at[k]; delete this.idleSince[k]; delete this.blockedSince[k]; delete this.seen[k];
    }
    const taken = new Set(Object.values(this.desk));
    for (const a of list) {
      if (a.address in this.desk) continue;
      let i = 0;
      while (taken.has(i)) i++;
      this.desk[a.address] = i;
      taken.add(i);
    }
  }

  // Terminals that run an agent program but report no status (its hooks are not installed, or it has not been
  // heard from yet): they get a desk like everyone else, as "unknown" — standing by it, looking for a signal.
  unknownAgents(real) {
    const have = new Set(real.map((a) => a.pane));
    const tabs = {};
    for (const s of spaces()) for (const t of s.tabs ?? []) tabs[t.id] = { s, t };
    return panes().filter((p) => p.terminal && p.program?.agent && p.status == null && !have.has(p.pane)).map((p) => {
      const at = tabs[p.tab];
      return { address: p.terminal, pane: p.pane, space: at?.s.id ?? null, space_name: at?.s.name ?? "", tab: p.tab,
        tab_index: at?.t.index ?? 0, tab_name: at?.t.name ?? "", status: "unknown", since: null, app: p.app, program: p.program,
        title: p.title, pane_name: p.name, seq: 0, pinned: false, focused: p.focused };
    });
  }

  // Who each agent is: picked from the cast by their terminal address, moving on to the
  // next coworker when that one is already in today.
  cast(list) {
    const live = new Set(list.map((a) => a.address));
    for (const k of Object.keys(this.who)) if (!live.has(k)) delete this.who[k];
    const taken = new Set(Object.values(this.who));
    for (const a of list) {
      if (this.who[a.address]) continue;
      this.joined = [...(this.joined ?? []), a.address];
      // Roles: the agent program decides the character when that one is free.
      const prog = `${a?.program?.key ?? ""} ${a?.app ?? ""}`;
      // (an Orca worker is never the boss, whatever program it runs: the boss is who gave it the work)
      const role = Object.entries(A.ROLES).filter(([k]) => prog.includes(k)).flatMap(([, list]) => list)
        .find((who) => A.CAST.includes(who) && !taken.has(who) && !(who === A.BOSS && a.address.startsWith("orca:")));
      if (role) { this.who[a.address] = role; taken.add(role); continue; }
      let i = A.hashOf(a.address) % A.STAFF.length;
      for (let n = 0; n < A.STAFF.length && taken.has(A.STAFF[i]); n++) i = (i + 1) % A.STAFF.length;
      this.who[a.address] = A.STAFF[i];
      taken.add(A.STAFF[i]);
    }
  }

  // Since-when for idle and blocked, finishes for the pizza, and the incident sign.
  track(list, now, cx) {
    // the daily scorecard (scorecard.js): finishes, working time, waits per agent; saved at most every 30 s
    if (this.started) {
      if (this.score === undefined) { try { this.score = JSON.parse(localStorage.getItem("office.scorecard") ?? "null"); } catch { this.score = null; } }
      const prev = Object.fromEntries(Object.entries(this.seen).map(([k, v]) => [k, v?.status]));
      this.score = scoreObserve(this.score, list, prev, now - (this.scoreAt ?? now), new Date(now).toDateString());
      this.scoreAt = now;
      if (now - (this.scoreSaved ?? 0) > 30000) { this.scoreSaved = now; try { localStorage.setItem("office.scorecard", JSON.stringify(this.score)); } catch {} }
    }
    const changed = {};
    for (const s of spaces()) for (const t of s.tabs ?? []) changed[t.id] = t.changed_at;
    for (const a of list) {
      const was = this.seen[a.address]?.status;
      if (a.status !== "idle") delete this.idleSince[a.address];
      else this.idleSince[a.address] ??= changed[a.tab] ?? now;
      if (a.status !== "blocked") delete this.blockedSince[a.address];
      else this.blockedSince[a.address] ??= was === "blocked" || !was ? (changed[a.tab] ?? now) : now;
      if (this.started && a.status === "done" && was && was !== "done") { this.finishes.push(now); this.tally(now); }
      if (this.started && was && was !== a.status && (a.status === "done" || a.status === "blocked") && this.who[a.address])
        this.say(T.react(this.who[a.address], a.status, this.present ?? []), cx);
      if (this.started && was && was !== "blocked" && a.status === "blocked") this.notifyBlocked(a, now, cx);
      this.seen[a.address] = { status: a.status, who: this.who[a.address] };
    }
    this.finishes = this.finishes.filter((t) => now - t < PARTY_WINDOW);
    if (!this.party && this.finishes.length >= PARTY_FINISHES) {
      this.party = { start: now };
      this.finishes = [];
      cx.timer.after(PARTY_LENGTH + 50, (cx) => { this.party = null; cx.notify(); });
    }
    if (list.some((a) => a.status === "blocked") && now - this.incident > 60000) {
      this.incident = now;
      saveNumber("office.incident", now);
    }
  }

  // Starts a walk when a walker's spot changes; returns where it is heading now (the current straight leg).
  // `start`: where a new walker appears (the door), instead of at its spot. `hop`: a last jump off the floor
  // (the cat onto a desk). Paths come from the floor grid (nav.js): around furniture, people and other walkers.
  walk(key, spot, x, y, speed, cx, start, hop) {
    const now = Date.now();
    let at = this.at[key];
    const F = this.floor;
    // only seats (a chair, the couch, the nest, the hut) are goals inside furniture; any other place to stand moves
    // to the open floor beside it (a chat spot by the jar that falls into the stone tower)
    if (F && !hop && !SEAT_SPOT.test(spot)) ({ x, y } = F.standAt(x, y));
    const waitOver = at?.waitUntil && now >= at.waitUntil;
    // Requested destination (gx, gy) vs actual one (ex, ey): `alt` while the walker had to stop somewhere else (the
    // seat was taken, the way in blocked). Someone on an alternate spot keeps trying for the real one every 1.5 s.
    const retryAlt = at?.alt && now >= at.until && now - (at.altTry ?? 0) > 1500;
    if (at && at.spot === spot && at.gx === x && at.gy === y && !waitOver && !retryAlt) return this.leg(at, now, cx);
    if (retryAlt) at.altTry = now;
    const others = this.others(key, now);
    // Seat reservation: a goal inside a piece of furniture is a seat; it is claimed before setting off, and while
    // somebody else holds it this walker waits (never two heading for one seat). Anywhere else releases its seat.
    this.seats ??= new Seats();
    const seat = F && !hop && F.rects.some((r) => x >= r.x0 && x <= r.x1 && F.clampY(y) >= r.y0 && F.clampY(y) <= r.y1) ? seatId(x, F.clampY(y)) : null;
    let mine = seat ? this.seats.claim(seat, key) : (this.seats.release(key), true);
    // …and nobody sits down on a seat somebody is still physically on (their claim may already be gone because they
    // were sent elsewhere — getting up takes a moment): wait until they are off it.
    if (seat && mine && F) {
      const sy = F.clampY(y);
      mine = !Object.entries(this.at).some(([k, o]) => {
        if (k === key || !o?.pts) return false;
        const p = this.posOf(o, now);
        return Math.abs(p.x - x) < F.rx * 0.7 && Math.abs(p.y - sy) < F.ry;
      });
    }
    if (!at && !start) {
      // Appearing in place (first draw): on its own spot if it is free, else on the nearest open floor beside it
      // (never on top of somebody, never inside furniture it does not own), marked as not there yet.
      const want = { x, y };
      // (a seat held by someone else: beside it, as not there yet)
      const end = hop ?? (F ? (mine ? F.freeSpot(want, others.taken) : null) ?? F.openSpotNear(want, others.taken) ?? want : want);
      const alt = !hop && Math.hypot(end.x - x, end.y - y) > 2;
      at = this.at[key] = { spot, gx: x, gy: y, ex: end.x, ey: end.y, hop, pts: [{ x: end.x, y: end.y, t: 0, top: Boolean(hop) }], until: 0, face: 1, alt };
      return this.leg(at, now, cx);
    }
    const fresh = !at || Boolean(at.outside); // (outside: came to the door, no way in yet)
    // New arrivals come through the door one at a time (~0.9 s apart), so two never appear on the same spot.
    let t0 = now;
    if (fresh) { t0 = Math.max(now + 80, this.doorSlot ?? 0); this.doorSlot = t0 + 900; }
    let from = at && !fresh ? this.posOf(at, now) : { x: start?.x ?? at.pts[0].x, y: start?.y ?? at.pts[0].y };
    const lead = [];
    if (at?.hop && Math.abs(from.y - at.hop.y) < 1) {
      // Down from the desk first, back to where the jump started.
      lead.push({ x: from.x, y: from.y, t: t0, top: true });
      from = { x: at.ex ?? at.gx, y: at.ey ?? at.gy };
    }
    const tStart = lead.length ? t0 + 350 : t0;
    let pts = null;
    let goal = { x, y }, why = null; // (why: shown by the 🐞 view beside someone who waits)
    try {
      if (F) {
        // Rule: nobody walks through anybody, and nobody ends up standing inside someone else.
        if (!mine) throw new Error("seat held by someone else"); // wait (and settle beside it after a few tries)
        goal = hop ? goal : F.freeSpot({ x, y: F.clampY(y) }, others.taken);
        if (!goal) throw new Error("no free spot");
        // The spot itself is taken (the walker gets the place beside it): an animal resting on it makes way. (The
        // mammoth calf napping at the couch's end lay on the grill's serving spot: the courier stood beside it with
        // the meat for good, and nobody could eat.)
        if (!hop && Math.hypot(goal.x - x, goal.y - F.clampY(y)) > 2 && !["cat", "mammoth", "baby", "tortoise"].includes(key)) this.nudgeAnimals({ x, y }, cx, true);
        // a long walk that keeps running out of planning time gets more on each try (10 ms more per cut, up to 40)
        pts = F.plan({ x: from.x, y: F.clampY(from.y) }, { x: goal.x, y: F.clampY(goal.y) }, speed, tStart, others.movers, others.still,
          Math.min(40, 10 * (at?.cuts ?? 0)));
      }
    } catch (e) { pts = null; why = e.message; }
    if (F && pts && at) at.cuts = 0;
    // (a search cut short by time counts towards more time next try; after 5 such cuts it is a real failure)
    if (F && !pts && F.fail === "busy" && F.timeCut && at) at.cuts = (at.cuts ?? 0) + 1;
    if (F && !pts && F.fail === "busy" && at && (at.cuts ?? 0) <= 5) {
      // Not this walker's failure: the frame's planning budget went to walkers planned before it. Try again in the
      // next frames without counting a failed attempt (counted failures send it to an alternative spot).
      at.waitUntil = now + 120; if (at.outside) at.hiddenUntil = now + 400; at.gx = x; at.gy = y; at.spot = spot;
      cx.timer.after(140, (cx) => cx.notify());
      return this.leg(at, now, cx);
    }
    if (F && !pts) {
      // No free way right now: stay put and try again shortly. Animals near the goal make way; after a few tries
      // the walker settles for the nearest open floor beside the goal (never through anybody).
      const waits = (at && at.gx === x && at.gy === y ? at.waits ?? 0 : 0) + 1;
      if (waits >= 2 && !["cat", "mammoth", "baby", "tortoise"].includes(key)) this.nudgeAnimals({ x, y }, cx);
      if (waits >= 5) {
        const alt = F.openSpotNear({ x, y: F.clampY(y) }, others.taken);
        const p2 = alt && F.plan({ x: from.x, y: F.clampY(from.y) }, alt, speed, tStart, others.movers, others.still);
        if (p2) {
          at = this.at[key] = { spot, gx: x, gy: y, ex: alt.x, ey: alt.y, pts: [...lead, ...p2], until: p2[p2.length - 1].t, face: at?.face ?? 1, alt: true, hiddenUntil: fresh ? t0 : 0 };
          return this.leg(at, now, cx);
        }
      }
      const here = { x: from.x, y: from.y, t: now };
      at = this.at[key] = { spot, gx: x, gy: y, hop: at?.hop, pts: [...lead, here], until: 0, face: at?.face ?? 1, waitUntil: now + 1200, waits, why: why ?? F.fail, cuts: at?.cuts,
        // a newcomer with no way in yet waits outside: unseen, and not standing in the doorway in everybody's way
        outside: fresh, hiddenUntil: fresh ? now + 1600 : 0 };
      cx.timer.after(1250, (cx) => cx.notify());
      return this.leg(at, now, cx);
    }
    // No floor yet: straight there, as before.
    pts ??= [{ x: from.x, y: from.y, t: tStart }, { x, y, t: tStart + Math.max(400, Math.hypot(x - from.x, y - from.y) / speed) }];
    if (F && Math.abs(from.y - pts[0].y) > 0.5) pts.unshift({ x: from.x, y: from.y, t: tStart - 1 });
    const last = pts[pts.length - 1];
    if (F && !hop && Math.abs(last.y - goal.y) > 0.5) pts.push({ x: goal.x, y: goal.y, t: last.t + 200 });
    if (hop) pts.push({ x: hop.x, y: hop.y, t: pts[pts.length - 1].t + 350, top: true });
    const all = [...lead, ...pts];
    const endPt = pts[pts.length - 1 - (hop ? 1 : 0)];
    at = this.at[key] = { spot, gx: x, gy: y, ex: endPt.x, ey: endPt.y, hop, pts: all, until: all[all.length - 1].t, face: at?.face ?? 1,
      hiddenUntil: fresh ? t0 : 0, alt: !hop && Math.hypot(endPt.x - x, endPt.y - y) > 2 };
    if (spot === "door" || fresh) this.doorUntil = Math.max(this.doorUntil ?? 0, fresh ? t0 + 1800 : at.until);
    if (F && !hop) this.yieldTo(key, endPt, at.until, now, cx);
    return this.leg(at, now, cx);
  }

  // Everyone else on the floor for `key`: who is walking (their timed paths), who is standing (their spots), and
  // every spot that is taken now or will be once the walkers arrive.
  others(key, now) {
    const movers = [], still = [], taken = [];
    for (const [k, o] of Object.entries(this.at)) {
      if (k === key || !o.pts || o.outside || o.hop && now >= o.until) continue; // (a cat asleep up on a desk is not in the way)
      const end = o.pts[o.pts.length - 1];
      if (now < o.until) { movers.push({ pts: o.pts }); taken.push({ x: end.x, y: end.y }); }
      else { const p = { x: end.x, y: end.y }; still.push(p); taken.push(p); }
    }
    return { movers, still, taken };
  }

  // Someone just picked a spot to stand on: anybody whose remaining path crosses it after they get there walks
  // around instead (re-planned from where they are now).
  yieldTo(key, spot, arrive, now, cx) {
    const F = this.floor;
    for (const [k, o] of Object.entries(this.at)) {
      if (k === key || !o.pts || now >= o.until || o.hop) continue;
      let hit = false;
      for (let t = Math.max(now, arrive); t <= o.until && !hit; t += 120) {
        const p = Floor.at(o.pts, t);
        hit = p && Math.abs(p.x - spot.x) < F.rx && Math.abs(p.y - spot.y) < F.ry;
      }
      if (!hit) continue;
      const others = this.others(k, now);
      const from = this.posOf(o, now);
      const pts = F.plan({ x: from.x, y: F.clampY(from.y) }, { x: o.ex ?? o.gx, y: F.clampY(o.ey ?? o.gy) },
        (Math.hypot(o.pts[o.pts.length - 1].x - o.pts[0].x, o.pts[o.pts.length - 1].y - o.pts[0].y) / Math.max(1, o.until - o.pts[0].t)) || pace(WALK),
        now, others.movers, others.still);
      if (pts) { o.pts = pts; o.until = pts[pts.length - 1].t; o.armed = null; }
      else { o.pts = [{ x: from.x, y: from.y, t: now }]; o.until = 0; o.waitUntil = now + 1200; cx.timer.after(1250, (cx) => cx.notify()); }
    }
  }

  // Standing still right beside a goal that is taken (`alt`), within `r` px of it (depth counts double): near enough
  // for work done standing — hand the meat over, sweep, spray. Without this, three who each stood on or beside
  // another's spot at the grill (courier, tortoise, mammoth calf) waited for each other for good.
  beside(at, now, r) {
    if (!at || !at.alt || now < at.until || at.waitUntil) return false;
    const p = this.posOf(at, now);
    return Math.hypot(p.x - at.gx, (p.y - at.gy) * 2) < r;
  }

  // Where a walker is right now, between the points of its path.
  posOf(at, now) {
    if (!at.pts) return { x: at.x, y: at.y };
    return Floor.at(at.pts, now) ?? at.pts[at.pts.length - 1];
  }

  // The leg being walked now: `x, y` its end, `fromX, fromY` its start, `dur` how long it takes, `cy` the depth
  // right now (for drawing order). Asks for a redraw when the leg ends so the next one starts.
  leg(at, now, cx) {
    const pts = at.pts;
    let i = pts.findIndex((p) => p.t > now);
    if (i < 0) i = pts.length - 1;
    const b = pts[i], a = pts[Math.max(0, i - 1)];
    Object.assign(at, { x: b.x, y: b.y, fromX: a.x, fromY: a.y, dur: i > 0 ? Math.max(1, b.t - a.t) : 1 });
    at.cy = this.posOf(at, now).y;
    if (b.x !== a.x) at.face = Math.sign(b.x - a.x);
    if (now < b.t && at.armed !== b.t) {
      at.armed = b.t;
      cx.timer.after(b.t - now + 15, (cx) => cx.notify());
    }
    // crossing another thing's depth mid-leg (behind a desk → in front of it): redraw right then, so the draw order
    // follows the walker instead of waiting for the leg's end (one pending wake per leg)
    if (i > 0 && now < b.t && this.depthLines?.length) {
      const tc = nextCrossing(a.y, b.y, a.t, b.t, now + 20, this.depthLines);
      if (tc != null && at.depthWake !== tc) { at.depthWake = tc; cx.timer.after(Math.max(16, tc - now + 16), (cx) => cx.notify()); }
    }
    return at;
  }

  // The floor for this frame: every footprint on it, inflated so walkers keep their distance.
  buildFloor(g, W, H, here, all, deskCount) {
    const S = g.S;
    const F = new Floor(W, g.door.y - 2 * S, H - 2 * S, 3 * S, 11 * S, 5 * S); // personal space: 22 px across, 10 px in depth
    const padX = 7 * S, padY = PAD_Y * S;
    // Everything behind the corridor stands against the wall: its footprint reaches back to it, so nobody squeezes
    // through the sliver of floor between a desk or the couch and the wall (they seemed to walk through the piece).
    const put = (x, w, base, depth, shadow, entry) =>
      F.put(x, w, base, base <= g.corridor.y0 && entry !== "back" ? Math.max(depth, base - F.top) : depth, padX, padY, shadow, entry);
    // A desk unit: stool + desk, about 11 sprite px deep.
    for (const i of g.deskIdx) {
      const d = g.deskPos(i);
      put(d.x + (D2.deskX + 1) * S, (D2.span - 3) * S, d.y, DEPTH.desk * S);
    }
    const at = g.at;
    const prop = (key, w, depth) => { if (at[key] != null) put(at[key], w, g.base[key], depth); };
    prop("counter", A.w("counter"), DEPTH.counter * S);
    prop("cooler", A.w("cooler"), DEPTH.cooler * S);
    prop("couch", A.w("couch-lavender"), DEPTH.couch * S);
    prop("tree", A.w("cattree"), DEPTH.tree * S);
    if (A.SIZE["t-dinonest"]) prop("dinonest", A.w("t-dinonest"), DEPTH.dinonest * S);
    if (A.SIZE["t-tortoisehome"]) prop("tortoisehome", A.w("t-tortoisehome"), DEPTH.tortoisehome * S);
    prop("plantL", A.w("fig") * 0.45, DEPTH.plantL * S); // footprint = the pot (the fronds are high above)
    if (A.SIZE["palm"]) prop("plantS", A.w("palm") * 0.4, DEPTH.plantS * S);
    prop("umbrellas", A.w("umbrellas"), DEPTH.umbrellas * S);
    if (A.SIZE["hearth"]) prop("hearth", A.w("hearth"), DEPTH.hearth * S);
    // the classroom: each school desk with its seat (the seat is a goal inside it, so it is reserved like a desk's)
    // (the front row stands right before the back row, so the back row is reached from behind)
    for (const c of g.classroom ?? []) put(c.x + 2 * S, 38 * S, c.y, 9 * S, true, c.back ? "back" : "front");
    for (const m of this.shroomSpots(g)) put(m.x + 2 * S, A.w("t-glowshrooms") - 4 * S, m.base, DEPTH.shrooms * S, false);
    if (this.machinesOn) for (const m of this.mkeys ?? []) prop(m, A.w(`${m}-idle`) * (g.mScale ?? 1), DEPTH.machine * S);
    for (const a of here) {
      const n = Math.min(3, descendants(all, a.address).length);
      if (!n || this.desk[a.address] == null) continue;
      const d = g.deskPos(this.desk[a.address]);
      // where interns() draws them (a back desk's stays behind the corridor on a shallow floor)
      const ib = d.back && g.corridor ? Math.min(d.y + 3 * S, g.corridor.y0 - PAD_Y * S) : d.y + 3 * S;
      put(d.x + D2.deskX * S, (n - 1) * 13 * S + INTERN_W * S, ib, DEPTH.interns * S, false);
    }
    return F;
  }


  // Where everything stands. The room is laid out left to right and centered; when the
  // strip is too narrow for all of it, the extras by the door and the couch go first.
  // Where everything stands, in shallow 2.5D. The floor is a deep band (back wall → front edge) split into zones:
  // entrance 10 % (door, umbrellas, plant, the tortoise's corner), agents 60 % (desks in two staggered rows, so
  // neighbours never stand in front of each other), social 16 % (couch at the back, grill and water jar in front),
  // machines 14 % (two at the back, one in front, room left for more). Every piece has its own depth (`base`).
  geometry(W, H, deskCount) {
    const P = A.P, S = A.S;
    const floorY = H - 30; // the front row's feet (their nameplates end ~11 px above the strip's bottom edge)
    const depth = Math.max(100, Math.min(170, Math.round(H * 0.46)));
    const wallBottom = H - depth - 8;
    const wallBase = wallBottom + 2 * P; // where things against the back wall stand
    // five depth lanes (layout.js planLanes): wall-side, rear desks, the walking corridor, social, front desks
    const L = planLanes({ wallBottom, floorY, S });
    const [lane1, lane2, lane3, lane4] = L.lanes;
    const backY = baseBehind(L, lane2, S); // the back row's feet (lane 2, never reaching into the corridor)
    const midY = lane3;                    // the corridor (walking only: nothing solid stands here)
    // Zones from constraints (layout.js): never past the strip's edges; desks paged when they cannot all fit.
    const cols = Math.max(deskCount, MIN_DESKS);
    const widest = (m) => Math.max(...Object.keys(A.SIZE).filter((k) => k.startsWith(`${m}-`) && !k.endsWith("-l") && !MACHINE_SHIFT[k]).map((k) => A.SIZE[k][0])) * S;
    const plan = planZones({ W, S, cols, machinesOn: this.machinesOn, unit: D2.unit, door: A.w("door"),
      hearth: A.SIZE["hearth"] ? A.w("hearth") : 0, plantPot: A.w("fig") * 0.45, couch: A.w("couch-lavender"),
      social: A.w("couch-lavender") + A.w("counter") + A.w("cooler") + A.w("cattree") + (A.SIZE["t-dinonest"] ? A.w("t-dinonest") : 0) + 40 * S,
      machineWidths: (this.mkeys ?? []).map(widest), tabletW: 70, labelW: 62 });
    const { xA, xS, xM, colW, perPage, pages, compact } = plan;
    const unitW = D2.unit * S;
    const page = Math.max(0, Math.min(pages - 1, this.deskPage ?? 0));
    this.deskPage = page;
    const pageStart = page * perPage, deskIdx = Array.from({ length: Math.min(perPage, cols - pageStart) }, (_, j) => pageStart + j);
    // the page's desks start right after the hearth (left-aligned in the agents zone)
    const x0d = xA;
    const deskPos = (i) => ({ x: Math.round(x0d + (i - pageStart) * colW), y: i % 2 === 0 ? backY : floorY, back: i % 2 === 0 });
    const seat = (i) => { const d = deskPos(i); return { x: d.x + D2.seat * S, y: d.y }; };
    const deskRect = (i) => { const d = deskPos(i); return { left: d.x + D2.deskX * S, w: D2.w * S, top: d.y - D2.surface * S, base: d.y }; };
    const at = {}, base = {};
    const place = (key, x, y) => { at[key] = Math.round(x); base[key] = Math.round(y); };
    // entrance
    // the plant in the back-left corner, the door beside it, the hearth beside the door (compact: the door alone)
    const potW = A.w("fig") * 0.45;
    const cornerPlant = !compact && xA >= potW + A.w("door") + 6 * S + (A.SIZE["hearth"] ? A.w("hearth") : 0);
    const doorX = cornerPlant ? Math.round(plan.margin + potW + 2 * S) : Math.max(10, Math.round(xA / 2 - A.w("door") / 2 - 10 * S));
    place("door", doorX, wallBase);
    // a stone hearth against the wall beside the door (else, where there is no room for it, the spear stand)
    if (!compact && A.SIZE["hearth"] && doorX + A.w("door") + 2 * S + A.w("hearth") < xA - 2 * S) place("hearth", doorX + A.w("door") + 2 * S, wallBase + 8 * S);
    else if (doorX + A.w("door") + 4 * S + A.w("umbrellas") < xA - 4 * S) place("umbrellas", doorX + A.w("door") + 4 * S, wallBase + 2 * S);
    if (cornerPlant) place("plantL", plan.margin, wallBase + 4 * S);
    // the front-left corner: the cleaning tortoise's hut, and Dino's nest right beside it
    const hutW = A.SIZE["t-tortoisehome"] ? A.w("t-tortoisehome") : 0;
    if (hutW) place("tortoisehome", 6 * S, baseInFront(L, floorY - 2 * S, DEPTH.tortoisehome, S));
    // social, in depth: couch and cat tree at the back, the water jar on its rug in the middle (people chat in a ring
    // around it), the grill at the front, Dino's nest by the couch; the bird's nest-cage hangs on the wall above.
    const sw = xM - xS;
    place("couch", xS + 8 * S, backY - 6 * S);
    // (no machine corner: the palm stands in the right corner, so the tower and nest step left of it)
    const cornerPad = !this.machinesOn && A.SIZE["palm"] ? A.w("palm") * 0.4 + 10 * S : 0;
    const couchEnd = xS + 8 * S + A.w("couch-lavender");
    const treeW = A.w("cattree"), nestW = A.SIZE["t-dinonest"] ? A.w("t-dinonest") : 0, coolerW = A.w("cooler");
    // Where the daylight from each window lands on the floor (light.js backLight: the shaft slants 26·S to the right
    // and its patch lies just in front of the wall). The windows come from the previous render's wall (room() draws
    // them after this); when they move, room() asks for one more render.
    const beams = (this.windowRects ?? []).map((r) => Math.round(r.x + r.w / 2 + 26 * S)).sort((a, b) => a - b);
    const patchY = lane1; // lane 1: the floor patch of window light, close to the wall
    // the water jar stands back, in the first patch of light right of the couch; the stone tower in the next one,
    // with Dino's nest on the tower's right
    // Along the wall after the couch: the grill, the stone tower, the water jar (with the nest on its right), as far as
    // they fit. Decided from the zones alone, never from the windows: the clock and the board hang by the grill and the
    // windows around them, so a grill placed by the jar (placed by a window) made the furniture hop after a reload.
    const grillX = couchEnd + 6 * S, grillEnd = grillX + A.w("counter");
    const towerMid = !compact && grillEnd + treeW + 60 * S + coolerW + nestW + 24 * S <= xM;
    const grillBack = towerMid || grillEnd + 66 * S + coolerW + 20 * S <= xM;
    const jarMin = (towerMid ? grillEnd + treeW + 60 * S : grillBack ? grillEnd + 66 * S : couchEnd + 24 * S) + coolerW / 2;
    const jarMax = xM - (towerMid ? nestW + 24 * S : 20 * S) - coolerW / 2;
    const jarBeam = beams.find((bx) => bx >= jarMin && bx <= jarMax);
    const towerBeam = jarBeam != null ? beams.find((bx) => bx > jarBeam + 70 * S && bx + treeW / 2 + 2 * S + nestW < xM - cornerPad - 4 * S) : null;
    const jarX = jarBeam ?? (grillBack ? Math.max(jarMin, Math.min(jarMax, xS + sw * 0.56)) : xS + sw * 0.56);
    // tower and nest only where they clear the couch (compact strips leave them out)
    let treeX = xM - treeW - 10 * S - cornerPad - nestW - 2 * S;
    if (towerBeam != null) treeX = Math.round(towerBeam - treeW / 2);
    const nestX = treeX + treeW + 2 * S;
    if (!compact && treeX > couchEnd + 4 * S) {
      place("tree", treeX, baseBehind(L, patchY, S));
      // Dino's nest on the floor right beside the stone tower, on its right
      if (nestW) place("dinonest", nestX, baseBehind(L, patchY + 6 * S, S));
    }
    // (owner, 2026-12-29: the jar stands in front of the corridor, on lane 4, not at the wall; same x as before.
    // Its rug, the chat ring and the calf's filling place all follow base.cooler.)
    place("cooler", Math.round(jarX - coolerW / 2), baseInFront(L, lane4, DEPTH.cooler, S));
    // the grill at the social area's front left, clear of the chat ring round the jar (whose back-left place used
    // to fall right behind it, hiding whoever stood there)
    const ringLeft = jarX - 62 * S;
    // (and a step clear of the last desk on the left)
    // Against the wall between the couch and the chat ring where there is room: everyone walks past in front of it.
    // (In the front lane whoever took the corridor passed behind the bowl and seemed to walk through it.)
    if (grillBack) place("counter", grillX, backY);
    // else lane 4 (social), moved forward as far as its footprint needs to leave the corridor clear
    else place("counter", Math.round(Math.max(xS + 14 * S, Math.min(Math.max(xS + sw * 0.16, couchEnd - 4 * S), ringLeft - A.w("counter") - 6 * S))), baseInFront(L, lane4, DEPTH.counter, S));

    // The stone tower: halfway between the grill and the water jar, against the wall (else it stays right of the jar).
    if (at.tree != null && towerMid) place("tree", (grillEnd + at.cooler - treeW) / 2, baseBehind(L, patchY, S));

    if (this.portraitAt != null) place("birdnest", this.portraitAt + 102, 12 + A.h("w-birdnest"));
    else place("birdnest", Math.round(xS + sw * 0.40), wallBottom - 8 * S);
    // machines: side by side on one baseline (none in front of another), captions above; scaled to fit the zone
    // machines: side by side on one baseline at the plan's scale (from each one's widest frame, so no animation
    // spills over); in compact mode only their tablets show (machines() draws them stacked in the corner)
    const mGap = 6 * S, mScale = plan.mScale;
    let mx = xM + plan.margin;
    // each machine centred in its slot (slot >= its caption tablet, so captions never touch)
    const mSlot = {};
    if (this.machinesOn && !plan.machinesCompact) this.mkeys.forEach((m) => {
      const sw = Math.max(widest(m) * mScale, plan.labelW);
      // (rear lane, like the back desks: lane 3 stays a corridor)
      // (the last row: against the back wall, parallel to it; the wall's windows and pictures keep clear, room())
      place(m, Math.round(mx + (sw - widest(m) * mScale) / 2), wallBase + (DEPTH.machine + 2) * S); mSlot[m] = { x: mx, w: sw }; mx += sw + mGap;
    });
    // The classroom (only with machines added to Herdr): school desks in two rows of up to three in front of the
    // machine corner, the front row first, the back row a step to the right (the room's slight angle). The people
    // of plain shells on those machines sit here, each column at the desks of the machine above it (classroom()).
    const classroom = [];
    if ((this.hosts ?? []).length && !compact) {
      // (the desks start under the first networked machine: MERGEN, this computer, has none in front of it)
      const unit = 40 * S, gapC = 6 * S, x0c = mSlot[this.mkeys.find((k) => REMOTE_MACHINES.includes(k))]?.x ?? xM + plan.margin, x1c = W - plan.margin - 4 * S;
      const n = Math.max(0, Math.min(3, Math.floor((x1c - x0c - 8 * S + gapC) / (unit + gapC))));
      // (the back row reaches into the corridor here: at the room's right end nobody needs to pass through)
      [floorY, floorY - 15 * S].forEach((y, r) => {
        for (let k = 0; k < n; k++) {
          // (MERGEN is this computer: no shells open "on" it, so it has no school desks)
          const m = (this.mslots ?? []).filter((sl) => REMOTE_MACHINES.includes(sl.key))[k];
          classroom.push({ x: Math.round(x0c + (r === 1 ? 8 * S : 0) + k * (unit + gapC)), y, back: r === 1,
            look: (m?.key ?? REMOTE_MACHINES[k]).slice(2), host: m?.host?.name ?? null });
        }
      });
    }
    // a tall palm in a stone pot in the back corner behind the machines (they stand in front of it)
    // (not with the machine corner: the machines stand against that wall now, the palm would hide the last one)
    if (!compact && A.SIZE["palm"] && !(this.machinesOn && !plan.machinesCompact)) place("plantS", Math.round(W - A.w("palm") * 0.4 - 8 * S), backY - 12 * S);
    return {
      P, S, floorY, backY, midY, wallBottom, wallBase, lanes: L.lanes, corridor: L.corridor, slot: colW, x0: xA, deskPos, seat, deskRect, at, base, mScale,
      grillBack, deskIdx, page, pages, perPage, compact, machinesCompact: plan.machinesCompact, classroom, plateMax: plan.plateMax, mSlot, tabletsX: plan.tabletsX,
      deskCenter: (i) => deskPos(i).x + unitW / 2,
      zones: { xA, xS, xM }, nestByPortrait: this.portraitAt != null,
      zoneX: at.counter, coolerX: at.cooler, couchX: at.couch, doorX: at.door, start: 0, end: W,
      door: { x: at.door + A.w("door") / 2, y: wallBase + 2 * S },
    };
  }


  // Double-click on the dino: if it sleeps it wakes up. With the toddler about it runs to her (and the licking
  // scene follows by itself when it gets there: she cries, her mother comes and carries her out); without her it
  // goes to its own nest beside the stone tower and sleeps there, from a desk or wherever it is.
  dinoCommand(cx) {
    const g = this.g;
    if (!g) return;
    const c = this.cat, now = Date.now();
    const asleep = (c.goal === "sleep" || c.goal === "nest") && !(now < (this.at.cat?.until ?? 0));
    const lines = asleep ? [{ who: "cat", text: "/me gözlerini ovuşturup uyanıyor 🥱", delay: 0 }] : [];
    const b = this.critters.baby;
    if (this.babyHere() && !this.babyScene && b?.x != null) {
      const cp = this.at.cat ? this.posOf(this.at.cat, now) : { x: b.x };
      this.cat = { goal: "baby", desk: null, since: now, side: cp.x <= b.x ? -1 : 1 };
      lines.push({ who: "cat", text: "/me bebeği görüp kuyruğunu sallayarak koşuyor 🦖💨", delay: asleep ? 1200 : 0 });
    } else if (g.at.dinonest != null) {
      this.cat = { goal: "nest", desk: null, since: now };
      lines.push({ who: "cat", text: "/me esneyip yuvasına doğru yürüyor 💤", delay: asleep ? 1200 : 0 });
    }
    if (lines.length) this.say(lines, cx);
    cx.notify();
  }

  // Picks the cat's next stop: a nap on an empty desk, or a sit somewhere on the floor.
  wanderCat(force = false) {
    const g = this.g;
    if (!g) return false;
    const c = this.cat;
    if (force) { const sp = this.safeSpot(g); if (sp) { this.cat = { goal: "sit", desk: null, x: sp.x, since: Date.now() }; return true; } }
    if (c.goal === "sleep" && this.away.includes(c.desk) && Date.now() - c.since < 60000) return false;
    if (c.goal === "nest" && Date.now() - c.since < 180000) return false; // a proper nap in its own nest
    if (c.goal === "baby" && Date.now() - c.since < 30000 && !this.babyScene) return false; // on its way to the toddler
    const r = Math.random();
    // its own nest beside the stone tower: its favourite place to sleep
    if (g.at.dinonest != null && r < (this.dayPart === "night" ? 0.9 : 0.4)) { // (at night: nearly always its nest)
      this.cat = { goal: "nest", desk: null, since: Date.now() };
    } else if (this.away.length && r < 0.65) {
      this.cat = { goal: "sleep", desk: this.away[Math.floor(Math.random() * this.away.length)], since: Date.now() };
    } else {
      const span = g.zones.xM - g.x0;
      this.cat = { goal: "sit", desk: null, x: Math.round(g.x0 + Math.random() * span), since: Date.now() };
    }
    return true;
  }

  // The visiting Orca workers as agent-like records (no pane: clicks do nothing; hover shows the card).
  orcaFakes() {
    return Object.entries(this.orcaVisitors ?? {}).map(([id, v]) => {
      const key = v.agent.split("/")[0] || "opencode";
      return { address: `orca:${id}`, status: v.phase === "work" ? "working" : "done", pane: null, tab: null, space: null,
        space_name: "Orca", tab_name: v.label, title: `Orca iş kartı: ${v.label}`, program: { key, name: key }, app: key, focused: false };
    });
  }

  // New, finished and failed Orca workers since the last look. The first look only takes stock (no old news).
  orcaUpdate(workers, cx) {
    const first = this.orca == null;
    const seen = this.orca ?? {};
    const next = {};
    for (const w of workers) {
      const id = w.dispatchId;
      if (!id) continue;
      const who = this.who[`orca:${id}`] ?? T.orcaWho(w.agent); // (who plays it in the office, if it is in)
      const label = String(w.workspace ?? "").split("/").pop() || "iş";
      const st = w.outcome === "in_progress" || w.liveness === "live" && !["succeeded", "failed"].includes(w.state) ? "busy"
        : w.state === "succeeded" ? "done" : w.state === "failed" ? "failed" : "other";
      next[id] = { who, state: st, label };
      // The worker comes to the office while it works (also on the first look); a finished one delivers its tablet.
      this.orcaVisitors ??= {};
      if (st === "busy" && !this.orcaVisitors[id]) this.orcaVisitors[id] = { agent: String(w.agent ?? ""), label, phase: "work" };
      if (st === "done" && this.orcaVisitors[id]?.phase === "work") this.orcaVisitors[id].phase = "deliver";
      if ((st === "failed" || st === "other") && this.orcaVisitors[id]) delete this.orcaVisitors[id];
      if (first) continue;
      const was = seen[id]?.state;
      // a new job: the boss gets up and takes the card to the worker's desk (handoverTick says the lines there)
      if (!was && st === "busy") {
        if (Object.values(this.who).includes(A.BOSS)) (this.handovers ??= []).push({ id, who, label, since: Date.now() });
        else this.say(T.orcaEvent("start", who, label), cx);
      }
      else if (was === "busy" && st === "done") this.say(T.orcaEvent("done", who, label), cx);
      else if (was === "busy" && st === "failed") this.say(T.orcaEvent("fail", who, label), cx);
    }
    for (const id of Object.keys(this.orcaVisitors ?? {})) if (!next[id]) delete this.orcaVisitors[id]; // worker gone from Orca
    this.orca = next;
    this.orcaBusy = Object.values(next).filter((o) => o.state === "busy").length;
    cx.notify();
  }

  // Clicked: one of the target's five little scenes (pokes.js), at random. `target` names the clicked thing,
  // `who` whose lines and moves to use.
  poke(target, who, cx) {
    const now = Date.now();
    this.fx ??= {};
    const p = P.pickPoke(who, this.fx[target]?.i);
    this.fx[target] = { ...p, until: now + 3600 };
    this.say([{ who, text: p.text, delay: 0 }], cx);
    this.wakeAt(`fx-${target}`, now + 3650, cx);
    if (p.bite) {
      const gr = this.grill, cand = this.hereNow ?? [];
      const hungry = cand.filter((a) => a.status === "idle" && !a.address.startsWith("orca:"));
      if (gr?.stage === "cooked" && hungry.length && !this.snack) {
        const a = hungry[Math.floor(Math.random() * hungry.length)];
        this.snack = { addr: a.address, until: now + SNACK_TIME };
      } else if (gr?.stage !== "cooked") this.say([{ who: "kaya", text: gr?.stage === "raw" ? "et daha çiğ, sabır! 🥩" : "yiyecek bir şey yok ki 😢", delay: 1800 }], cx);
    }
    if (p.sweep) this.tortoiseShow = now + 3400;
    cx.notify();
  }

  fxFor(target) {
    const f = this.fx?.[target];
    return f && Date.now() < f.until ? f : null;
  }

  // The body move of a scene, around whatever is drawn.
  // (gpui-kit rejects a loop period under 100 ms and the whole render fails, so every period here is ≥ 120.)
  moveWrap(el, f, S) {
    if (!f || f.move === "none") return el;
    const w = div().absolute().left(0).top(0).size_full().child(el);
    const loop = (prop, from, to, period, easing) => w.map((e) => M.loop(e, prop, { from, to, period: Math.max(120, period), ...(easing ? { easing } : {}) }));
    if (f.move === "bounce") return loop("top", 0, -4 * S, 260);
    if (f.move === "hop") return loop("top", 0, -9 * S, 460, "ease-out");
    if (f.move === "shake") return loop("left", -2 * S, 2 * S, 120);
    return loop("left", -1.2 * S, 1.2 * S, 320); // wobble
  }

  // The little effect of a scene, over a box `w` × `h` px (top-left at 0,0).
  fxEls(f, w, h, S) {
    if (!f) return [];
    const at = (k, n) => w / 2 + (k - (n - 1) / 2) * 7 * S;
    const float = (k, glyph, color, size = 11) => div().absolute().left(at(k, 3)).text_size(size).font_bold().text_color(color).child(glyph)
      .map((e) => M.loop(e, "top", { from: h * 0.18, to: h * 0.02 - k * 2 * S, period: 900 + k * 180 })).map((e) => M.loop(e, "opacity", { from: 0.35, to: 1, period: 600 + k * 120 }));
    switch (f.fx) {
      case "hearts": return [0, 1, 2].map((k) => float(k, "❤", "#ff5f7e"));
      case "notes": return [0, 1, 2].map((k) => float(k, k % 2 ? "♫" : "♪", "#6b4fbf", 12));
      case "sparkles": return [0, 1, 2].map((k) => float(k, "✦", "#ffd24a", 10));
      case "stars": return [0, 1, 2].map((k) => float(k, "★", "#ffb400", 10));
      case "zz": return [0, 1].map((k) => float(k, k ? "Z" : "z", "#8b78d6", 10 + k * 3));
      case "steam": return [0, 1, 2].map((k) => div().absolute().left(at(k, 3)).size(4 * S).rounded_full().bg("#f2efe9")
        .map((e) => M.loop(e, "top", { from: h * 0.25, to: h * 0.02, period: 1100 + k * 200 })).map((e) => M.loop(e, "opacity", { from: 0, to: 0.8, period: 800 + k * 150 })));
      case "sweat": case "tears": return [0, 1].map((k) => div().absolute().left(w / 2 + (k ? 6 : -9) * S).top(h * 0.22 + k * 2 * S)
        .w(2 * S).h(3 * S).rounded(2 * S).bg("#8fd0f5").map((e) => M.loop(e, "opacity", { from: 0, to: 1, period: 700 + k * 260 })));
      case "dust": return [0, 1, 2, 3].map((k) => div().absolute().left(w / 2 + (k - 1.5) * 6 * S).top(h - 4 * S).size(3 * S).rounded_full()
        .bg("#cdb99a").map((e) => M.loop(e, "opacity", { from: 0, to: 0.85, period: 500 + k * 110 })));
      case "roar": return [div().absolute().left(w / 2 - 22 * S).top(h * 0.05).px(4).rounded(6).bg("#fff4e0").border_1().border_color("#b03a2e")
        .text_size(12).font_bold().text_color("#b03a2e").child("RAWR!").map((e) => M.loop(e, "opacity", { from: 0.55, to: 1, period: 180 }))];
      default: return [];
    }
  }

  // One redraw per (purpose, deadline): calling it again for the same deadline does nothing, so renders that
  // happen for other reasons never pile up extra timers.
  wakeAt(key, t, cx) {
    this.wakes ??= {};
    const at = Math.round(t / 50) * 50;
    // One live wake per key: an earlier one still pending covers this one (the render it causes re-arms), and a
    // replaced timer does nothing when it fires (no stray redraws piling up).
    const pending = this.wakes[key];
    if (pending != null && pending <= at && pending > Date.now()) return;
    this.wakes[key] = at;
    cx.timer.after(Math.max(30, at - Date.now() + 20), (cx) => {
      if (this.wakes[key] !== at) return;
      delete this.wakes[key]; cx.notify();
    });
  }

  // Lines go out one by one (each after its delay): into the channel log (shared with the stoneage-irc window)
  // and as a speech bubble over the speaker for a few seconds.
  // Where somebody serves themselves at the grill: at its left, or before its left side when it stands by the wall.
  grillSide(g) {
    return g.grillBack ? { x: g.zoneX - 2 * g.S, y: g.base.counter + 6 * g.S } : { x: g.zoneX - 12 * g.S, y: g.base.counter };
  }

  // A standing spot behind the grill (it would hide whoever stands there) moves to the grill's right.
  clearOfGrill(g, x, y) {
    const S = g.S, gx = g.at.counter, gw = A.SIZE["counter"] ? A.w("counter") : 0;
    if (gx == null || y >= g.base.counter) return x; // in front of the grill: seen anyway
    return x > gx - 12 * S && x < gx + gw + 12 * S ? gx + gw + 14 * S : x;
  }

  // ── Rock-paper-scissors ────────────────────────────────────────────────────────────────────────────────────
  // Starts now and then when at least two people stand idle at the jar; ends when a player is no longer idle, a
  // party / pizza starts, or someone has two wins. Between games: a few minutes' pause.
  rpsTick(idle, nappers, bystanders, blocked, now, cx) {
    let G = this.rps;
    const idleNow = new Set(idle.map((a) => a.address));
    if (G && (blocked || ![...G.players, G.loser].filter(Boolean).every((a) => idleNow.has(a)))) {
      G = this.rps = null; this.rpsNext = now + 60000;
    }
    this.rpsNext ??= now + 60000;
    if (!G && !blocked && bystanders.length >= 2 && now >= this.rpsNext) {
      G = this.rps = RPS.newGame(bystanders[0].address, bystanders[1].address);
      G.side = { [G.players[0]]: 0, [G.players[1]]: 1 };
      this.say([{ who: this.who[G.players[0]], text: "taş kağıt makas? 😏", delay: 0 }, { who: this.who[G.players[1]], text: "hadi bakalım! ✊", delay: 1200 }], cx);
    } else if (!G && !blocked && bystanders.length >= 2) this.wakeAt("rps-start", this.rpsNext, cx);
    return G;
  }

  // Where the players stand, and the game moving on: gather → count → reveal → (tie: count | loser → couch | final).
  rpsPlace(G, g, ringC, place, nappers, bystanders, now, cx) {
    const S = g.S, who = (addr) => this.who[addr];
    // facing each other across the front of the jar, far enough out that it hides neither of them
    const spot = (side) => ({ spot: "rps", x: this.clearOfGrill(g, ringC.x + (side ? 32 : -32) * S, ringC.y + 14 * S), y: ringC.y + 14 * S, face: side ? -1 : 1 });
    for (const p of G.players) if (G.phase === "final" || p !== G.loser) place[p] = spot(G.side[p]);
    const there = (addr) => { const at = this.at[addr]; return at?.spot === "rps" && reached(at, now); };
    const wake = (ms) => this.wakeAt("rps", now + ms, cx);
    if (G.phase === "gather") {
      if (G.players.every(there)) { G.phase = "count"; G.t = now; this.say([{ who: who(G.players[0]), text: "taş… kağıt… MAKAS! ✊", delay: 0 }], cx); wake(1900); }
    } else if (G.phase === "count" && now >= G.t + 1800) {
      const r = RPS.throwHands(G, Math.random);
      G.last = r; G.phase = "reveal"; G.t = now;
      this.say(G.players.map((p, k) => ({ who: who(p), text: `${RPS.EMOJI[r.hands[k]]} ${r.hands[k]}!`, delay: k ? 150 : 0 })), cx);
      wake(2300);
    } else if (G.phase === "reveal" && now >= G.t + 2200) {
      if (G.last.winner == null) {
        G.phase = "count"; G.t = now; this.say([{ who: who(G.players[1]), text: "berabere! bir daha 😅", delay: 0 }], cx); wake(1900);
      } else {
        const r = RPS.settle(G, G.last.winner);
        G.t = now;
        if (r.over) {
          G.phase = "final";
          this.say([{ who: who(r.winner), text: "🏆 iki oldu! şampiyon benim!", delay: 0 }, { who: who(r.loser), text: "of ya… 😢", delay: 900 }], cx);
          wake(3200);
        } else {
          // the loser sulks off to the couch: whoever sits there (if anyone) has to get up for them
          G.phase = "loser";
          G.displaced = nappers.length ? nappers[Math.floor(Math.random() * nappers.length)].address : null;
          this.say([{ who: who(r.winner), text: "yaşasın! 🎉", delay: 0 }, { who: who(r.loser), text: "of ya… 😢 kanepeye gidiyorum", delay: 800 }], cx);
        }
      }
    } else if (G.phase === "final" && now >= G.t + 3000) {
      this.rps = null; this.rpsNext = now + (4 + Math.random() * 4) * 60000;
      return;
    }
    if (G.phase !== "loser") return;
    const L = G.loser, D = G.displaced && nappers.some((a) => a.address === G.displaced) ? G.displaced : null;
    if (D) {
      // Taking a couch seat from someone, in order (any seat swap works this way):
      //   approach  the loser walks up BESIDE the seat (the way out in front of it stays free)
      //   wake      the sitter is woken and gets up on the couch (hand raised, ~1.2 s)
      //   out       the sitter steps off the couch to the other side
      //   swap      only once the seat is empty: their idle times swap, so the couch rule seats the loser there and
      //             the one who got up comes to play the winner
      // (the seat's x is taken once, while the sitter is still on it: their walk goal changes as soon as they get up,
      // and reading it again every frame pushed the spots further right each frame, off the strip)
      const lift = (G.lift ??= { stage: "approach", who: D, t: now, seatX: this.at[D]?.gx ?? g.couchX });
      const seatX = lift.seatX, frontY = g.base.couch + 9 * S;
      place[L] = { spot: "rps-couch", x: seatX - 26 * S, y: frontY, face: 1 };
      if (lift.stage === "approach") {
        const at = this.at[L];
        if (at?.spot === "rps-couch" && reached(at, now)) {
          lift.stage = "wake"; lift.t = now;
          this.say([{ who: who(L), text: "kalk bakalım, sıra bende 😤", delay: 0 }, { who: who(D), text: "hı? 😴 …peki, peki", delay: 700 }], cx);
          this.wakeAt("rps-lift", now + 1250, cx);
        }
      } else if (lift.stage === "wake") {
        if (now - lift.t >= 1200) { lift.stage = "out"; lift.t = now; }
        else this.wakeAt("rps-lift", lift.t + 1250, cx);
      }
      if (lift.stage === "out") {
        place[D] = { spot: "rps-up", x: seatX + 28 * S, y: frontY + 2 * S, face: -1 };
        const dat = this.at[D];
        if ((dat?.spot === "rps-up" && reached(dat, now)) || now - lift.t > 8000) {
          [this.idleSince[L], this.idleSince[D]] = [this.idleSince[D], this.idleSince[L]];
          this.say([{ who: who(D), text: "kazananla ben oynarım! 💪", delay: 300 }], cx);
          G.side[D] = G.side[L];
          G.lift = null;
          RPS.nextRound(G, D);
        }
      }
    } else {
      // nobody on the couch: the loser just lies down there (made a long idler), the next bystander comes over
      const oldest = Math.min(now, ...Object.values(this.idleSince).filter((t) => typeof t === "number"));
      this.idleSince[L] = oldest - NAP_AFTER - 1000;
      const next = RPS.nextChallenger(G, { displaced: null, bystanders: bystanders.map((a) => a.address) });
      if (!next) { this.rps = null; this.rpsNext = now + (4 + Math.random() * 4) * 60000; return; }
      G.side[next] = G.side[L];
      this.say([{ who: who(next), text: "sıra bende! 💪", delay: 600 }], cx);
      RPS.nextRound(G, next);
    }
  }

  say(lines, cx) {
    let t = 0;
    for (const line of lines) {
      t += line.delay ?? 0;
      cx.timer.after(Math.max(1, t), (cx) => this.post(line, cx));
    }
  }

  post(line, cx) {
    const d = new Date();
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    this.ircLog.push({ time, who: line.who, text: line.text, kind: line.kind ?? (line.text.startsWith("/me ") ? "action" : "msg"), ...(line.good ? { good: true } : {}) });
    this.irc = this.ircLog.lines;
    if (line.who && line.kind !== "notice") this.saying[line.who] = { text: line.text.startsWith("/me ") ? `*${line.text.slice(4)}*` : line.text, until: Date.now() + 4800 };
    setShared("stoneage.irc", { log: this.irc, nicks: this.nicklist ?? [] });
    cx.notify();
    cx.timer.after(4900, (cx) => cx.notify());
  }

  // A tiny mIRC window button in the corner: opens the #ofis channel as a window.
  // Every window looks out on the same world (art-src/world.png), at the part behind its place on the wall.
  sliceAt(x, W) {
    const k = Math.max(0, Math.min(SLICES.length - 1, Math.round(((x + 60) / Math.max(1, W)) * SLICES.length - 0.5)));
    if (this.nextSlices && !this.nextSlices.includes(k)) this.nextSlices.push(k);
    return k;
  }

  // Life in the world outside, each at its fixed place in it, seen by whichever window shows that place: the lake
  // creature surfaces now and then (every 150 s for ~4 s, from a fixed clock so every render agrees); by day a small
  // flock of pterosaurs glides by the volcano, bobbing on the warm air. Nothing at night.
  windowLife(k, sky, w, h) {
    if (sky.stars || U.q() === "low" || this.reducedMotion) return null; // (outdoor life is pure decoration)
    const sl = SLICES[k];
    // world fractions -> position inside the view box `cl` of a window w x h
    // the windows' views overlap, so a thing is shown only in the shown window whose view is centred nearest to it
    const shown = this.shownSlices?.length ? this.shownSlices : [k];
    const nearest = (fx) => shown.reduce((b, i) => (Math.abs((SLICES[i].x0 + SLICES[i].x1) / 2 - fx) < Math.abs((SLICES[b].x0 + SLICES[b].x1) / 2 - fx) ? i : b), shown[0]);
    const at = (fx, fy, cl) => {
      if (nearest(fx) !== k) return null;
      if (fx < sl.x0 || fx > sl.x1 || fy < sl.y0 || fy > sl.y1) return null;
      const px = ((fx - sl.x0) / (sl.x1 - sl.x0)) * w - cl.x, py = ((fy - sl.y0) / (sl.y1 - sl.y0)) * h - cl.y;
      return px > 6 && px < cl.w - 6 && py > 4 && py < cl.h + 10 ? { x: px, y: py } : null;
    };
    const out = [];
    const now = Date.now();
    if (A.ANIM["lakemonster"]) {
      const P = 150000, SHOW = 3840, t = now % P, visible = t < SHOW;
      this.wakeAt("lake", now - t + (visible ? SHOW : P) + 20, this.cxNow);
      if (visible) out.push((cl) => { const p = at(WORLD.lake.x, WORLD.lake.y, cl); return p ? [div().id(`lake-${Math.floor(now / P)}`).absolute().left(0).top(0).size_full().child(A.clip("lakemonster", p.x, p.y, A.S * 0.5))] : []; });
    }
    if (A.ANIM["pteroflock"]) out.push((cl) => {
      const p = at(WORLD.flock.x, WORLD.flock.y, cl);
      return p ? [div().absolute().left(0).top(0).size_full().map((e) => M.loop(e, "top", { from: 0, to: 4, period: 2600 }))
        .child(div().absolute().left(0).top(0).size_full().map((e) => M.loop(e, "left", { from: -6, to: 6, period: 7000 })).child(A.clip("pteroflock", p.x, p.y, A.S * 0.6)))] : [];
    });
    return out.length ? (cl) => out.flatMap((f) => f(cl)) : null;
  }

  // Labels drawn above the room's light (so night never dims them): each agent's nameplate in front of their desk.
  labels(g, byDesk, deskCount) {
    const S = g.S, out = [];
    for (const i of g.deskIdx) {
      const a = byDesk[i];
      if (!a) continue;
      const pos = g.deskPos(i);
      out.push(div().id(`plate-${i}`).absolute().left(Math.round(g.deskRect(i).left - 4 * S)).top(Math.round(pos.y + 3))
        .when(Boolean(a.pane), (el) => el.cursor_pointer().on_click(() => run("pane.focus", { pane: a.pane })))
        .child(this.plate(a)));
    }
    return out;
  }

  // 🕐 → ☀️ → 🌙: light by the clock, always day, always night (kept in shared state).
  timeButton() {
    const mode = this.timeMode ?? "auto";
    const next = TIME_MODES[(TIME_MODES.indexOf(mode) + 1) % TIME_MODES.length];
    return U.leatherButton().id("time-btn").when(mode !== "auto", (el) => el.bg(U.COLOR.woodLight))
      .on_click((_e, cx) => { setShared("stoneage.timeMode", next); cx.notify(); })
      .child(`${{ auto: "🕐", morning: "🌅", day: "☀️", sunset: "🌇", night: "🌙" }[mode]} ${TX.time[mode]}`);
  }

  // ◀ 2/3 ▶: desk pages when the strip cannot hold every desk; "+N" counts coworkers on the other pages
  pagerButtons(g) {
    if (!g || g.pages <= 1) return [];
    const go = (d) => (_e, cx) => { this.deskPage = (g.page + d + g.pages) % g.pages; cx.notify(); };
    const others = this.offPage?.length ?? 0;
    return [U.leatherButton().id("page-prev").on_click(go(-1)).child("◀"),
      U.leatherButton().id("page-info").child(`${TX.page} ${g.page + 1}/${g.pages}${others ? ` · +${others}` : ""}`),
      U.leatherButton().id("page-next").on_click(go(1)).child("▶")];
  }

  // ⚙ quality: low (lighter on the machine) → balanced → high (more light rings, wider halos)
  // Glowing mushrooms at the wall's foot (V6): left of the couch, right of the jar, right of Dino's nest — where
  // there is room. [{x, base}] (x = the cluster's left edge).
  shroomSpots(g) {
    if (!A.SIZE["t-glowshrooms"] || g.compact) return [];
    const S = g.S, w = A.w("t-glowshrooms"), base = (g.lanes?.[0] ?? g.backY) + 2 * S, out = [];
    const ok = (x) => x > g.zones.xS + 4 * S && x + w < g.zones.xM - 4 * S;
    if (g.at.couch != null) { const x = g.at.couch - w - 2 * S; if (x > g.zones.xS - 30 * S) out.push({ x, base: g.base.couch - 6 * S }); }
    if (g.at.cooler != null) { const x = g.at.cooler + A.w("cooler") + 26 * S; if (ok(x)) out.push({ x, base }); }
    if (g.at.dinonest != null) { const x = g.at.dinonest + A.w("t-dinonest") + 6 * S; if (ok(x)) out.push({ x, base }); }
    return out;
  }

  // V6 foreground frame: dark silhouettes in the corners (roots hanging in at the top, a fern and a boulder at the
  // bottom), drawn above the scene and its light — nearer than anything in the room — and below the UI.
  foregroundFrame(W, H) {
    if (!A.SIZE["fg-top-l"]) return [];
    const f = (name, x, bottom) => A.still(name, x, bottom).opacity(0.94);
    return [
      f("fg-top-l", 0, A.h("fg-top-l")), f("fg-top-r", W - A.w("fg-top-r"), A.h("fg-top-r") - (this.machinesOn ? 16 * A.S : 0)), // (higher over the machines: the owl on TAMGA looks out below the roots)
      f("fg-corner-l", 0, H), f("fg-corner-r", W - A.w("fg-corner-r"), H),
    ];
  }

  // The scene's minute of the day: the time button's fixed time, or the real time on "clock".
  sceneMinute() {
    const mode = TIME_MODES.includes(shared("stoneage.timeMode")) ? shared("stoneage.timeMode") : "auto";
    const fixed = { morning: 7 * 60, day: 12 * 60, sunset: 18 * 60 + 15, night: 22 * 60 }[mode];
    return fixed ?? this.now.getHours() * 60 + this.now.getMinutes();
  }

  // One routine of a part of the day (daypart.js ON_ENTER), run once when the scene enters it.
  dayRoutine(name, g, idle, now, cx) {
    const S = g.S;
    this.routineLog = [...(this.routineLog ?? []).slice(-7), `${name}@${new Date(now).toTimeString().slice(0, 8)}`]; // (what ran, for the 🐞 view)
    if (name === "newDay") {
      // a new day in the scene: the bird that fled and the toddler taken home are back
      const back = [];
      if (this.birdGoneToday()) {
        setShared("stoneage.birdGone", null);
        try { localStorage.removeItem("office.birdGone"); } catch {}
        this.birdFlee = null; this.birdMode = { mode: "perch" };
        back.push({ who: "bird", text: "/me pencereden süzülüp kafes-yuvasına konuyor", delay: 600 });
      }
      if (shared("stoneage.babyGone")) {
        setShared("stoneage.babyGone", null);
        this.babyScene = null; delete this.at.baby;
        back.push({ who: "baby", text: "agu! 👶 (yeni gün)", delay: 1500 });
      }
      if (back.length) this.say(back, cx);
    }
    if (name === "birdDawnCall" && !this.birdGoneToday?.()) {
      this.say([{ who: "bird", text: "KRAAA-AAAH! 🌅 (günaydın)", delay: 0 }], cx);
      cx.timer.after(900, (cx) => { this.birdFly(Date.now(), cx); cx.notify(); });
    }
    if (name === "dinoWakes" && ["nest", "sleep"].includes(this.cat?.goal)) {
      this.wanderCat(true);
      this.say([{ who: "cat", text: "/me yuvasından kalkıp uzun uzun geriniyor 🦕", delay: 400 }], cx);
    }
    if (name === "morningSweep") {
      // the night left some dust and crumbs about: out comes the tortoise
      for (let k = 0; k < 3; k++) {
        const x = g.x0 + (0.15 + 0.3 * k + Math.random() * 0.1) * Math.max(80 * S, g.zones.xS - g.x0);
        this.spill("crumbs", x, g.floorY + 6 * S);
      }
      this.say([{ who: "tortoise", text: "/me sabah süpürmesine çıkıyor 🧹", delay: 1200 }], cx);
    }
    if (name === "eveningSnack") {
      const gr = this.grill, hungry = idle.filter((a) => !a.address.startsWith("orca:"));
      if (gr?.stage === "cooked" && !this.party && !this.snack && hungry.length) {
        const a = hungry[Math.floor(Math.random() * hungry.length)];
        this.snack = { addr: a.address, until: now + SNACK_TIME };
        this.say([{ who: this.who[a.address], text: "akşam yemeği vakti! 🍖", delay: 0 }], cx);
      } else if (gr && gr.stage !== "cooked" && gr.stage !== "raw" && !this.courierRun) this.courierRun = { start: now };
    }
    if (name === "dinoToNest" && g.at.dinonest != null && this.cat?.goal !== "baby") {
      this.cat = { goal: "nest", desk: null, since: now };
      this.say([{ who: "cat", text: "/me esneyip yuvasına kıvrılıyor 🌙", delay: 300 }], cx);
    }
  }

  // 🍖 şölen: a feast on demand (feast.js): every agent and every cast member comes to the grill and eats.
  feastButton() {
    const on = Boolean(this.feast);
    return U.leatherButton().id("feast-btn").when(on, (el) => el.bg(U.COLOR.woodLight))
      .on_click((_e, cx) => { if (!this.feast) this.startFeast(cx); cx.notify(); })
      .child(`🍖 ${TX.feast}`);
  }

  // An agent that starts waiting for approval: a macOS notification (osascript, the user's own Notification Centre),
  // at most once a minute per agent, sent after render (a timer), never while checking. 🔔 turns it off/on.
  notifyBlocked(a, now, cx) {
    if (checking() || shared("stoneage.notify") === false) return;
    this.notifiedAt ??= {};
    if (now - (this.notifiedAt[a.address] ?? 0) < 60000) return;
    this.notifiedAt[a.address] = now;
    const q = (t) => String(t).replace(/[\\"]/g, "").slice(0, 80); // AppleScript string: no quotes or backslashes
    const name = q(a.space_name + (a.tab_name ? ` · ${a.tab_name}` : ""));
    const script = `display notification "${name}: ${q(TX.waitingNote)}" with title "${q(TX.officeTitle)}" sound name "Glass"`;
    cx.timer.after(10, () => { exec("osascript", ["-e", script], { timeout: 5000 }).catch(() => {}); });
  }

  // ⚠ N: shown while agents wait for approval; jumps to the pane of the one waiting longest.
  waitingButton(list) {
    const waiting = list.filter((a) => a.status === "blocked" && a.pane)
      .sort((x, y) => (this.blockedSince[x.address] ?? 0) - (this.blockedSince[y.address] ?? 0));
    if (!waiting.length) return [];
    return [U.leatherButton().id("waiting-btn").bg("#7a2a30").text_color("#ffd0d0")
      .on_click(() => run("pane.focus", { pane: waiting[0].pane }))
      .child(`⚠ ${waiting.length} ${TX.waiting}`)];
  }

  // 🔔 / 🔕: the approval notifications on or off (kept in shared state).
  bellButton() {
    const on = shared("stoneage.notify") !== false;
    return U.leatherButton().id("bell-btn").on_click((_e, cx) => { setShared("stoneage.notify", !on); cx.notify(); }).child(on ? "🔔" : "🔕");
  }

  // 📜 Orca: shown once Orca has jobs; opens the Orca card (orcaCard). The number: jobs running now.
  orcaButton() {
    if (!this.orcaWorkers?.length) return [];
    const on = Boolean(this.orcaOpen), busy = this.orcaBusy ?? 0;
    return [U.leatherButton().id("orca-btn").when(on, (el) => el.bg(U.COLOR.woodLight))
      .on_click((_e, cx) => { this.orcaOpen = !on; this.orcaOpenAt = Date.now(); if (this.orcaOpen) this.orcaFetch(cx); cx.notify(); })
      .child(`📜 Orca${busy ? ` · ${busy}` : ""}`)];
  }

  // The card's details, read-only (orca brief: the task; worker-read: the transcript's last words). A settled job's
  // are read once and kept; a running job's last words are read again each time the card opens.
  orcaFetch(cx) {
    this.orcaDetail ??= {};
    const ORCA = "/usr/local/bin/orca";
    const read = async (args, t) => { try { return JSON.parse((await exec(ORCA, args, { timeout: t })).stdout); } catch { return null; } };
    // (a click's cx is gone once the command returns: the work runs in cx.spawn, which hands out a lasting one)
    cx.spawn(async (cx) => {
      for (const r of orcaRows(this.orcaWorkers, this.orcaDetail)) {
        const d = (this.orcaDetail[r.id] ??= {});
        if (d.title === undefined) {
          d.title = null;
          d.title = taskTitle((await read(["orchestration", "brief", "--dispatch", r.id, "--json"], 15000))?.result?.preamble) ?? "";
          cx.notify();
        }
        if (d.last === undefined || r.state === "running") {
          d.last ??= null;
          d.last = lastWords((await read(["orchestration", "worker-read", "--dispatch", r.id, "--limit", "500", "--json"], 20000))?.result) ?? "";
          cx.notify();
        }
      }
    });
  }

  // The Orca card under the buttons: the latest jobs, newest first — state, where, what it was asked, what it said
  // last. Closes on a click or after two minutes.
  orcaCard() {
    if (!this.orcaOpen) return [];
    const now = Date.now();
    if (now - (this.orcaOpenAt ?? 0) > 120000) { this.orcaOpen = false; return []; }
    this.wakeAt("orca-card", (this.orcaOpenAt ?? now) + 120050, this.cxNow);
    const rows = orcaRows(this.orcaWorkers, this.orcaDetail ?? {});
    const COLORS = { running: "#7fb2ff", done: "#7fd88f", failed: "#ff7a6e", stopped: "#b0a898", other: "#b0a898" };
    const small = (t, c = U.COLOR.stoneLight) => div().text_size(U.TYPE.small).text_color(c).child(t);
    return [div().id("orca-card").absolute().left(6).top(30).w(400).p(6).rounded(4).bg(U.COLOR.stoneDark)
      .border_1().border_color(U.COLOR.stoneLight).flex().flex_col().gap(5).cursor_pointer()
      .on_click((_e, cx) => { this.orcaOpen = false; cx.notify(); })
      .child(div().flex().justify_between().items_center()
        .child(div().text_size(U.TYPE.title).font_bold().text_color(U.COLOR.bone).child(TX.orca.title))
        .child(small(`✕ ${TX.card.close}`)))
      .children(rows.length ? rows.map((r) => div().flex().flex_col().gap(1)
        .child(div().flex().items_center().gap(4)
          .child(div().size(6).rounded_full().bg(COLORS[r.state]))
          .child(div().text_size(U.TYPE.body).font_bold().text_color(U.COLOR.bone).child(r.place))
          .child(small(TX.orca.state[r.state] ?? r.state, COLORS[r.state])))
        .child(small(r.title == null ? TX.orca.loading : r.title || "—", U.COLOR.bone))
        .when(Boolean(r.last), (el) => el.child(small(`“${r.last}”`)))) : [small(TX.orca.none)])];
  }

  // The daily scorecard under the tally stone: per agent today (jobs done, time working, approval waits, local or
  // cloud), the day's total, the local share of the working time and yesterday's total. Closes on a click / 2 min.
  scoreCard() {
    if (!this.scoreOpen) return [];
    const now = Date.now();
    if (now - (this.scoreOpenAt ?? 0) > 120000) { this.scoreOpen = false; return []; }
    this.wakeAt("score-card", (this.scoreOpenAt ?? now) + 120050, this.cxNow);
    const v = scoreView(this.score, new Date(now).toDateString());
    const tl = this.tally(null);
    const W = this.size?.width ?? 800, CW = 330, p = this.tallyPos ?? { x: 6, y: 30 };
    const small = (t, c = U.COLOR.stoneLight) => div().text_size(U.TYPE.small).text_color(c).child(t);
    const cell = (t, w, c = U.COLOR.bone) => div().w(w).flex_shrink_0().text_size(U.TYPE.body).text_color(c).child(t);
    const d = new Date(now);
    return [div().id("score-card").absolute().left(Math.max(4, Math.min(W - CW - 4, Math.round(p.x - CW / 3)))).top(Math.round(p.y + 14))
      .w(CW).p(6).rounded(4).bg(U.COLOR.stoneDark).border_1().border_color(U.COLOR.stoneLight).flex().flex_col().gap(4).cursor_pointer()
      .on_click((_e, cx) => { this.scoreOpen = false; cx.notify(); })
      .child(div().flex().justify_between().items_center()
        .child(div().text_size(U.TYPE.title).font_bold().text_color(U.COLOR.bone).child(`${TX.score.title} · ${d.getDate()} ${TX.score.months[d.getMonth()]}`))
        .child(small(`✕ ${TX.card.close}`)))
      .child(div().flex().gap(4).child(cell("", 130)).child(cell(`✓ ${TX.score.done}`, 44, U.COLOR.stoneLight))
        .child(cell(`⏱ ${TX.score.work}`, 76, U.COLOR.stoneLight)).child(cell(`⚠`, 24, U.COLOR.stoneLight)))
      .children(v.rows.length ? v.rows.map((r) => div().flex().gap(4).items_center()
        .child(div().w(130).flex_shrink_0().flex().gap(3).items_center()
          .child(div().px(2).rounded(2).bg(r.local ? "#3f6b45" : "#4a4f6b").text_size(U.TYPE.small).text_color(U.COLOR.bone).child(r.local ? TX.score.local : TX.score.cloud))
          .child(div().truncate().text_size(U.TYPE.body).text_color(U.COLOR.bone).child(r.name)))
        .child(cell(String(r.done), 44)).child(cell(hm(r.workMs), 76)).child(cell(String(r.waits), 24))) : [small(TX.score.none)])
      .child(div().h(1).bg(U.COLOR.stone))
      // the day's totals as on the tally stone (it counted from the start of the day; the rows only since the card existed)
      .child(small(`${TX.score.total}: ${tl.n}${v.localShare == null ? "" : ` · ${TX.score.localShare} %${v.localShare}`}${tl.y != null ? ` · ${TX.score.yesterday}: ${tl.y}` : ""}`, U.COLOR.bone))];
  }

  startFeast(cx) {
    const now = Date.now();
    const present = [...new Set(Object.values(this.who))];
    // fresh roast on the grill (cooked, uneaten), unless one is already cooked and whole
    const gr = this.grill;
    if (!gr || gr.stage !== "cooked" || gr.bites > 0) this.setGrill({ stage: "cooked", since: now, bites: 0, lastBite: now });
    this.feast = FEAST.newFeast(A.CAST, present, now);
    this.party = { start: now, feast: true };
    this.rps = null; this.snack = null;
    const host = present[0] ?? "sef";
    this.say([{ who: host, text: "ŞÖLEN! 🍖 herkes mangalın başına!", delay: 0 },
      ...(this.feast.guests.length ? [{ who: this.feast.guests[0], text: "/me kapıdan kokuyu alıp içeri giriyor 😋", delay: 1400 }] : [])], cx);
  }

  // The feast's walking and timing; returns the guests' elements (drawn with everyone else, by depth).
  feastTick(g, here, place, ringC, now, cx) {
    const f = this.feast;
    if (!f) return [];
    const S = g.S, gr = this.grill;
    const guests = f.phase === "over" ? [] : f.guests;
    const people = here.filter((a) => !a.address.startsWith("orca:")).map((a) => a.address);
    const all = [...people, ...guests.map((w) => `guest:${w}`)];
    const F = this.floor;
    // (a place that falls inside a piece of furniture — the couch, the jar — moves to the nearest open floor)
    const spots = (g.grillBack ? FEAST.arc : FEAST.ring)(all.length, ringC.x, ringC.y, Math.max(60, 14 * all.length) * S, 18 * S).map((p) => {
      if (!F) return p;
      const q = { x: p.x, y: F.clampY(p.y) };
      return F.freeAt(q.x, q.y, []) ? { ...q, face: p.face } : { ...(F.openSpotNear(q, []) ?? q), face: p.face };
    });
    if (f.phase !== "leave") all.forEach((k, i) => { if (!k.startsWith("guest:")) place[k] = { spot: "pizza", ...spots[i] }; });
    const els = [];
    let allThere = true, out = 0;
    // Çakıl (the toddler's mother) brings the toddler along if she has gone home today: carried in, put down by the
    // grill to crawl about during the feast, picked up again on the way out.
    const babyKid = this.critters?.baby;
    if (f.guests.includes("cakil") && f.bringBaby == null) f.bringBaby = !this.babyHere();
    guests.forEach((w) => {
      const key = `guest:${w}`, i = all.indexOf(key);
      const leaving = f.phase === "leave";
      const mom = w === "cakil" && f.bringBaby;
      // leaving with the toddler: first to her (pick her up), then out with her in arms
      const fetch = mom && leaving && f.babyDown && !f.babyUp && babyKid;
      const bp = fetch ? (this.at.baby ? this.posOf(this.at.baby, now) : babyKid) : null;
      const goal = fetch ? { x: bp.x + 14 * g.S, y: bp.y, spot: "fetch-baby", face: -1 }
        : leaving ? { x: g.door.x, y: g.door.y, spot: "door" } : { ...spots[i], spot: "pizza" };
      const at = this.walk(key, goal.spot, goal.x, goal.y, pace(WALK), cx, this.at[key] ? null : g.door);
      const there = reached(at, now);
      if (!leaving && !there) allThere = false;
      if (mom && !leaving && there && !f.babyDown && babyKid) {
        // put her down beside her mother; she crawls about from there
        f.babyDown = true;
        babyKid.x = at.x + (goal.face < 0 ? -16 : 16) * S; babyKid.y = at.y + 4 * S; babyKid.since = now; babyKid.face = goal.face;
        delete this.at.baby;
        setShared("stoneage.babyGone", null);
        this.say([{ who: "cakil", text: "/me kucağındaki bebeği yavaşça yere bırakıyor 👶", delay: 0 }, { who: "baby", text: "agu! 😊🍖", delay: 900 }], cx);
      }
      if (fetch && there) {
        f.babyUp = true;
        setShared("stoneage.babyGone", new Date().toDateString());
        delete this.at.baby;
        this.say([{ who: "cakil", text: "hadi bakalım minik, eve gidiyoruz 👶", delay: 0 }], cx);
      }
      if (leaving && there && !fetch && goal.spot === "door") { out++; delete this.at[key]; return; }
      const walking = now < at.until, side = (walking ? at.face ?? 1 : goal.face ?? 1) < 0 ? "-l" : "";
      const carrying = mom && (!f.babyDown || f.babyUp) && A.ANIM[`p-${w}-carry${side}`];
      const anim = carrying ? `carry${side}` : walking ? this.walkAnim(`p-${w}-`, at, side)
        : f.phase === "eat" && gr?.stage === "cooked" && A.ANIM[`p-${w}-eat${side}`] ? `eat${side}` : `drink${side}`;
      els.push({ y: at.cy + 0.1, el: this.walkerBox(`guest-${w}`, at).children([A.actor(w, anim), this.talkBubble(w, (A.BOX_H - A.HEAD) * S - 20)].filter(Boolean)) });
    });
    if (f.phase !== "leave") for (const k of people) { const at = this.at[k]; if (!(at?.spot === "pizza" && reached(at, now))) allThere = false; }
    // bites, faster than the slow feast that three finishes start
    if (FEAST.biteDue(f, { now, stage: gr?.stage })) { this.bite(now); f.lastBite = now; this.grillNow(now, cx); }
    const stage = this.grill?.stage;
    const next = FEAST.nextPhase(f, { now, allThere, stage, guestsOut: guests.every((w) => !this.at[`guest:${w}`]) });
    if (next !== f.phase) {
      if (next === "eat") { f.lastBite = now; this.say([{ who: this.present?.[0] ?? f.guests[0] ?? "sef", text: "afiyet olsun! 🍖", delay: 0 }], cx); }
      if (next === "leave") {
        f.leaveAt = now; this.party = null;
        if (f.babyDown && this.at.baby && this.critters?.baby) { // she sits down where she is and waits for her mother
          const p = this.posOf(this.at.baby, now);
          this.critters.baby = { ...this.critters.baby, x: p.x, y: p.y, since: now };
        }
        this.say([{ who: f.guests[0] ?? this.present?.[0] ?? "sef", text: "doyduk! 🦴 eline sağlık", delay: 0 },
          ...(f.guests.length ? [{ who: f.guests[f.guests.length - 1], text: "/me karnını sıvazlayıp kapıya yürüyor", delay: 1200 }] : [])], cx);
      }
      if (next === "over") {
        for (const w of f.guests) delete this.at[`guest:${w}`];
        if (f.babyDown && !f.babyUp) { setShared("stoneage.babyGone", new Date().toDateString()); delete this.at.baby; } // (she leaves with her mother)
        this.feast = null;
      }
      else f.phase = next;
    }
    if (this.feast) this.wakeAt("feast", now + (f.phase === "eat" ? Math.max(200, f.lastBite + FEAST.BITE_EVERY - now) : 500), cx);
    return els;
  }

  // 🐞 developer debug view (shared "stoneage.debug"): lanes, corridor, collision footprints, paths, anchors.
  debugButton() {
    const on = shared("stoneage.debug") === true;
    return U.leatherButton().id("debug-btn").opacity(on ? 1 : 0.55).when(on, (el) => el.bg(U.COLOR.woodLight))
      .on_click((_e, cx) => { setShared("stoneage.debug", !on); cx.notify(); })
      .child("🐞");
  }

  debugEls(g, W, now) {
    const F = this.floor, S = g.S, els = [];
    const box = (x, y, w, h) => div().absolute().left(Math.round(x)).top(Math.round(y)).w(Math.max(1, Math.round(w))).h(Math.max(1, Math.round(h)));
    const tag = (x, y, text, color) => box(x, y, 0, 0).child(div().absolute().left(0).top(0).px(2).bg("#000000").text_size(8).text_color(color).whitespace_nowrap().child(text));
    // the corridor band (lane 3 ± a walker's half-depth): nothing solid may reach into it
    if (g.corridor) els.push(box(0, g.corridor.y0, W, g.corridor.y1 - g.corridor.y0).bg("#00ff88").opacity(0.12));
    // the five lanes
    const LANE = ["wall-side", "rear desks", "corridor", "social", "front desks"];
    (g.lanes ?? []).forEach((y, k) => {
      els.push(box(0, y, W, 1).bg(k === 2 ? "#00ff88" : "#ffd84a").opacity(0.85));
      els.push(tag(4, y - 10, `L${k + 1} ${LANE[k]} y=${y}`, k === 2 ? "#00ff88" : "#ffd84a"));
    });
    // collision footprints (grown by the walker clearance), as used by A*
    for (const r of F?.rects ?? []) els.push(box(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0).border_1().border_color("#ff5a5a"));
    // walking paths: dots along what is still ahead of each walker, and their goal
    for (const [k, o] of Object.entries(this.at)) {
      if (o?.pts && o.waitUntil) { const p = this.posOf(o, now); els.push(tag(p.x - 20, p.y + 2, `${k.slice(-14)} → ${o.spot}: ${o.why ?? "busy"} ×${o.waits ?? 0}`, "#ff8a8a")); }
      if (!o?.pts || now >= o.until) continue;
      const pts = o.pts.filter((p) => p.t >= now);
      let prev = this.posOf(o, now), n = 0;
      for (const p of pts) {
        const len = Math.hypot(p.x - prev.x, p.y - prev.y), steps = Math.max(1, Math.floor(len / 8));
        for (let i = 1; i <= steps && n < 160; i++, n++) els.push(box(prev.x + ((p.x - prev.x) * i) / steps - 1, prev.y + ((p.y - prev.y) * i) / steps - 1, 2, 2).bg("#4ad8ff"));
        prev = p;
      }
      const e = o.pts[o.pts.length - 1];
      els.push(box(e.x - 3, e.y - 3, 6, 6).border_1().border_color("#4ad8ff"));
    }
    // interaction anchors: desk seats, couch seats, the jar, the grill, the door
    const anchor = (x, y, label) => { els.push(box(x - 3, y - 3, 6, 6).bg("#ffd84a")); els.push(tag(x + 4, y - 4, label, "#ffd84a")); };
    for (const i of g.deskIdx) { const p = g.seat(i); anchor(p.x, p.y, `seat ${i + 1}`); }
    if (g.at.couch != null) [0.34, 0.64].forEach((f, k) => anchor(g.couchX + A.w("couch-lavender") * f, g.base.couch - 7 * S, `couch ${k + 1}`));
    if (g.at.cooler != null) anchor(g.coolerX + A.w("cooler") / 2, g.base.cooler, "jar");
    if (g.at.counter != null) anchor(g.zoneX + A.w("counter") / 2, g.base.counter, "grill");
    anchor(g.door.x, g.door.y, "door");
    return els;
  }

  qualityButton() {
    const mode = U.QUALITY.mode, next = { low: "balanced", balanced: "high", high: "low" }[mode];
    return U.leatherButton().id("quality-btn").on_click((_e, cx) => { setShared("stoneage.quality", next); cx.notify(); })
      .child(`⚙ ${TX.quality[mode]}`);
  }

  // 🐢: the office's own "reduce motion" switch (kept in shared state, so it survives reloads and windows).
  motionButton() {
    const on = this.reducedMotion;
    return U.leatherButton().id("motion-btn").when(on, (el) => el.bg(U.COLOR.woodLight))
      .on_click((_e, cx) => { setShared("stoneage.reducedMotion", !on); cx.notify(); })
      .child(on ? `🐢 ${TX.motionOff}` : "🐢");
  }

  ircButton() {
    const fresh = this.ircLog.unread;
    return U.leatherButton().id("irc-btn")
      .on_click((_e, cx) => {
        this.ircLog.markRead();
        setShared("stoneage.irc", { log: this.irc, nicks: this.nicklist ?? [] });
        openOverlay({ mod: "stoneage-irc", kind: "window", key: "stoneage-irc", width: 560, height: 300 });
        cx.notify();
      })
      .child("💬 #ofis")
      .when(Boolean(fresh), (el) => el.child(div().size(6).rounded_full().bg("#e0302f")));
  }

  // The speech bubble for a character who just said something in #ofis, if any.
  talkBubble(who, top, boxW) {
    const s = this.saying[who];
    if (!s || Date.now() > s.until) return null;
    // Cut by code points, never inside an emoji (a lone surrogate half is invalid UTF-8 and breaks the render).
    const chars = Array.from(s.text);
    // A long line goes on two rows, broken at the space nearest its middle; only what does not fit there is cut.
    let rows = [s.text];
    if (chars.length > 34) {
      const mid = Math.min(34, chars.length / 2), gap = chars.map((c, i) => (c === " " && i <= 36 ? i : -1)).filter((i) => i > 0).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? 34;
      const rest = chars.slice(gap).join("").trim(), more = Array.from(rest);
      rows = [chars.slice(0, gap).join(""), more.length > 38 ? `${more.slice(0, 37).join("")}…` : rest];
    }
    const longest = Math.max(...rows.map((l) => Array.from(l).length));
    // Near the strip's right edge the bubble opens to the left (it would be cut off by the edge otherwise):
    // the speaker's x from its walk (people by their character, animals by their own key), the grill's from geometry.
    const W = this.g?.end ?? this.size?.width ?? Infinity, now = Date.now(); // (the scene's width)
    const addr = Object.keys(this.who ?? {}).find((k) => this.who[k] === who);
    const at = this.at[addr ?? who];
    const x = who === "grill" ? (this.g?.at.counter ?? 0) + A.w("counter") / 2 : at ? this.posOf(at, now).x : 0;
    const flip = x + Math.min(280, 7 * longest + 24) > W - 4;
    const el = this.bubble(top - (rows.length - 1) * 15, T.PEOPLE[who]?.color ?? "#5b4a5e", boxW, flip);
    return rows.length > 1 ? el.h(31).flex_col().items_start().justify_center().children(rows.map((l) => div().h(14).flex().items_center().child(l))) : el.child(rows[0]);
  }

  // Animals resting near `goal` get up and go elsewhere, so whoever needs that way in can pass.
  // `resting`: only animals that are not walking already (asked again and again while somebody waits beside the spot).
  nudgeAnimals(goal, cx, resting = false) {
    const g = this.g;
    if (!g) return;
    const S = g.S, near = (k) => { const a = this.at[k]; if (!a || (resting && Date.now() < a.until)) return false; const p = this.posOf(a, Date.now()); return Math.abs(p.x - goal.x) < 45 * S && Math.abs(p.y - goal.y) < 22 * S; };
    let moved = false;
    // (not while it runs to the toddler on a double-click: that errand ends by itself within 30 s)
    const errand = this.cat.goal === "baby" && Date.now() - this.cat.since < 30000;
    if (near("cat") && this.cat.goal !== "sleep" && !errand) { this.wanderCat(true); moved = true; }
    for (const k of ["mammoth", "baby"]) if (near(k) && !(k === "mammoth" && this.mTask)) {
      const sp = this.safeSpot(g);
      if (sp) { this.critters[k] = { ...sp, since: Date.now() }; moved = true; }
    }
    if (moved) this.wakeAt("nudge", Date.now() + 40, cx);
  }

  // A random open-floor spot that is not in front of any furniture's way in (couch, desks, grill…).
  // The little ones rest in the social corner (open floor round the couch and the jar), not between the desks,
  // where the desks would hide them. `zone`: "social" (default) or "all" (agents + social).
  safeSpot(g, zone = "social") {
    const S = g.S, rects = this.floor?.rects ?? [];
    const x0 = zone === "all" ? g.x0 : g.zones.xS + 6 * S, x1 = g.zones.xM - 8 * S;
    for (let k = 0; k < 24; k++) {
      const x = Math.round(x0 + Math.random() * (x1 - x0)), y = Math.round(g.midY + (Math.random() * 16 - 4) * S);
      const clearWay = rects.every((r) => x < r.x0 - 4 * S || x > r.x1 + 4 * S || y < r.y0 - 4 * S || y > r.y1 + 18 * S);
      // and not just behind something taller standing in front of it (the grill, the jar), where it would vanish
      const inView = rects.every((r) => r.y1 <= y || r.y1 - y > 34 * S || x < r.x0 - 12 * S || x > r.x1 + 12 * S);
      if (clearWay && inView) return { x, y };
    }
    return null;
  }

  // New spots for the toddler and the mammoth calf, out on the open floor in front of the furniture.
  wanderCritters() {
    const g = this.g;
    if (!g) return false;
    const S = g.S;
    const span = Math.max(60, g.end - g.start - 40);
    const pick = () => Math.round(g.start + 20 + Math.random() * span);
    const b = this.critters.baby, m = this.critters.mammoth;
    // (the toddler stays put while her mother comes to pick her up after the feast)
    const pickup = this.feast?.phase === "leave" && this.feast.babyDown && !this.feast.babyUp;
    if (!pickup && Math.random() < 0.6) { const sp = this.safeSpot(g); if (sp) this.critters.baby = { ...sp, since: Date.now() }; }
    if (!this.mTask && Math.random() < 0.5) {
      const nap = Math.random() < 0.35;
      this.critters.mammoth = nap ? { x: g.couchX + A.w("couch-lavender") + 10 * S, y: g.base.couch + 6 * S, nap: true, since: Date.now() }
        : { ...(this.safeSpot(g) ?? { x: pick(), y: g.floorY + 6 * S }), since: Date.now() };
    }
    return this.critters.baby !== b || this.critters.mammoth !== m;
  }

  // The mammoth calf's jobs. Fire: to the water jar, suck up a trunkful, to the grill, spray; again until the
  // fire is out. Bored: water up, wait under the pterodactyl's flight line, spray at it; a hit sends the bird
  // out through the window until tomorrow.
  mammothTask(g, gr, now, cx) {
    const S = g.S;
    if (gr.stage === "fire" && this.mTask?.kind !== "fire") this.mTask = { kind: "fire", phase: "toJar" };
    if (this.mTask?.kind === "fire" && gr.stage !== "fire") this.mTask = null;
    this.jet = null;
    const t = this.mTask;
    const c0 = this.critters.mammoth;
    if (!t) { if (c0.anim || c0.face) this.critters.mammoth = { x: c0.x, y: c0.y, since: c0.since }; return; }
    const at = this.at.mammoth;
    const arrived = (key) => at && at.spot === `mammoth-${key}` && (reached(at, now) || this.beside(at, now, 30 * S));
    const go = (key, x, y, extra = {}) => { this.critters.mammoth = { x, y, since: key, ...extra }; };
    const wake = (ms) => this.wakeAt("mammoth", now + Math.max(50, ms), cx);
    // Where the water cone painted in the spray sprite leaves the sprite (its mouth, 33 px wide sprite standing on
    // x: the right edge facing right, the left edge facing left), one pixel inside so the two overlap.
    const tip = (x, y, face) => ({ x: x + (face > 0 ? 16 : -15) * S, y: y - 24.5 * S });
    // The jar can be reached from either side: the side nobody is standing at, and the other one if it has not
    // got there within 8 s (someone chatting by the jar used to keep it waiting there for good).
    const jarSpot = (side) => ({ x: side < 0 ? g.coolerX - 12 * S : g.coolerX + A.w("cooler") + 12 * S, y: g.base.cooler + 4 * S, face: side < 0 ? 1 : -1 });
    if (t.jarSide == null) {
      const busy = (sp) => Object.entries(this.at).some(([k, a]) => k !== "mammoth" && a && Math.abs(this.posOf(a, now).x - sp.x) < 16 * S && Math.abs(this.posOf(a, now).y - sp.y) < 10 * S);
      t.jarSide = busy(jarSpot(-1)) && !busy(jarSpot(1)) ? 1 : -1; t.jarSince = now;
    }
    const jar = jarSpot(t.jarSide), jarKey = `jar${t.jarSide}`;
    if (t.phase === "toJar") {
      go(jarKey, jar.x, jar.y, { face: jar.face });
      if (arrived(jarKey)) { t.phase = "drink"; t.until = now + 3500; wake(3530); }
      else if (now - t.jarSince > 8000) { t.jarSide = -t.jarSide; t.jarSince = now; wake(100); }
      else wake(1000);
    } else if (t.phase === "drink") {
      go(jarKey, jar.x, jar.y, { face: jar.face, anim: "drink" });
      if (now >= t.until) { t.water = t.kind === "fire" ? TRUNK : 1; t.phase = "toTarget"; this.say([{ who: "mammoth", text: "/me hortumunu suyla dolduruyor 💧", delay: 0 }], cx); }
      else wake(t.until - now + 30);
    }
    if (t.kind === "fire" && (t.phase === "toTarget" || t.phase === "spray")) {
      const fx = g.at.counter + A.w("counter") + 14 * S, fy = g.base.counter + 4 * S;
      const target = { x: g.at.counter + A.w("counter") / 2, y: g.base.counter - A.h("counter") + 14 * S };
      if (t.phase === "toTarget") {
        go("fire", fx, fy, { face: -1 });
        if (arrived("fire")) { t.phase = "spray"; t.until = now + 2600; wake(2630); }
      } else {
        go("fire", fx, fy, { face: -1, anim: "spray" });
        const mp = at ? this.posOf(at, now) : { x: fx, y: fy }; // (it may stand beside its spot)
        // (water only while it stands and sprays: the walking sprite has no cone for the jet to continue)
        if (!at || now >= at.until) this.jet = { from: tip(mp.x, mp.y, -1), to: target, kind: "fire", face: -1 };
        if (now >= t.until) {
          const hp = (gr.hp ?? FIRE_HP) - t.water;
          if (hp <= 0) {
            this.setGrill({ stage: "out", since: now });
            this.spill("puddle", g.at.counter + A.w("counter") / 2, Math.min(g.floorY + 4 * S, g.base.counter + 6 * S));
            this.mTask = null;
            this.say([{ who: "mammoth", text: "pfrrrt! 💦 söndü!", delay: 0 },
              { who: this.present?.[0] ?? "sef", text: "aferin Tüylü! 👏", delay: 2500 }], cx);
          } else {
            this.setGrill({ ...gr, hp });
            t.phase = "toJar";
            this.say([{ who: "mammoth", text: "/me hâlâ yanıyor, daha su lazım! koşuyor", delay: 0 }], cx);
          }
          this.wakeAt("mammoth-after", Date.now() + 40, cx); // (no cx.notify() while rendering: Herdr refuses it)
        } else wake(t.until - now + 30);
      }
    }
    if (t.kind === "bird" && t.phase !== "toJar" && t.phase !== "drink") {
      // (sent by a double-click: aim under the bird's lap, a little right of its nest, where it always passes)
      const nest = t.sure ? this.birdNest(g) : null;
      t.tx ??= nest ? Math.round(Math.min(g.end - 40, nest.x + 120)) : Math.round(g.start + 60 + Math.random() * Math.max(60, g.end - g.start - 120));
      const ty = g.floorY + 9 * S;
      const bird = this.birdAt(now);
      if (this.birdGoneToday() || this.birdFlee && t.phase !== "spray") { this.mTask = null; return; } // gone for today
      // (between passes the bird is just off screen: keep waiting)
      if (t.phase === "toTarget") {
        go("aim", t.tx, ty, { face: 1 });
        if (arrived("aim")) { t.phase = "aim"; t.until = now + 45000; }
      }
      if (t.phase === "aim") {
        if (!bird && this.birdMode?.mode !== "fly") this.birdFly(now, cx); // curious: it comes out to look
        const face = bird && bird.x < t.tx ? -1 : 1;
        go("aim", t.tx, ty, { face });
        if (bird && Math.abs(bird.x - t.tx) < 170) { t.phase = "spray"; t.until = now + 1600; t.face = face; }
        else if (now > t.until + BIRD_PERIOD) { this.mTask = null; return; } // waited a whole pass and more
        else wake(700);
      }
      if (t.phase === "spray") {
        go("aim", t.tx, ty, { face: t.face, anim: "spray" });
        const b = this.birdAt(now) ?? bird;
        const bp = at ? this.posOf(at, now) : { x: t.tx, y: ty }; // (it may stand beside its spot)
        if (b && (!at || now >= at.until)) this.jet = { from: tip(bp.x, bp.y, t.face), to: b, kind: "bird", face: t.face };
        if (now >= t.until) {
          // Sent by a double-click it never misses: the jet follows the bird, so any bird still in the room is hit
          // (checking the distance at the end missed it: the bird flies ~380 px during the 1.6 s spray). If the bird
          // has just left the screen, it aims again and waits for the next lap instead of missing.
          if (t.sure && !b) { t.phase = "aim"; t.until = now + 45000; wake(700); return; }
          const hit = b && (t.sure || (Math.abs(b.x - t.tx) < 110 && Math.random() < 0.65));
          if (hit) {
            const win = [...(this.windowRects ?? [])].sort((p, q) => Math.abs(p.x + p.w / 2 - b.x) - Math.abs(q.x + q.w / 2 - b.x))[0];
            this.birdFlee = { x: b.x, y: b.y, start: now, wx: win ? win.x + win.w / 2 : b.x + 120, wy: win ? win.y + win.h * 0.45 : 10 };
            this.markBirdGone();
            this.say([{ who: "mammoth", text: "pfrrrt 💦 VURDUM!", delay: 0 },
              { who: this.present?.[0] ?? "kaya", text: "haha kuş sırılsıklam pencereden kaçtı! yarın gelir 😂", delay: 2200 }], cx);
          } else this.say([{ who: "mammoth", text: "/me ıskaladı, burnunu kırıştırıyor 😤", delay: 0 }], cx);
          this.mTask = null;
          this.wakeAt("mammoth-after-bird", Date.now() + 40, cx); // (no cx.notify() while rendering: Herdr refuses it)
        } else wake(Math.min(400, t.until - now + 30));
      }
    }
  }

  // The pterodactyl's flight along the wall: one pass every BIRD_PERIOD from far left (off screen) to the right.
  // Its position is a function of the clock, so the calf can aim at it. Gone for the rest of the day once hit.
  // Kept in Herdr's shared state (shared.json, survives reloads and restarts), with localStorage as a fallback.
  // Double-click on Tüylü: it fills its trunk at the jar, waits under the bird's lap (coaxing it out of its nest)
  // and sprays it; sent like this it never misses, so the splashed bird flees through the nearest window and stays
  // away until tomorrow. Busy with a fire, or the bird already gone today: it only says so.
  mammothCommand(cx) {
    if (this.mTask?.kind === "fire") { this.say([{ who: "mammoth", text: "/me önce yangını söndürmeli! 🔥", delay: 0 }], cx); return; }
    if (this.birdGoneToday()) { this.say([{ who: "mammoth", text: "/me etrafa bakınıyor: kuş bugün yok, yarın gelir 🪹", delay: 0 }], cx); return; }
    this.mTask = { kind: "bird", phase: "toJar", sure: true };
    this.say([{ who: "mammoth", text: "/me gözünü kuşa dikip testiye koşuyor 💧😈", delay: 0 }], cx);
    cx.notify();
  }

  birdGoneToday() {
    const today = new Date().toDateString();
    if (shared("stoneage.birdGone") === today) return true;
    try { return localStorage.getItem("office.birdGone") === today; } catch { return false; }
  }

  markBirdGone() {
    const today = new Date().toDateString();
    setShared("stoneage.birdGone", today);
    try { localStorage.setItem("office.birdGone", today); } catch {}
  }

  // The pterodactyl lives in its nest-cage on the wall above the social corner. It perches there (preening), and
  // now and then — or when clicked, or when the calf starts aiming — flies one lap of the room: to the far left,
  // across to the far right, back to the nest. One element per leg, drawn at the leg's start and then given its
  // end with a single linear transition (a gpui `loop` would fly back and forth).
  birdNest(g) {
    const x = g.at.birdnest, y = g.base.birdnest;
    if (x == null) return null;
    return { x: x + A.w("w-birdnest") / 2, y: y - 9 * A.S, left: x, base: y };
  }

  birdFly(now, cx) {
    const g = this.g, n = g && this.birdNest(g);
    if (!n || this.birdFlee || this.birdGoneToday() || this.birdMode?.mode === "fly") return;
    // A lap inside the room (never to the screen edges): out over the desks, back past the nest, home again.
    const W = this.size.width, S = A.S, v = 0.24;
    const left = g.zones.xA + 50, right = Math.min(W - 140, n.x + 300);
    const pts = [{ x: n.x, y: n.y }, { x: left, y: n.y + 6 * S }, { x: right, y: n.y - 6 * S }, { x: n.x, y: n.y }];
    const legs = [];
    let t = now + 60;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], d = Math.hypot(b.x - a.x, b.y - a.y) / v;
      legs.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, t0: t, t1: t + d });
      t += d;
    }
    this.birdMode = { mode: "fly", t0: now, legs };
    this.wakeAt("bird-fly", now + 60, cx);
  }

  birdAt(now) {
    if (this.birdFlee || this.birdGoneToday() || this.birdMode?.mode !== "fly") return null;
    const leg = this.birdMode.legs.find((l) => now < l.t1);
    if (!leg) return null;
    const k = Math.min(1, Math.max(0, (now - leg.t0) / Math.max(1, leg.t1 - leg.t0)));
    return { x: leg.x0 + (leg.x1 - leg.x0) * k, y: leg.y0 + (leg.y1 - leg.y0) * k };
  }

  birdEls(W, now, cx) {
    const g = this.g, n = g && this.birdNest(g);
    const S = A.S;
    const nestEl = n && A.SIZE["w-birdnest"] ? [A.still("w-birdnest", n.left, n.base)] : [];
    const y0 = n ? n.y : 14 + A.h("w-torch");
    if (this.birdFlee) {
      // Splashed: a startled moment, then it turns away from us and flies off through the nearest window,
      // shrinking as it goes (into the distance) and fading out past the window.
      const f = this.birdFlee, t = now - f.start, STARTLE = 450, AWAY = 1900;
      if (t > STARTLE + AWAY + 150) { this.birdFlee = null; this.birdMode = { mode: "perch" }; return nestEl; }
      if (!f.armed) {
        f.armed = true;
        const at = (ms) => Math.max(1, f.start + ms - now); // counted from the hit, not from this render
        cx.timer.after(at(STARTLE), (cx) => cx.notify());
        cx.timer.after(at(STARTLE + 90), (cx) => { f.go = true; cx.notify(); });
        cx.timer.after(at(STARTLE + AWAY + 200), (cx) => cx.notify());
      }
      if (t < STARTLE || !A.ANIM["ptero-away"]) {
        return [...nestEl, div().id(`ptero-startle-${f.start}`).absolute().left(f.x).top(f.y + 8).w(1).h(1)
          .child(A.clip("ptero-fly", 0, 0)).map((e) => M.loop(e, "top", { from: f.y + 4, to: f.y + 12, period: 160 }))];
      }
      const [aw, ah] = A.ANIM["ptero-away"], k = f.go ? 0.12 : 1;
      const w = aw * S * k, h = ah * S * k, cx0 = f.go ? f.wx : f.x, cy0 = f.go ? f.wy : f.y;
      return [...nestEl, image(A.anim("ptero-away")).id(`ptero-away-${f.start}`).absolute()
        .left(cx0 - w / 2).top(cy0 - h / 2).w(w).h(h).opacity(f.go ? 0 : 1)
        .transition("left", { duration: AWAY, easing: "ease-in" }).transition("top", { duration: AWAY, easing: "ease-in" })
        .transition("width", { duration: AWAY, easing: "ease-in" }).transition("height", { duration: AWAY, easing: "ease-in" })
        .transition("opacity", { duration: AWAY, easing: "ease-in" })];
    }
    if (this.birdGoneToday() || !n) return nestEl; // gone until tomorrow: an empty nest
    const f = this.fxFor("bird");
    const fly = this.birdMode?.mode === "fly" ? this.birdMode : null;
    const leg = fly?.legs.find((l) => now < l.t1);
    if (!leg) {
      if (fly) this.birdMode = { mode: "perch" };
      const [pw, ph] = A.ANIM["ptero-perch"] ?? [18, 16];
      const bw = pw * S, bh = ph * S;
      return [...nestEl, div().id("ptero-perch").absolute().left(n.x - bw / 2).top(n.y - bh).w(bw).h(bh)
        .child(this.moveWrap(A.clip(A.ANIM["ptero-perch"] ? "ptero-perch" : "ptero-fly", bw / 2, bh), f, S))
        .children([...this.fxEls(f, bw, bh, S), this.talkBubble("bird", -16, pw)].filter(Boolean))
        .cursor_pointer().on_click((_e, cx) => { this.poke("bird", "bird", cx); this.birdFly(Date.now(), cx); })];
    }
    // One element for the whole lap (no pop between legs): drawn at the nest first, then sent to each leg's end
    // in turn; at the end the perched bird takes over on the very same spot.
    const li = fly.legs.indexOf(leg);
    const moving = li > 0 || now >= leg.t0 + 40;
    this.wakeAt(`bird-leg-${fly.t0}-${li}`, moving ? leg.t1 : leg.t0 + 45, cx);
    const [cw, ch] = A.ANIM["ptero-fly"] ?? [30, 20], bw = cw * S, bh = ch * S;
    const name = leg.x1 < leg.x0 && A.ANIM["ptero-fly-l"] ? "ptero-fly-l" : "ptero-fly";
    const px = moving ? leg.x1 : leg.x0, py = moving ? leg.y1 : leg.y0;
    const dur = Math.max(100, Math.round(leg.t1 - Math.max(now, leg.t0)));
    return [...nestEl, div().id(`ptero-lap-${fly.t0}`).absolute().left(px - bw / 2).top(py - bh).w(bw).h(bh)
      .transition("left", { duration: dur, easing: "linear" })
      .transition("top", { duration: dur, easing: "linear" })
      .child(this.moveWrap(A.clip(name, bw / 2, bh), f, S))
      .children([...this.fxEls(f, bw, bh, S), this.talkBubble("bird", -16, cw)].filter(Boolean))
      .cursor_pointer().on_click((_e, cx) => this.poke("bird", "bird", cx))];
  }

  // Tüylü's trunk jet, drawn each frame while it sprays (about twenty frames a second, only then). The spray
  // sprite already shows a cone of water leaving the trunk, so this continues that cone: it starts at the cone's
  // mouth, leaves in the cone's direction, and is built from the same square pixels and the same three colours
  // (no smooth lines: those looked like a second, different water laid over the sprite). A thick stream with a
  // foam-white upper edge that thins out, breaks into runs of pixels and then single drops; at the target a
  // crown of drops and mist, and over a fire white steam. With reduced motion it is the same picture, still.
  waterJet(W, H) {
    const j = this.jet;
    if (!j) { this.jetT0 = null; return []; }
    const S = A.S, now = Date.now(), still = this.reducedMotion;
    this.jetT0 ??= now;
    if (!still) this.wakeAt("jet", now + 50, this.cxNow); // only while spraying (a few seconds)
    const T = still ? 0 : now, age = still ? 1e9 : now - this.jetT0;
    const { from: p0, to: p2 } = j;
    const face = j.face ?? (p2.x >= p0.x ? 1 : -1);
    const d = Math.hypot(p2.x - p0.x, p2.y - p0.y);
    // the arc: it leaves along the painted cone (about 15 degrees up, outward) and bends over to its target
    const k = Math.min(Math.max(d * 0.42, 14 * S), 70 * S);
    const c = { x: p0.x + face * 0.966 * k, y: p0.y - 0.259 * k - d * 0.06 };
    const at = (t) => { const u = 1 - t; return { x: u * u * p0.x + 2 * u * t * c.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p2.y }; };
    const tan = (t) => ({ x: 2 * (1 - t) * (c.x - p0.x) + 2 * t * (p2.x - c.x), y: 2 * (1 - t) * (c.y - p0.y) + 2 * t * (p2.y - c.y) });
    const snap = (v) => Math.round(v / S) * S;              // on the sprite pixel grid
    const px = (x, y, w, h, color, alpha = 1) => div().absolute().left(snap(x)).top(snap(y)).w(Math.max(S, snap(w))).h(Math.max(S, snap(h))).bg(color).opacity(alpha);
    const BLUE = "#4ba0c1", PALE = "#9db7cb", FOAM = "#ffffff", DEEP = "#3a86a8"; // the sprite's water colours (+ a shade)
    const front = Math.min(1, age / 380);                    // the stream shoots out and reaches the target
    const BREAK = 0.55;                                       // where the solid stream starts to break up
    const low = U.q() === "low";
    const step = low ? 2 : 1;                                 // one column per sprite pixel (two on low quality)
    const len = (Math.hypot(c.x - p0.x, c.y - p0.y) + Math.hypot(p2.x - c.x, p2.y - c.y) + d) / 2;
    const N = Math.max(8, Math.round(len / (S * step)));
    const tick = Math.floor(T / 70);                          // the pattern travels along the stream, a pixel a tick
    const els = [];
    let lastKey = "";
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      if (t > front) break;
      const p = at(t), g = tan(t), flat = Math.abs(g.x) >= Math.abs(g.y);
      const run = ((i - tick) % 12 + 12) % 12;               // position in the travelling pattern
      if (t <= BREAK) {
        // 1) the solid stream: as thick as the cone's mouth (6 px), thinning to 3; foam on its upper side,
        //    a darker pixel underneath
        const w = Math.max(3, Math.round(6 - 3 * (t / BREAK))) + (run === 5 && t > 0.12 ? 1 : 0);
        const key = flat ? `x${snap(p.x)}` : `y${snap(p.y)}`;
        if (key === lastKey) continue;
        lastKey = key;
        const foam = run < 3 || run === 7 ? FOAM : PALE;
        if (flat) {
          const top = p.y - (w * S) / 2;
          els.push(px(p.x, top, S * step, w * S, BLUE), px(p.x, top, S * step, S, foam), px(p.x, top + (w - 1) * S, S * step, S, DEEP));
          if (w > 4) els.push(px(p.x, top + S, S * step, S, run % 2 ? PALE : FOAM));
        } else {
          // (steep part: rows instead of columns, the foam on the outer side)
          const left = p.x - (w * S) / 2, outer = face * (g.y < 0 ? 1 : -1) > 0 ? (w - 1) * S : 0;
          els.push(px(left, p.y, w * S, S * step, BLUE), px(left + outer, p.y, S, S * step, foam), px(left + (w - 1) * S - outer, p.y, S, S * step, DEEP));
        }
      } else {
        // 2) the break-up: runs of pixels with growing gaps, then single drops that wander off the line; every
        //    twelfth one tears off and falls away
        const ph = (t - BREAK) / (1 - BREAK);
        const gap = ph < 0.35 ? run % 6 === 5 : ph < 0.7 ? run % 4 >= 2 : run % 3 !== 0;
        if (gap) continue;
        const w = ph < 0.35 ? 3 : ph < 0.7 ? 2 : 1;
        const off = (((i * 7) % 5) - 2) * S * ph * 1.4;
        const fall = run === 9 ? ph * ph * 10 * S : 0;
        const x = flat ? p.x : p.x + off - (w * S) / 2, y = (flat ? p.y + off - (w * S) / 2 : p.y) + fall;
        els.push(px(x, y, flat ? S * step : w * S, flat ? w * S : S * step, run % 4 === 0 ? FOAM : run % 4 === 1 ? PALE : BLUE));
        if (w > 1) els.push(flat ? px(x, y, S * step, S, FOAM) : px(x, y, S, S * step, FOAM));
      }
    }
    // 3) the impact (once the stream has arrived): a crown of square drops thrown up and out that fall back,
    //    (square pixels like the rest: a soft round mist patch looked pasted on)
    if (front >= 1) {
      const K = { low: 10, balanced: 18, high: 26 }[U.q()] ?? 18;
      for (let q = 0; q < K; q++) {
        const ph = ((T / 640) + q / K) % 1;
        const ang = -Math.PI * (0.08 + 0.84 * ((q * 0.618) % 1)), v = 0.6 + ((q * 0.37) % 0.7);
        const x = p2.x + Math.cos(ang) * v * ph * 22 * S, y = p2.y + Math.sin(ang) * v * ph * 18 * S + ph * ph * 22 * S;
        const sz = ph < 0.45 ? 2 * S : S;
        els.push(px(x - sz / 2, y - sz / 2, sz, sz, [FOAM, PALE, BLUE][q % 3], ph < 0.75 ? 1 : 0.6));
      }
    }
    // 4) over a fire: steam rising and drifting, in puffs of a few square pixels that thin out as they climb
    if (j.kind === "fire" && front >= 1) for (let q = 0; q < 7; q++) {
      const ph = ((T / 1100) + q / 7) % 1;
      const x = p2.x + (q - 3) * 3 * S + Math.sin(T / 400 + q) * 2 * S, y = p2.y - 6 * S - ph * 26 * S;
      const a = 0.75 * (1 - ph), big = ph < 0.5 ? 3 : 2, col = q % 2 ? "#f4f4f2" : "#dfe4e8";
      els.push(px(x, y, big * S, big * S, col, a), px(x + big * S, y + S, 2 * S, 2 * S, col, a * 0.8), px(x - S, y - S, 2 * S, S, "#ffffff", a * 0.7));
    }
    return els;
  }

  // Dino meets the toddler: a big lick, the toddler bursts into tears, mum (Çakıl) comes, scoops the toddler up
  // and walks out with it. The toddler is gone for the rest of the day (shared state `stoneage.babyGone`);
  // it comes back tomorrow, and the same happens again if Dino finds it. If Çakıl is one of the agents, she
  // leaves her desk for it and is back through the door 90 s later; otherwise she comes in as a visitor.
  babyHere() {
    const sc = this.babyScene;
    if (sc && (sc.phase === "carry" || sc.phase === "gone")) return false;
    return shared("stoneage.babyGone") !== new Date().toDateString();
  }

  babySceneTick(g, here, place, now, cx) {
    const S = g.S;
    let sc = this.babyScene;
    const wake = (ms) => this.wakeAt("baby", now + Math.max(50, ms), cx);
    if (!sc) {
      if (!this.babyHere() || !this.started) return;
      const b = this.at.baby, c = this.at.cat;
      if (!b || !c || c.hop || now < b.until || b.waitUntil) return; // baby sitting, dino on the floor
      const bp = this.posOf(b, now), cp = this.posOf(c, now);
      if (Math.abs(bp.x - cp.x) > 34 || Math.abs(bp.y - cp.y) > 14) return;
      const dir = cp.x <= bp.x ? -1 : 1; // dino on this side of the toddler
      const mom = here.find((a) => this.who[a.address] === "cakil");
      sc = this.babyScene = { phase: "lick", start: now, bx: bp.x, by: bp.y, lx: bp.x + dir * 13 * S, ly: bp.y, lface: -dir,
        momAddr: mom?.address ?? null };
      this.say([{ who: "cat", text: "/me bebeği kocaman yalıyor 👅", delay: 0 }], cx);
      wake(2600);
    }
    if (sc.momAddr && !here.some((a) => a.address === sc.momAddr)) {
      if (sc.phase === "carry" || sc.phase === "gone") { this.babyScene = null; return; } // she left with the toddler
      sc.momAddr = null; // her terminal closed: a visitor mother comes instead
    }
    const momKey = sc.momAddr ?? "mom";
    const near = { x: sc.bx + 16 * S, y: sc.by };
    if (sc.phase === "lick" && now - sc.start >= 2600) {
      sc.phase = "cry"; sc.cryAt = now;
      this.say([{ who: "baby", text: "UAAAAA 😭😭", delay: 0 },
        { who: this.present?.find((k) => k !== "cakil") ?? "kaya", text: "Çakıl! bebek ağlıyor!", delay: 1600 },
        { who: "cakil", text: "geldim geldim, ağlama yavrum 🤱", delay: 3200 }], cx);
      this.wanderCat();
    }
    // No way through for a whole minute (crowded room): the scene ends quietly instead of crying forever.
    if (sc.phase === "cry" && now - sc.cryAt > 60000) {
      if (!sc.momAddr) delete this.at.mom;
      this.babyScene = null; return;
    }
    if (sc.phase === "cry") {
      // Mum walks over (an agent from wherever she is, a visitor from the door).
      if (sc.momAddr) place[sc.momAddr] = { spot: "baby", x: near.x, y: near.y, face: -1 };
      const m = this.at[momKey];
      if (m && m.spot === "baby" && now >= m.until && !m.waitUntil && now - sc.cryAt > 1500) { sc.phase = "pickup"; sc.pickAt = now; wake(900); }
      else wake(500);
    }
    if (sc.phase === "pickup") {
      if (sc.momAddr) place[sc.momAddr] = { spot: "baby", x: near.x, y: near.y, face: -1 };
      if (now - sc.pickAt >= 900) {
        sc.phase = "carry";
        setShared("stoneage.babyGone", new Date().toDateString());
        delete this.at.baby;
      }
    }
    if (sc.phase === "carry") {
      if (sc.momAddr) place[sc.momAddr] = { spot: "door", x: g.door.x, y: g.door.y, face: -1 };
      const m = this.at[momKey];
      if (m && m.spot === "door" && now >= m.until && !m.waitUntil) {
        sc.phase = "gone"; sc.goneAt = now;
        if (!sc.momAddr) { delete this.at.mom; this.babyScene = null; return; }
        delete this.at[sc.momAddr];
        wake(90000);
      }
    }
    if (sc.phase === "gone" && now - sc.goneAt >= 90000) this.babyScene = null; // she comes back in through the door
  }

  // The mother as a visitor (when Çakıl isn't one of the agents): in through the door, to the toddler, out with it.
  visitorMom(g, now, cx) {
    const sc = this.babyScene;
    if (!sc || sc.momAddr || !["cry", "pickup", "carry"].includes(sc.phase)) return [];
    const S = g.S;
    const goal = sc.phase === "carry" ? { spot: "door", x: g.door.x, y: g.door.y } : { spot: "baby", x: sc.bx + 16 * S, y: sc.by };
    const at = this.walk("mom", goal.spot, goal.x, goal.y, pace(WALK), cx, g.door);
    const walking = now < at.until;
    const face = walking ? at.face : -1;
    const carrying = sc.phase === "carry" && A.ANIM["p-cakil-carry"];
    const anim = carrying ? (face < 0 ? "carry-l" : "carry") : walking ? this.walkAnim("p-cakil-", at, face < 0 ? "-l" : "") : "stand";
    return [{ y: at.cy + 0.1, el: this.walkerBox("mom", at).child(A.actor(A.SIZE["p-cakil"] ? "cakil" : A.CAST[0], anim))
      .children([this.talkBubble("cakil", (A.BOX_H - A.HEAD) * A.S - 20)].filter(Boolean)) }];
  }

  // One of the little ones: walks the floor (around furniture and feet), then sits or naps.
  critter(kind, g, cx) {
    const S = g.S;
    const c = this.critters[kind];
    if (!A.ANIM[`${kind}-walk`]) return null;
    if (c.x == null) { c.x = (kind === "baby" ? g.zones.xS - 30 * S : g.zones.xM - 20 * S); c.y = g.floorY + 6 * S; }
    const speed = pace(PET_WALK[kind] ?? PET_WALK.mammoth);
    const at = this.walk(kind, `${kind}-${c.since}`, c.x, c.y, speed, cx);
    const walking = Date.now() < at.until;
    if (!walking && c.face) at.face = c.face;
    if (kind === "baby" && ["lick", "cry", "pickup"].includes(this.babyScene?.phase)) {
      c.anim = this.babyScene.phase === "lick" ? null : "cry";
    } else if (kind === "baby" && c.anim === "cry") c.anim = null;
    const side = (at.face ?? 1) < 0 ? "-l" : "";
    const doing = walking ? "walk" : c.anim && A.ANIM[`${kind}-${c.anim}`] ? c.anim : c.nap && A.ANIM[`${kind}-sleep`] ? "sleep" : "sit";
    const vw = walking ? this.walkAnim(`${kind}-`, at, side) : null;
    const name = vw && vw.startsWith("walkup") || vw && vw.startsWith("walkdown") ? `${kind}-${vw}` : `${kind}-${doing}${side}`;
    const box = 40;
    const el = div().id(`critter-${kind}`).absolute().left(at.x - (box / 2) * S).top(at.y - box * S).w(box * S).h(box * S)
      .transition("left", { duration: at.dur, easing: "linear" })
      .transition("top", { duration: at.dur, easing: "linear" })
      .child(div().absolute().left((box / 2 - 9) * S).top((box - 2.5) * S).w(18 * S).h(4 * S).rounded_full().bg("#1a1008").opacity(0.28))
      .child(this.moveWrap(A.clip(A.ANIM[name] ? name : `${kind}-${doing}`, (box / 2) * S, box * S), this.fxFor(kind), S))
      .when(doing === "sleep", (el) => el.child(div().absolute().left((box / 2 + 8) * S).top(4 * S).text_size(9).font_bold()
        .text_color("#8b78d6").map((e) => M.frames(e, ["z", "zz", "zzz", ""], 900))))
      .children([...this.fxEls(this.fxFor(kind), box * S, box * S, S), this.talkBubble(kind, 4 * S, box)].filter(Boolean))
      .cursor_pointer().on_click((e, cx) => (kind === "mammoth" && e?.click_count >= 2 ? this.mammothCommand(cx) : this.poke(kind, kind, cx)));
    return { y: at.cy + 0.05, el };
  }

  // The reduced-motion flag is only on while this office builds its elements (other mods may share the runtime).
  render(cx) {
    // (set before anything is built: every element of this render, sprites included, follows the same policy)
    U.MOTION.reduced = this.reducedMotion = shared("stoneage.reducedMotion") === true;
    try { return this.renderOffice(cx); } finally { U.MOTION.reduced = false; }
  }

  renderOffice(cx) {
    this.cxNow = cx;
    // Until the strip's real size is known, draw only the empty room colour: laying the scene out for the default
    // size first put people on the wall for a frame after a reload. (A fallback timer covers a missing callback.)
    if (!this.sized) {
      if (!this.sizeWait) { this.sizeWait = true; cx.timer.after(400, (cx) => { this.sized = true; cx.notify(); }); }
      return div().id("office").size_full().bg("#6e5a4a").on_size_change((size, cx) => { this.size = size; this.sized = true; cx.notify(); });
    }
    const { width: W, height: H } = this.size;
    const real = agents();
    const list = [...real, ...this.unknownAgents(real)];
    // the part of the day by the scene time (the time button, or the real time on "clock"): daypart.js
    this.dayPart = DP.partOf(this.sceneMinute());
    // Agents on other machines (ssh machines in Herdr) sit at desks like everyone else; their nameplate names the machine.
    const now = Date.now();
    // Orca workers come in as coworkers while they work: a desk, a character, typing; read-only.
    const visitors = this.orcaFakes();
    let here = [...list, ...visitors];
    const all = terminals();
    setAgentOrder(real.map((a) => a.address));
    // The machine corner: the lab probe's machines (PULSE), else the machines added to Herdr over ssh (up to three).
    this.hosts = this.herdrHosts(list, all);
    this.mslots = this.machineSlots(this.hosts);
    this.mkeys = this.mslots.map((sl) => sl.key);
    this.machinesOn = this.mkeys.length > 0;
    this.mstate = this.machineStates();

    // Zoom follows the strip: drag the line under the office down and the scene grows. Whole steps only
    // (S = 1, 2 or 4 screen px per sprite px): sprite files are 4 px per sprite px, so on a 2x display S=1 is exactly
    // 2:1, S=2 1:1 and S=4 1:2 — never the soft, uneven 1.5x / 3x resampling. A step needs twice the height of the
    // one below it and the scene's minimum width at that scale (nothing may leave the viewport).
    const minAt = (k) => minWidth({ door: A.SIZE["door"][0], couch: A.SIZE["couch-lavender"][0], unit: D2.unit }, k);
    A.setScale(H >= 420 && W >= minAt(4) ? 8 : H < 210 || W < minAt(2) ? 2 : 4);
    const deskCount = Math.max(MIN_DESKS, here.length, ...Object.values(this.desk).map((i) => i + 1));
    this.deskCount = deskCount;
    this.blockedCount = list.filter((a) => a.status === "blocked").length;
    // Geometry and the collision grid only change with the strip's size, the desk count / page, the machine corner,
    // the portrait's place and the interns at each desk: rebuilt when one of those changes, reused otherwise (they
    // were ~25 % of a render). The grid's per-frame A* budget is reset every render.
    const cacheKey = [LOAD_ID, W, H, deskCount, A.S, this.mkeys.join("+"), (this.hosts ?? []).map((h) => h.name).join("+") || "-", this.deskPage ?? 0, this.portraitAt ?? "-",
      (this.windowRects ?? []).map((r) => r.x).join(",")].join("|");
    if (this.geoCache?.key !== cacheKey) this.geoCache = { key: cacheKey, g: this.geometry(W, H, deskCount) };
    const g = (this.g = this.geoCache.g);
    const floorKey = cacheKey + "|" + here.map((a) => `${this.desk[a.address]}:${Math.min(3, descendants(all, a.address).length)}`).join(",");
    if (this.floorCache?.key !== floorKey) {
      this.floorCache = { key: floorKey, F: this.buildFloor(g, W, H, here, all, deskCount) };
      // furniture came or moved (a class desk, interns): whoever's way now runs through it walks around instead
      for (const o of Object.values(this.at)) if (o.pts && !o.hop && now < o.until && this.floorCache.F.crossesFurniture(o.pts, now)) o.gx = NaN;
    }
    this.floor = this.floorCache.F;
    // planning budget for this render: 16000 A* steps and 12 ms over all walkers. (Herdr's script engine runs the
    // planner ~30x slower than node: a walk across the room plans in 7-10 ms here. A 4 ms limit, set from node
    // timings, cut every long walk short — the courier, the dino and desk walkers never got a path.)
    this.floor.frame(16000, 12);
    this.seats?.prune(Object.keys(this.at)); // (walkers who left the scene give their seats back)
    const geoKey = `${W}x${H}x${deskCount}`;
    if (this.geoKey && this.geoKey !== geoKey) for (const o of Object.values(this.at)) if (now < o.until) o.gx = NaN;
    this.geoKey = geoKey;
    // The strip itself was resized: every spot moved (rows, zones, furniture), so nobody keeps an old screen
    // position (a calf left floating on the wall). Everyone reappears at their place in the new room this frame,
    // without walking in from the door; animals pick new resting spots.
    const sizeKey = `${W}x${H}p${g.page}`; // (a new desk page counts as a new room)
    if (this.sizeKey && this.sizeKey !== sizeKey) {
      for (const k of Object.keys(this.at)) if (!k.startsWith("leave:")) delete this.at[k];
      this.critters = { baby: { since: 0 }, mammoth: { since: 0 } };
      this.cat = { goal: "sit", desk: null, since: Date.now() };
      this.started = false;
    }
    this.sizeKey = sizeKey;
    this.seat(here, g.door, cx);
    this.cast([...list, ...visitors]);
    this.track(list, now, cx);
    // Paged desks: only the shown page's coworkers are in the room; the others stay reachable through the pager
    // (and the sidebar). Nobody loses a desk: assignments are kept across pages.
    const onPage = new Set(g.deskIdx);
    this.offPage = here.filter((a) => this.desk[a.address] != null && !onPage.has(this.desk[a.address]));
    here = here.filter((a) => this.desk[a.address] == null || onPage.has(this.desk[a.address]));
    // Who is in #ofis now (for the banter and the nick list), and anyone who just walked in.
    this.present = list.map((a) => this.who[a.address]).filter(Boolean);
    this.idleWho = list.filter((a) => a.status === "idle").map((a) => this.who[a.address]).filter(Boolean);
    this.nicklist = [...new Set(this.present)].map((k) => `${T.PEOPLE[k]?.mode ?? ""}${T.PEOPLE[k]?.nick ?? k}`);
    for (const addr of this.joined ?? []) if (this.started && this.who[addr])
      this.say([this.dayPart === "morning" ? { who: this.who[addr], text: "/me esneyerek içeri giriyor 🥱 günaydın!", delay: 0 } : { ...T.joinLine(this.who[addr]), delay: 0 }], cx);
    this.joined = [];
    const S = g.S;
    D.setSceneWidth(W);
    // Window chases: one pass per CHASE_PERIOD (75 s), each drawn once then sent one way (see decor.js setChase).
    const chaseN = Math.floor(now / 75000);
    if (this.chase?.n !== chaseN) {
      this.chase = { n: chaseN, t1: now + 60, moving: false };
      cx.timer.after(60, (cx) => { if (this.chase?.n === chaseN) this.chase.moving = true; cx.notify(); });
      cx.timer.after((chaseN + 1) * 75000 - now + 30, (cx) => cx.notify());
    }
    D.setChase(this.chase);
    const byDesk = {};
    for (const a of here) byDesk[this.desk[a.address]] = a;
    const tabs = {};
    for (const s of spaces()) for (const t of s.tabs ?? []) tabs[t.id] = t;
    const branches = {};
    for (const p of panes()) branches[p.pane] = p.branch;

    // The feast: everyone eats from the roast on the hearth at once; when only bones are left the courier
    // walks in with a fresh lamb, puts it on the spit and walks out again.
    const party = this.party;
    const pizzaHere = Boolean(party);
    const counter = this.grillSide(g);
    this.hereNow = here;
    let gr = this.grillNow(now, cx);
    // At the feast everyone tears a bite off every EAT_TIME / 3 (only cooked meat).
    if (party && gr.stage === "cooked") {
      if (now - gr.lastBite >= EAT_TIME / 3) { this.bite(now); gr = this.grillNow(now, cx); }
      this.wakeAt("bite", gr.lastBite + EAT_TIME / 3, cx);
    }
    // Burnt (put out) or bare bones: the courier brings a fresh raw leg.
    if ((gr.stage === "bones" || gr.stage === "out") && !this.courierRun) this.courierRun = { start: now };
    const roast = this.grillSprite(gr);
    this.mammothTask(g, gr, now, cx);
    this.birdNow = this.birdEls(W, now, cx);

    // Where everyone goes. Long idlers take the couch while there's room; the rest
    // gather around the cooler (or the pizza), alternating sides, further out each pair.
    const idle = here.filter((a) => a.status === "idle").sort((a, b) => this.idleSince[a.address] - this.idleSince[b.address]);
    // (sooner in the evening, very soon at night: daypart.js NAP_AFTER)
    const napAfter = DP.NAP_AFTER[this.dayPart] ?? NAP_AFTER;
    const nappers = pizzaHere ? [] : idle.filter((a) => now - this.idleSince[a.address] > napAfter).slice(0, COUCH_SEATS);
    // the part of the day's routines, once on entering it (daypart.js; never replayed on the first look)
    for (const r of DP.entering(this.lastPart, this.dayPart)) this.dayRoutine(r, g, idle, now, cx);
    this.lastPart = this.dayPart;
    // Rock-paper-scissors (rps.js): two idlers play in front of the jar; they leave the chat ring while they do.
    const game = this.rpsTick(idle, nappers, idle.filter((a) => !nappers.includes(a)), Boolean(pizzaHere || this.party), now, cx);
    const playing = new Set(game ? [...game.players, game.loser].filter(Boolean) : []);
    const chatters = idle.filter((a) => !nappers.includes(a) && !playing.has(a.address));
    const place = {};
    // two places on the couch (parallel to the wall): on its seat, ~15 sprite px above the couch's feet, between the
    // log armrests (34 % and 64 % of its width)
    nappers.forEach((a, k) => { place[a.address] = { spot: "couch", x: g.couchX + A.w("couch-lavender") * (k ? 0.64 : 0.34), y: g.base.couch - 7 * S, face: 1 }; }); // walk goal inside the couch footprint; drawn COUCH_LIFT higher
    // A ring around the jar (chat) or behind the grill (feast): spots on an ellipse, spread in depth, everyone
    // facing the middle; the nav rules still keep them apart.
    const ringC = pizzaHere ? { x: g.zoneX + A.w("counter") / 2, y: g.base.counter, front: false }
      : { x: g.coolerX + A.w("cooler") / 2, y: g.base.cooler, front: true };
    const nC = Math.max(4, chatters.length);
    const arc = pizzaHere && g.grillBack ? FEAST.arc(chatters.length, ringC.x, ringC.y, 60 * S, 18 * S) : null;
    chatters.forEach((a, k) => {
      if (arc) { place[a.address] = { spot: "pizza", ...arc[k] }; return; }
      // a full, roomy ring (front and back of the jar, or round the grill): evenly spaced, starting front-left;
      // whoever stands behind is partly behind the jar, as in 2.5D
      // (up to four: either side of the jar first, every place at its own x, so nobody stands hidden behind another)
      const ang = chatters.length <= 4 ? Math.PI * [0.75, 0.25, 1.05, -0.05][k] : Math.PI * 0.9 + (2 * Math.PI * k) / nC;
      // (wider while a game is on, so the onlookers stand clear of the two players at the jar's front)
      const x = this.clearOfGrill(g, ringC.x + Math.cos(ang) * (game ? 84 : 60) * S, ringC.y + Math.sin(ang) * (game ? 20 : 16) * S);
      const y = ringC.y + Math.sin(ang) * (game ? 20 : 16) * S;
      place[a.address] = { spot: pizzaHere ? "pizza" : "cooler", x, y, face: x < ringC.x ? 1 : -1 };
    });
    if (game) this.rpsPlace(game, g, ringC, place, nappers, chatters, now, cx);
    // the feast button: everyone (agents and the rest of the cast as guests) round the grill
    this.feastEls = this.feastTick(g, here, place, { x: g.zoneX + A.w("counter") / 2, y: g.base.counter }, now, cx);
    // Someone hungry at the grill for a bite (they must still be idle; the bite counts once they've eaten).
    const sn = this.snack;
    if (sn) {
      const a = here.find((x) => x.address === sn.addr && x.status === "idle");
      if (!a || gr.stage !== "cooked") this.snack = null;
      else {
        const sat = this.at[sn.addr];
        if (sat?.spot === "pizza" && now >= sat.until && !sat.waitUntil && now >= sn.until) { this.bite(now); this.snack = null; }
        else {
          place[sn.addr] = { spot: "pizza", ...this.grillSide(g), face: 1 };
          this.wakeAt("snack", Math.max(sn.until, now + 1000), cx);
        }
      }
    }
    // A finished Orca worker takes its tablet to the chief's desk, waits a moment, then leaves.
    for (const [id, v] of Object.entries(this.orcaVisitors ?? {})) {
      if (v.phase !== "deliver") continue;
      const addr = `orca:${id}`, d = g.deskPos(this.tabletDesk());
      place[addr] = { spot: "deliver", x: g.deskRect(this.tabletDesk()).left + 12 * S, y: d.y + 9 * S, face: -1 };
      const at = this.at[addr];
      if (at?.spot === "deliver" && reached(at, now)) {
        v.arrivedAt ??= now;
        if (now - v.arrivedAt >= 2500) {
          delete this.orcaVisitors[id];
          this.orcaTablets = [...(this.orcaTablets ?? []).filter((t) => t > now), now + 15 * 60 * 1000];
          this.wakeAt("deliver-done", Date.now() + 40, cx); // (no cx.notify() while rendering: Herdr refuses it)
        } else this.wakeAt(`deliver-${id}`, v.arrivedAt + 2500, cx);
      }
    }
    this.handoverTick(g, here, place, now, cx);
    // At a desk you're in the chair beside it.
    for (const a of here) {
      const d = g.deskPos(this.desk[a.address]);
      place[a.address] ??= { spot: "desk", x: g.seat(this.desk[a.address]).x, y: d.y, face: -1 };
    }
    this.babySceneTick(g, here, place, now, cx);
    this.away = here.filter((a) => place[a.address].spot !== "desk").map((a) => this.desk[a.address]);
    if (this.cat.goal === "sleep" && !this.away.includes(this.cat.desk)) this.wanderCat();

    const alarmed = here.filter((a) => a.status === "blocked" && now - (this.blockedSince[a.address] ?? now) > ALARM_AFTER);
    this.alarmedNow = alarmed.length > 0; // (the alarm bird panics; room() runs after this)
    const outside = this.babyScene?.phase === "gone" && this.babyScene.momAddr;
    const people = here.filter((a) => a.address !== outside).map((a) => {
      const p = place[a.address];
      const start = this.started ? g.door : null;
      const at = this.walk(a.address, p.spot, p.x, p.y, pace(WALK), cx, start);
      // arrived = at the requested seat itself (not an alternate spot beside it), done walking, not waiting
      const arrived = reached(at, now);
      const seated = at.spot === "desk" && arrived;
      // On the couch they sit ON it: drawn over the couch (whose front edge is the floor line), not behind it.
      // (also on the last step onto it and the first one off it: nobody is ever behind the couch, it stands by the wall)
      const onCouch = (at.spot === "couch" && arrived) || (at.cy <= g.base.couch && at.cy > g.base.couch - DEPTH.couch * S
        && [at.x, at.fromX].some((x) => x > g.couchX && x < g.couchX + A.w("couch-lavender")));
      return {
        y: seated ? g.deskPos(this.desk[a.address]).y + 0.1 : onCouch ? g.base.couch + 0.2 : at.cy + 0.1, back: g.deskPos(this.desk[a.address]).back, seated, desk: this.desk[a.address],
        sitting: seated && sits(a.status),
        el: this.person(a, at, g, p.face, tabs[a.tab], alarmed.includes(a)),
      };
    });
    const sitting = new Set(people.filter((p) => p.sitting).map((p) => p.desk));
    const desks = g.deskIdx.map((i) => {
      const pos = g.deskPos(i);
      const a = byDesk[i];
      return { y: pos.y, chair: this.chair(i, pos, sitting.has(i)), el: this.deskAt(i, pos, g, a, a && tabs[a.tab], a && branches[a.pane], sitting.has(i)) };
    });
    const hour = this.now.getHours();
    // Light follows the clock minute by minute (dawn, day, golden hour, dusk, night): see light.js. The 🕐/☀️/🌙
    // button can pin it to day (12:00) or night (22:00) instead (shared "stoneage.timeMode": auto | day | night).
    const timeMode = this.timeMode = TIME_MODES.includes(shared("stoneage.timeMode")) ? shared("stoneage.timeMode") : "auto";
    const [lightHour, lightMin] = { morning: [7, 0], day: [12, 0], sunset: [18, 15], night: [22, 0] }[timeMode] ?? [hour, this.now.getMinutes()];
    const L = this.lightNow = dayLight(new Date(2000, 0, 1, lightHour, lightMin));
    U.QUALITY.mode = ["low", "balanced", "high"].includes(shared("stoneage.quality")) ? shared("stoneage.quality") : "balanced";
    // wall torches burn only when the room is dark enough (dusk, night, dawn); by day they stand unlit
    this.torchLit = L.torch >= 0.5;
    const dark = L.dark;
    const when = season(this.now);
    // Depth: everything standing on the floor is drawn back to front by where its feet are, so whoever walks
    // behind a desk or the couch is hidden by it and whoever walks in front covers it. At a desk: chair, the
    // person sitting on it, then the desk.
    const floorItems = [
      ...desks.flatMap((d) => [{ y: d.y - 0.3, el: d.chair }, { y: d.y, el: d.el }]),
      ...people.map((p) => ({ y: p.y, el: p.el })),
      ...this.lounge(g, pizzaHere, when, roast),
      ...(this.courierRun ? this.courier(counter, g, now, cx) : []),
      ...(this.delivery ? this.tabletRun(g, now, cx) : []),
      ...here.flatMap((a) => this.interns(a, descendants(all, a.address), g).map((el) => ({ y: g.deskPos(this.desk[a.address]).y + 3 * S, el }))),
      ...this.graduates(g, now, cx),
      ...this.leavers(g, now, cx),
      ...this.classroom(g, now, cx),
      this.kitty(g, cx),
      ...["baby", "mammoth"].filter((k) => k !== "baby" || this.babyHere()).map((k) => this.critter(k, g, cx)).filter(Boolean),
      ...this.visitorMom(g, now, cx),
      ...[this.tortoise(g, now, cx)].filter(Boolean),
      ...(this.feastEls ?? []),
    ];
    const floor = depthSort(floorItems);
    // the depths walkers can cross (furniture fronts, standing people): leg() redraws when one is crossed
    this.depthLines = [...new Set(floor.filter((o) => !o.ui).map((o) => Math.round(o.y * 2) / 2))];

    const hovered = here.find((a) => a.address === this.hovered);
    this.started = true;

    return div().id("office").size_full().relative().overflow_hidden().bg("#6e5a4a")
      .on_size_change((size, cx) => { this.size = size; this.sized = true; cx.notify(); })
      .children([
        ...this.room(W, H, g, L.sky, list, all, now, when),
        ...this.groundShadows(g),
        ...floor.filter((o) => !o.ui).map((o) => o.el),
        ...this.waterJet(W, H),
        ...lightLayer(L, { W, H, S, wallBottom: g.wallBottom, motion: !this.reducedMotion, torches: this.torchLit ? this.torchPts ?? [] : [],
          part: this.dayPart, glows: this.shroomSpots(g).map((m) => ({ x: m.x + A.w("t-glowshrooms") / 2, y: m.base - A.h("t-glowshrooms") * 0.55 })), windows: this.windowRects ?? [], fires: this.fireLights(g), screens: dark ? this.screenLights(g, byDesk) : [],
          lamp: g.at.lamp != null ? { x: g.at.lamp + A.w("floorlamp") / 2, y: g.floorY - A.h("floorlamp") + 8 * S } : null }),
        ...(this.fireflyEls ?? []),
        ...(this.torchLit && FIRE_FX ? this.flameEls ?? [] : []),
        ...this.foregroundFrame(W, H),
        ...floor.filter((o) => o.ui).map((o) => o.el),
        ...this.labels(g, byDesk, deskCount),
        ...(this.compactBoard ? [this.compactBoard] : []),
        ...(shared("stoneage.debug") === true ? this.debugEls(g, W, now) : []),
        ...(alarmed.length ? D.alarm(W, H, g.deskRect(this.desk[alarmed[0].address]).left + 20 * S) : []),
        ...(hovered && this.at[hovered.address] ? [this.thought(hovered, this.at[hovered.address], g)] : []),
        ...(list.length ? [] : [this.sign(W, g)]),
        ...this.orcaCard(),
        ...this.scoreCard(),
        div().absolute().left(6).top(6).flex().gap(4).children([this.ircButton(), this.motionButton(), this.timeButton(), this.qualityButton(), this.feastButton(), this.bellButton(), ...this.orcaButton(), this.debugButton(), ...this.waitingButton(list), ...this.pagerButtons(g)]),
      ]);
  }

  room(W, H, g, s, list, all, now, when) {
    const { P, S, wallBottom, zoneX } = g;
    const rail = wallBottom - 9 * P;
    // Cave: sandstone wall and packed-earth floor from two seamless tiles; where they meet, a darker rock lip
    // with a soft shadow instead of a skirting board.
    const T = 64 * S; // tile size on screen
    const tile = (name, top, bottom) => {
      const out = [];
      for (let y = top; y < bottom; y += T)
        for (let x = 0; x < W; x += T)
          out.push(image(`mods/stoneage/assets/${name}.png`).absolute().left(x).top(y).w(T).h(T));
      return out;
    };
    const els = [
      ...tile("bg-wall", 0, wallBottom),
      ...tile("bg-floor", wallBottom, H),
      // broad, faint patches of warmer / darker rock so the wall is not one even texture (fixed places)
      ...[0.07, 0.29, 0.52, 0.71, 0.9].map((k, i) => div().absolute().left(Math.round(W * k - 90 * S)).top(Math.round(wallBottom * (i % 2 ? 0.15 : 0.35)))
        .w(180 * S).h(Math.round(wallBottom * 0.55)).rounded_full().bg(i % 2 ? "#3a2618" : "#c47a3a").opacity(0.06)),
      // the rock ledge where wall meets floor: a lit top edge (light from the upper left), its face, its shadow
      div().absolute().left(0).top(wallBottom - 5 * S).w(W).h(1 * S).bg("#d8b88e").opacity(0.35),
      div().absolute().left(0).top(wallBottom - 4 * S).w(W).h(4 * S).bg("#5a4330").opacity(0.6),
      div().absolute().left(0).top(wallBottom).w(W).h(3 * S).bg("#2e2216").opacity(0.4),
      div().absolute().left(0).top(0).w(W).h(10 * S).bg("#1f160d").opacity(0.18), // ceiling shade
      // Depth on the floor: darker towards the back wall, lit towards the front edge.
      ...Array.from({ length: 8 }, (_, k) => {
        const band = (H - wallBottom) / 8;
        return div().absolute().left(0).top(wallBottom + k * band).w(W).h(band + 1).bg("#1a1008").opacity(0.3 * (1 - k / 8) ** 1.6);
      }),
      div().absolute().left(0).top(H - 6 * S).w(W).h(6 * S).bg("#fff2d8").opacity(0.06),
    ];

    // Along the wall. Over the room: windows and pictures, with the incident sign,
    // Employee of the Month in the first odd spots, and plants hanging
    // between. Either side of the room, where the strip is wide: furniture and more windows.
    const winH = Math.max(36, Math.min(96, rail - 44));
    const winWas = (this.windowRects ?? []).map((r) => r.x).join(",");
    this.windowRects = [];
    const weather = this.weather ?? (when === "winter" ? "snow" : null);
    const turns = new Map(all.map((t) => [t.address, t.turn ?? 0]));
    const star = [...list].sort((a, b) => (turns.get(b.address) ?? 0) - (turns.get(a.address) ?? 0))[0];
    const blockedNow = list.some((a) => a.status === "blocked");
    const specials = [
      // the bird's nest is placed from the portrait's spot (in geometry, before this runs): when the spot moves,
      // draw once more right away so the nest follows (else it waits for the next unrelated redraw)
      // (the alarm bird's cage hangs on the free wall just left of the portrait; it replaced the stone TV)
      (x) => { if (this.portraitAt !== x) { this.portraitAt = x; this.wakeAt("portrait", Date.now() + 40, this.cxNow); }
        const pic = D.portrait(x + 18, 10, winH + 6, star && (turns.get(star.address) ?? 0) > 0 ? { who: this.who[star.address], name: star.space_name } : null);
        if (!A.SIZE["w-alarmbird"]) return pic;
        const bird = D.alarmBird(x + 12 - A.w("w-alarmbird") - 14, 8, Math.floor((now - this.incident) / DAY), blockedNow, Boolean(this.alarmedNow));
        return div().absolute().left(0).top(0).size_full().child(bird).child(pic); },
    ];
    const clockX = zoneX - A.w("clock-cat") - 16;
    // (a nest beside the portrait sits in the portrait's own slot gap; only a free-standing nest reserves wall)
    const nestBusy = g.at.birdnest != null && !g.nestByPortrait ? [[g.at.birdnest - 14, g.at.birdnest + A.w("w-birdnest") + 14]] : [];
    // (machines stand against the wall: nothing hangs behind them)
    const machinesWall = g.machinesCompact ? [] : (this.mkeys ?? []).filter((m) => g.mSlot?.[m]).map((m) => [g.mSlot[m].x - 14, g.mSlot[m].x + g.mSlot[m].w + 14]);
    const busy = [...nestBusy, ...machinesWall, [g.doorX - 14, g.doorX + A.w("door") + (g.at.hearth != null ? A.w("hearth") + 4 * S + 14 : g.at.umbrellas == null ? 14 : A.w("umbrellas") + 6 * S + 14)], [clockX - 14, zoneX + 164 + (A.SIZE["w-tally"] ? A.w("w-tally") + 10 : 0)]];
    const furniture = [...WALL_FURNITURE];
    const base = g.wallBase + 2 * S;
    let pictures = 0, windows = 0;
    this.shownSlices = this.nextSlices ?? []; this.nextSlices = []; // last render's windows (positions are stable)
    for (let x = 16, k = 0, side = 0; x < W - 40;) {
      const hit = busy.find(([a, b]) => x + 120 > a && x < b);
      if (hit) { x = hit[1]; continue; }
      const outside = x + 120 < g.start - 8 || x > g.end + 8;
      if (outside) {
        // furniture, window, furniture, window…
        const name = side++ % 2 === 0 ? furniture[0] : null;
        if (name && (x + A.w(name) < g.start - 8 || x > g.end + 8) && x + A.w(name) < W - 8) {
          els.push(D.against(furniture.shift(), x, base));
          x += A.w(name) + 16;
        } else if (x + 120 < W - 8) {
          this.windowRects.push({ x, y: 18, w: 120, h: winH, k: this.sliceAt(x, W) });
          els.push(D.windowPane(x, 18, 120, winH, s, weather, this.sliceAt(x, W), this.windowLife(this.sliceAt(x, W), s, 120, winH)));
          x += 136;
        } else break;
        continue;
      }
      if (x + 120 > W - 8) break;
      if (k % 2 === 1 && specials.length) els.push(specials.shift()(x));
      else if (k % 5 === 4) {
        // the picture slots take turns: one banner (hand print, then sun), a cave painting, the other banner…
        // single banners, each centred in its own slot, so they hang apart with wall between them
        const turn = pictures++ % 4, banner = turn === 0 ? "w-banner-hand" : turn === 2 ? "w-banner-sun" : null;
        if (banner && A.SIZE[banner]) els.push(A.still(banner, x + 60 - A.w(banner) / 2, 14 + A.h(banner)));
        else {
          const pic = PICTURES[Math.floor(turn / 2) % PICTURES.length];
          els.push(D.picture(x + 60 - A.w(pic[0]) / 2, 22, pic));
        }
      } else { this.windowRects.push({ x, y: 18, w: 120, h: winH, k: this.sliceAt(x, W) }); els.push(D.windowPane(x, 18, 120, winH, s, weather, this.sliceAt(x, W), this.windowLife(this.sliceAt(x, W), s, 120, winH))); }
      const gap = x + 170;
      if (!busy.some(([a, b]) => gap + 30 > a && gap - 30 < b) && gap + 30 < g.end)
        // (wall torches now hang between the desks, see sconces())
      k++;
      // Past the room's right edge the wall packs tight again.
      x = x + 220 > g.end - 60 ? Math.max(x + 136, g.end + 12) : x + 220;
    }
    // the jar and the tower stand where the windows' light lands: when the windows moved, lay the room out again
    if ((this.windowRects ?? []).map((r) => r.x).join(",") !== winWas) this.wakeAt("windows", Date.now() + 40, this.cxNow);
    // at night, fireflies blink in the dark outside every window (a few each, drifting; none on low quality or with
    // reduced motion)
    // (drawn above the light layer, see renderOffice: the moonlit views are redrawn over the room there)
    this.fireflyEls = [];
    if (this.dayPart === "night" && U.q() !== "low" && !this.reducedMotion) (this.windowRects ?? []).forEach((r, i) => {
      for (let k = 0; k < 3; k++) {
        const fx = r.x + r.w * (0.22 + 0.27 * k) + ((i * 13 + k * 7) % 9) * S, fy = r.y + r.h * (0.3 + 0.18 * ((i + k) % 3));
        this.fireflyEls.push(div().absolute().left(Math.round(fx)).top(Math.round(fy)).size(Math.max(2, S)).rounded_full().bg("#e6ff7a")
          .map((e) => M.loop(e, "opacity", { from: 0, to: 1, period: 1300 + ((i * 3 + k) % 5) * 370 }))
          .map((e) => M.loop(e, "left", { from: Math.round(fx - 4 * S), to: Math.round(fx + 4 * S), period: 4200 + k * 900 }))
          .map((e) => M.loop(e, "top", { from: Math.round(fy - 3 * S), to: Math.round(fy + 3 * S), period: 3300 + k * 700 })));
      }
    });
    els.push(...backLight(this.lightNow, { W, H, S, wallBottom: g.wallBottom, windows: this.windowRects ?? [], motion: !this.reducedMotion }));
    els.push(D.door(g.doorX, g.wallBase, now < (this.doorUntil ?? 0), this.torchLit));
    if (g.at.umbrellas != null) els.push(D.against("umbrellas", g.at.umbrellas, base));
    els.push(D.clock(clockX, 6, this.now));
    const count = (st) => list.filter((a) => a.status === st).length;
    const napping = list.filter((a) => this.at[a.address]?.spot === "couch").length;
    const interns = list.reduce((n, a) => n + descendants(all, a.address).length, 0);
    if (A.SIZE["w-tally"]) els.push(this.tallyStone(zoneX + 160, 18));
    // On a short wall (sprite scale 1) the board is one compact line of counts in the UI layer, top right under
    // the button row (drawn above the wall pieces, never covered by the bird cage), and when the machine corner is
    // compact too it carries the three machines' status dots (their tablets would hang onto the floor).
    const boardRows = [
      ["#4a90e0", `ÇALIŞAN   ${count("working")}`],
      ["#4faa68", `BİTEN     ${count("done")}`],
      ["#e86a6a", `BEKLEYEN  ${count("blocked")}`],
      ["#9a93a8", `MOLADA    ${count("idle") - napping}`],
      ["#d9a441", `BELİRSİZ  ${count("unknown")}`, count("unknown") > 0],
      ["#8b78d6", `UYUYAN    ${napping}`, napping > 0],
      ["#e08a4f", `STAJYER   ${interns}`, interns > 0],
      ["#e8604f", "ŞÖLEN!!", Boolean(this.party)],
      ["#3fb5a4", `ORCA İŞÇİ ${this.orcaBusy ?? 0}`, (this.orcaBusy ?? 0) > 0],
    ];
    this.compactBoard = null;
    if (S < 2) {
      const tm = this.machinesOn && g.machinesCompact ? this.mstate : null;
      const dots = tm ? this.mslots.map((sl) => [U.LEVEL[tm[sl.key]?.level] ?? U.LEVEL.unknown, sl.label]) : [];
      // right-aligned inside the scene's own width (not the window's edge)
      this.compactBoard = div().absolute().left(0).top(28).w(W - 6).flex().justify_end()
        .child(D.whiteboard(null, 0, true, [...boardRows, ...dots]));
    } else els.push(D.whiteboard(zoneX, 14, false, boardRows));
    els.push(...this.sconces(g));
    els.push(...this.furnishWall(g, W));
    // A pterodactyl glides past the cave openings every so often.
    els.push(...(this.birdNow ?? []));
    // A robot vacuum doing laps along the baseboard.
    // (the old lapping roomba is gone: the cleaning tortoise only comes out when something was spilled)
    // (no ceiling garland: owner asked for a clean ceiling, 2026-12-10)
    if (when === "newyear") els.push(D.banner(W, rail - 30, "HAPPY NEW YEAR", "#a98be8"));
    if (when === "valentine") els.push(D.banner(W, rail - 30, "♥  HAPPY VALENTINE'S  ♥", "#f08fa8"));
    return els;
  }

  // The machine corner: MERGEN's fox sleeps by its stone laptop and types when a model is loaded or the CPU works,
  // TULPAR's raptor runs its wheel while the GPU works, TENGRI's kiln roars,
  // TAMGA's owl carves during the nightly backup. Offline machines go grey.
  machines(g) {
    const S = g.S;
    const tm = this.mstate;
    const slot = (m) => this.mslots.find((sl) => sl.key === m);
    const info = (m, st) => {
      const h = slot(m)?.host;
      if (!this.probeOn && h) return h.state === "ready" ? TX.host.info(h.agents, h.shells.length) : h.state === "loading" ? TX.host.connecting : TX.host.unavailable;
      if (st.level === "unknown") return TX.unknown;
      if (st.level === "offline") return TX.offline;
      if (m === "m-tamga") return TX.backup[st.level] ?? TX.unknown;
      const g1 = m === "m-mergen" ? (st.cpu == null ? TX.cpuUnknown : TX.cpu(st.cpu)) : st.gpu == null ? TX.gpuUnknown : TX.gpu(st.gpu);
      const m1 = st.models == null ? TX.modelsUnknown : TX.models(st.models);
      const t1 = st.temp != null && ["hot", "fever", "cooling"].includes(this.heat?.[m]?.heat) ? ` · ${st.temp}°` : "";
      return (st.level === "warning" ? `${TX.level.warning} ${TX.vram(Math.round(st.vram * 100))}` : `${g1} · ${m1}`) + t1;
    };
    // heat from the probe's temperatures (telemetry.js heatState), kept per machine between renders
    this.heat ??= {};
    for (const m of ["m-tulpar", "m-tengri"]) {
      const t = tm[m]?.level === "offline" ? null : tm[m]?.temp ?? null;
      if (this.heat[m]?.temp !== t || this.heat[m]?.heat === "cooling") this.heat[m] = heatState(this.heat[m], t, Date.now());
    }
    const state = Object.fromEntries(this.mkeys.map((m) => {
      const st = tm[m] ?? { level: "unknown" };
      const known = !["unknown", "offline"].includes(st.level);
      return [m, { ...st, up: st.level !== "offline", known, busy: ["active", "high", "warning", "running", "failed"].includes(st.level), info: info(m, st) }];
    }));
    // compact corner (no room for the machine sprites): their three tablets, one line each, stacked
    // compact corner on a short wall: the status board carries the machines' dots (room())
    if (g.machinesCompact && this.machinesOn && S < 2) return [];
    // compact corner on a tall wall: the three tablets stacked UP the wall from its foot (never onto the floor)
    if (g.machinesCompact && this.machinesOn) return this.mkeys.map((m, k) => {
      const st = state[m];
      return { ui: true, y: 0, el: div().absolute().left(g.tabletsX).w(70).flex().justify_end().top(g.wallBottom - 4 * S - (this.mkeys.length - k) * 22)
        .child(U.tablet(slot(m).label, "", st.level, st.known ? st.models ?? 0 : 0)) };
    });
    return this.mkeys.flatMap((m) => {
      const x = g.at[m], f = g.base[m];
      if (x == null) return [];
      const st = state[m];
      let name = `${m}-${st.busy ? "busy" : "idle"}`;
      if (m === "m-tulpar") name = this.tulparMood(st, name);
      if (m === "m-tamga") name = this.tamgaMood(st, name);
      if (m === "m-tengri") name = this.tengriMood(st, name);
      const label = slot(m).label;
      const k = g.mScale ?? 1, mw = A.w(name) * k, mh = A.h(name) * k;
      const [sx, sy] = MACHINE_SHIFT[name] ?? [0, 0];
      const back = f < g.floorY - 4 * S; // back-row machines: label above, so the front one never hides it
      return [
        // offline: greyed out; unknown (probe silent or unreadable): half-faded, caption says so
        { y: f, el: A.still(name, x + sx * S * k, f + sy * S * k, S * k).when(!st.up, (el) => el.opacity(0.35)).when(st.up && !st.known, (el) => el.opacity(0.6)) },
        ...(st.up ? this.heatFx(this.heat[m]?.heat, x, f, mw, mh, S) : []),
        // click the machine: its card (machineCard); a second click, or a click on the card, closes it
        { ui: true, y: f + 0.02, el: div().id(`mcard-hit-${m}`).absolute().left(Math.round(x)).top(Math.round(f - mh)).w(Math.round(mw)).h(Math.round(mh))
          .cursor_pointer().on_click((_e, cx) => { this.card = this.card === m ? null : m; this.cardAt = Date.now(); cx.notify(); }) },
        ...(this.card === m ? [{ ui: true, y: 1e6, el: this.machineCard(g, m, x, f, mw, mh, back) }] : []),
        // a stone tablet above it (name / reading in its state colour), drawn in the label layer above the light
        { ui: true, y: f + 0.01, el: div().absolute().left(Math.round(g.mSlot[m]?.x ?? x)).top(back ? f - mh - 15 * S : f + 1 * S).w(Math.round(g.mSlot[m]?.w ?? mw)).flex().justify_center()
          .child(U.tablet(label, S >= 2 && (g.mSlot[m]?.w ?? 0) >= 86 ? st.info : "", st.level, st.known ? st.models ?? 0 : 0, st.known && st.gpu != null ? st.gpu / 100 : null)) },
      ];
    });
  }

  // Machines added to Herdr (ssh, `hc machine add`): connection state, and what runs there: agents (they sit at
  // desks like everyone else) and plain shells (their people sit in the classroom, classroom()).
  herdrHosts(list, all) {
    let ms = [];
    try { ms = herdrMachines() ?? []; } catch { ms = []; }
    const agentAt = new Set(list.map((a) => a.address));
    return ms.filter((m) => m?.name).map((m) => {
      const there = all.filter((t) => typeof t.address === "string" && t.address.startsWith(`${m.name}/`) && t.state === "live");
      const shells = there.filter((t) => !agentAt.has(t.address));
      return { name: m.name, state: m.layout, agents: there.length - shells.length, shells };
    });
  }

  // Which machines stand in the corner, each on one of the machine sprites: with the lab probe this computer
  // (MERGEN, read by LOCAL_PROBE) and the probe's three
  // (TULPAR, TENGRI, TAMGA; a Herdr machine of the same name adds its connection to the card), else the first
  // three Herdr machines in order (named after them). None of either: no corner.
  machineSlots(hosts) {
    if (this.probeOn) return MACHINES.map((key) => {
      const label = key.slice(2).toUpperCase();
      return { key, label, host: hosts.find((h) => h.name.toLowerCase() === label.toLowerCase()) ?? null };
    });
    return hosts.slice(0, REMOTE_MACHINES.length).map((host, i) => ({ key: REMOTE_MACHINES[i], label: host.name.toUpperCase(), host }));
  }

  // Each corner machine's state in telemetry.js's terms: the probe's reading, or for a Herdr machine its
  // connection (ready → active while anything runs there, else idle; loading → unknown; unavailable → offline).
  machineStates() {
    if (this.probeOn) return readPulse(this.pulse);
    return Object.fromEntries(this.mslots.map(({ key, host }) => {
      const busy = host.agents + host.shells.length > 0;
      const level = host.state === "ready" ? (busy ? "active" : "idle") : host.state === "loading" ? "unknown" : "offline";
      return [key, { level, gpu: null, models: null, temp: null, vram: null }];
    }));
  }

  // The machine card: a stone tablet over the machine with what the probe knows (machinecard.js) and its last 30
  // minutes as small bar graphs. Kept inside the strip; closes on a click, or by itself after two minutes.
  machineCard(g, m, x, f, mw, mh, back) {
    const S = g.S, W = this.size?.width ?? 800, now = Date.now();
    if (now - (this.cardAt ?? 0) > 120000) { this.card = null; return div(); }
    this.wakeAt("card", (this.cardAt ?? now) + 120050, this.cxNow);
    const sl = this.mslots.find((s1) => s1.key === m);
    const c = this.probeOn ? cardModel(this.pulse, m, this.pulseHist ?? {}, now, TX.card)
      : { title: sl?.label ?? m, level: this.mstate?.[m]?.level ?? "unknown", lines: [], graphs: [] };
    const own = c.lines.length; // (lines after these are added here: Herdr, the morning check)
    // a machine added to Herdr: connected or not, and how many agents / plain shells run there
    const h = sl?.host;
    if (h) {
      c.lines.push([TX.host.label, h.state === "ready" ? TX.host.connected : h.state === "loading" ? TX.host.connecting : TX.host.unavailable]);
      if (h.state === "ready") c.lines.push([TX.host.terms, TX.host.count(h.agents, h.shells.length)]);
    }
    // TAMGA: the latest morning check (Orca, 08:00) under its own lines
    if (m === "m-tamga" && this.morning) {
      const mr = this.morning, d = mr.at ? new Date(mr.at) : null;
      const when = d ? `${d.getDate()} ${TX.score.months[d.getMonth()]} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "";
      c.lines.push([TX.morning.short, mr.ok ? `${when}` : `⚠ ${when} ${TX.morning.failed}`]);
      if (!mr.ok) c.lines.push(["", mr.error]);
      if (mr.ok) for (const l of mr.lines.slice(0, 4)) c.lines.push(["", l]);
    }
    // The card. One accent colour per machine; a header with a monogram, the name, what the machine is for and its
    // state (dot + words, never colour alone); then a bento block (the load as the big tile, two small tiles beside
    // it), the memory split by who holds it, the models (the image model as its own strip, language models as
    // chips: lit in memory, dim installed), plain rows, and the 30-minute graphs on a shared time axis.
    const rich = Array.isArray(c.stats);
    const COLW = rich ? 254 : 234, GH = 20, PAD = 8, GAP = 8;
    const INK = "#1f1711", SLATE = "#342d27", TILE = "#27201a", RULE = "#5c5349", IMG = "#c58bff";
    const ACC = { "m-tulpar": "#ff9f43", "m-tengri": "#6fc3ff", "m-mergen": "#9fd67a", "m-tamga": "#5fd0c0" }[m] ?? U.COLOR.torch;
    const lc = U.LEVEL[c.level] ?? U.LEVEL.unknown;
    const live = c.level === "active" || c.level === "high" || c.level === "warning" || c.level === "running";
    const small = (t, colr = U.COLOR.stoneLight) => div().text_size(U.TYPE.small).text_color(colr).whitespace_nowrap().child(t);
    const head = (t) => div().text_size(U.TYPE.small).font_bold().text_color(U.COLOR.stoneLight).whitespace_nowrap().child(t);
    const pulse = (el, on, period = 900) => (on ? M.loop(el, "opacity", { from: 0.35, to: 1, period }) : el);
    const col = (kind, v, raw) => kind === "up" ? (v ? U.LEVEL.ok : U.LEVEL.warning)
      : kind === "temp" ? (raw >= 85 ? U.LEVEL.warning : raw >= 70 ? U.LEVEL.high : "#8f867a") : (v >= 0.8 ? U.LEVEL.high : v >= 0.1 ? ACC : "#8f867a");
    const fracCol = (v) => (v >= 0.9 ? U.LEVEL.warning : v >= 0.75 ? U.LEVEL.high : ACC);
    const stateText = TX.level[c.level] ?? TX.backup[c.level] ?? (c.level === "offline" ? TX.offline : TX.unknown);
    const gb = (mib) => (mib >= 10240 ? `${Math.round(mib / 1024)}` : (mib / 1024).toFixed(1));
    // ── bento: the big tile (load) with a segmented gauge, two small tiles beside it ──
    const SEG = 18;
    const heroTile = (s1) => div().flex_1().flex().flex_col().justify_between().gap(4).px(7).py(6).rounded(6).bg(TILE).border_1().border_color(`${ACC}44`)
      .child(head(s1.label))
      .child(div().flex().items_end().gap(2)
        .child(div().text_size(24).font_bold().text_color(s1.frac == null ? U.COLOR.stoneLight : s1.frac >= 0.8 ? U.LEVEL.high : U.COLOR.textLight).child(s1.value))
        .when(Boolean(s1.unit), (el) => el.child(div().pb(4).text_size(U.TYPE.label).font_bold().text_color(U.COLOR.stoneLight).child(s1.unit))))
      .child(div().flex().gap(1).children(Array.from({ length: SEG }, (_x, k) =>
        div().flex_1().h(6).rounded(1).bg(s1.frac != null && k < Math.round(s1.frac * SEG) ? fracCol(s1.frac) : k === 0 && s1.frac != null && s1.frac > 0 ? fracCol(s1.frac) : INK))));
    // a small tile: the label and its value on one line, a thin gauge under them
    const miniTile = (s1) => div().flex_1().flex().flex_col().justify_center().gap(3).px(6).py(4).rounded(6).bg(TILE)
      .child(div().flex().items_center().justify_between().gap(4)
        .child(small(s1.label))
        .child(div().text_size(U.TYPE.body).font_bold().whitespace_nowrap()
          .text_color(s1.bad ? U.LEVEL.warning : s1.hot >= 85 ? U.LEVEL.warning : s1.hot >= 70 ? U.LEVEL.high : U.COLOR.bone).child(s1.value)))
      .child(div().w_full().h(3).rounded(1).bg(s1.frac == null ? TILE : INK)
        .when(s1.frac != null, (e2) => e2.child(div().h_full().rounded(1).w(`${Math.round(Math.max(0.03, Math.min(1, s1.frac ?? 0)) * 100)}%`).bg(s1.hot != null ? col("temp", 0, s1.hot) : fracCol(s1.frac ?? 0)))));
    const bento = !rich ? null : c.hero
      ? div().flex().gap(4).child(heroTile(c.stats[0])).child(div().w(118).flex().flex_col().gap(4).children(c.stats.slice(1, 3).map(miniTile)))
      : div().flex().gap(4).children(c.stats.map(miniTile));
    // ── memory: one bar split by who holds it (language models, the image model, everything else), then free ──
    const me = c.memory, PARTC = { llm: ACC, image: IMG, other: "#8f867a" };
    const parts = me ? me.parts.filter((q) => q.mib >= 100) : []; // under 0.1 GB: not worth a slice
    const memBox = !me ? null : div().flex().flex_col().gap(4).px(7).py(6).rounded(6).bg(TILE)
      .child(div().flex().items_center().justify_between()
        .child(head(me.title.toUpperCase()))
        .child(div().flex().items_end().gap(3)
          .child(div().text_size(U.TYPE.label).font_bold().text_color(U.COLOR.bone).whitespace_nowrap().child(`${gb(me.used)} / ${gb(me.total)} GB`))
          .child(small(`${Math.round((me.used / me.total) * 100)} %`, me.used / me.total >= 0.9 ? U.LEVEL.warning : U.COLOR.textDim))))
      .child(div().h(8).w_full().flex().rounded(4).bg(INK).overflow_hidden().children(parts.map((q) =>
        div().h_full().w(`${Math.max(1.5, (q.mib / me.total) * 100).toFixed(1)}%`).bg(PARTC[q.key]).border_r_1().border_color(INK))))
      .child(div().flex().flex_wrap().gap(7).children([...parts.map((q) => [PARTC[q.key], TX.card.part[q.key], q.mib]), [INK, TX.card.part.free, Math.max(0, me.total - me.used)]].map(([pc, pl, pm]) =>
        div().flex().items_center().gap(3)
          .child(div().size(6).rounded(2).bg(pc).border_1().border_color(RULE))
          .child(small(`${pl} ${gb(pm)}`, U.COLOR.textDim)))));
    // ── models ──
    const mo = c.models, onSet = new Set((mo?.loaded ?? []).map(modelName));
    const chipNames = mo ? [...new Set([...(mo.loaded ?? []).map(modelName), ...(mo.installed ?? []).map(modelName)])] : [];
    const chip = (name) => { const on = onSet.has(name);
      return div().flex().items_center().gap(3).px(5).py(1).rounded(8).border_1()
        .bg(on ? ACC : TILE).border_color(on ? U.COLOR.textLight : RULE)
        .when(on, (el) => el.child(pulse(div().size(4).rounded_full().bg(INK), true, 1100)))
        .child(div().text_size(U.TYPE.small).whitespace_nowrap().when(on, (el) => el.font_bold()).text_color(on ? INK : U.COLOR.textDim).child(name)); };
    const im = mo?.image, imOn = im && im.state !== "idle";
    const imageStrip = !im ? null : div().flex().items_center().justify_between().gap(4).px(6).py(3).rounded(6).border_1()
      .bg(im.state === "busy" ? `${IMG}40` : `${IMG}1c`).border_color(imOn ? IMG : `${IMG}66`)
      .child(div().flex().items_center().gap(4)
        .child(pulse(div().size(6).rounded(1).bg(imOn ? IMG : `${IMG}66`), im.state === "busy", 500))
        .child(div().flex().flex_col()
          .child(small(TX.card.image.toUpperCase(), IMG))
          .child(div().text_size(U.TYPE.body).font_bold().whitespace_nowrap().text_color(imOn ? U.COLOR.textLight : U.COLOR.textDim).child(im.name || "?"))))
      .child(div().flex().flex_col().items_end()
        .child(div().px(5).py(1).rounded(8).bg(im.state === "busy" ? IMG : "#00000000")
          .child(div().text_size(U.TYPE.small).font_bold().whitespace_nowrap().text_color(im.state === "busy" ? INK : imOn ? IMG : U.COLOR.textDim)
            .child(`${TX.card.imgState[im.state]}${im.pending > 0 ? ` ${TX.card.queued(im.pending)}` : ""}`)))
        .when(im.state !== "idle", (el) => el.child(small(`${gb(im.mem)} GB`, U.COLOR.textDim))));
    const nOn = onSet.size + (imOn ? 1 : 0);
    const modelsBox = !mo ? null : div().flex().flex_col().gap(4)
      .child(div().flex().items_center().justify_between()
        .child(head(TX.card.modelsHead))
        .child(small(!mo.known ? "?" : mo.installed ? `${TX.card.inMem(nOn)} · ${TX.card.installedN(mo.installed.length)}` : TX.card.inMem(nOn), nOn ? ACC : U.COLOR.stoneLight)))
      .when(Boolean(imageStrip), (el) => el.child(imageStrip))
      .child(chipNames.length ? div().flex().flex_wrap().gap(3).children(chipNames.map(chip))
        : small(mo.known ? (mo.installed ? TX.card.noneInstalled : TX.card.noModels) : "?", U.COLOR.textDim));
    // ── TAMGA: how fresh each node's last backup is (full bar: just taken; empty: 30 hours old) ──
    const bk = c.backups;
    const backupsBox = !bk ? null : div().flex().flex_col().gap(4).px(7).py(6).rounded(6).bg(TILE)
      .child(head(TX.card.backupsHead))
      .children(bk.map((b) => div().flex().flex_col().gap(2)
        .child(div().flex().items_center().justify_between()
          .child(div().text_size(U.TYPE.body).font_bold().text_color(U.COLOR.bone).child(b.name))
          .child(small(b.when, b.late || b.frac == null ? U.LEVEL.warning : U.COLOR.textDim)))
        .child(div().h(4).w_full().rounded(2).bg(INK)
          .when(b.frac != null, (el) => el.child(div().h_full().rounded(2).w(`${Math.round(Math.min(1, b.frac) * 100)}%`).bg(b.late ? U.LEVEL.warning : ACC))))));
    // plain rows: what the tiles and chips do not say (and whatever was added above: Herdr, the morning check)
    const rows = rich ? [...(c.rows ?? []), ...c.lines.slice(own)] : c.lines;
    const row = ([k, v]) => div().flex().gap(4)
      .child(div().w(66).flex_shrink_0().text_size(U.TYPE.small).text_color(U.COLOR.stoneLight).child(k))
      .child(div().flex_1().text_size(U.TYPE.body).text_color(U.COLOR.bone).child(v));
    // ── graphs: 60 bars of 30 s; the newest bar is lit; one time axis under the last graph ──
    const BAR = Math.floor((COLW - 6) / 60);
    const last = (gr) => { for (let k = gr.values.length - 1; k >= 0; k--) if (gr.values[k] != null) return gr.kind === "temp" ? `${gr.raw?.[k] ?? "?"}°` : gr.kind === "up" ? "" : `${Math.round(gr.values[k] * 100)} %`; return ""; };
    const peak = (gr) => { const v = gr.kind === "temp" ? (gr.raw ?? []).filter((q) => q != null) : gr.kind === "gpu" ? gr.values.filter((q) => q != null).map((q) => Math.round(q * 100)) : [];
      return v.length ? `▲ ${Math.max(...v)}${gr.kind === "temp" ? "°" : " %"}` : ""; };
    const graph = (gr) => div().flex().flex_col().gap(2)
      .child(div().flex().items_center().justify_between()
        .child(small(gr.label))
        .child(div().flex().items_center().gap(5).child(small(peak(gr), U.COLOR.textDim))
          .child(div().text_size(U.TYPE.small).font_bold().text_color(U.COLOR.bone).child(last(gr)))))
      .child(div().h(GH).flex().items_end().gap(0).bg(TILE).rounded(4).px(3).overflow_hidden().children(gr.values.map((v, k) =>
        div().w(BAR).h(v == null ? 0 : Math.max(2, Math.round((gr.kind === "up" ? 0.55 : v) * (GH - 4)))).rounded(1)
          .bg(v == null ? TILE : col(gr.kind, v, gr.raw?.[k])).opacity(v == null ? 0 : k === 59 ? 1 : 0.45 + 0.4 * (k / 59)))));
    const empty = c.graphs.every((gr) => gr.values.every((v) => v == null));
    const graphsBox = div().flex().flex_col().gap(5).children(c.graphs.map(graph))
      .when(rich, (el) => el.child(div().flex().justify_between().child(small(TX.card.axisPast, U.COLOR.stoneDark)).child(small(TX.card.axisNow, U.COLOR.stoneDark))));
    // The sections in reading order, each with its estimated height (gpui gives no measured size here). They fill
    // one column when the strip is tall enough; in a short strip they flow into two or three columns side by side,
    // so nothing is cut off. `rule`: a thin line above it when it is not the first in its column.
    const chipRows = chipNames.length ? Math.ceil(chipNames.reduce((a, n1) => a + n1.length * 4.7 + 20, 0) / (COLW - 10)) : mo ? 1 : 0;
    const secs = [
      bento && { el: bento, h: c.hero ? 74 : 32 },
      memBox && { el: memBox, h: 60 },
      backupsBox && { el: backupsBox, h: 28 + (bk?.length ?? 0) * 26 },
      modelsBox && { el: modelsBox, h: 14 + (im ? 40 : 0) + chipRows * 20 },
      rows.length > 0 && { el: div().flex().flex_col().gap(3).children(rows.map(row)), h: rows.length * 17, rule: rich },
      empty ? this.probeOn && { el: small(TX.card.collecting), h: 13 } : { el: graphsBox, h: c.graphs.length * 40 + (rich ? 14 : 0), rule: true },
    ].filter(Boolean);
    const HEAD = 48, avail = Math.max(120, (this.size?.height ?? 600) - 8 - HEAD - 2 * PAD);
    const cols = [[]], colH = [0];
    for (const q of secs) {
      const k = cols.length - 1, add = q.h + (cols[k].length ? 6 + (q.rule ? 7 : 0) : 0);
      if (cols[k].length && colH[k] + add > avail && cols.length < 3) { cols.push([q]); colH.push(q.h); } else { cols[k].push(q); colH[k] += add; }
    }
    const CW = cols.length * COLW + (cols.length - 1) * GAP + 2 * PAD;
    const body = div().flex().gap(GAP).p(PAD).children(cols.map((cl) => div().w(COLW).flex().flex_col().gap(6).children(cl.map((q, k) =>
      k > 0 && q.rule ? div().pt(6).border_t_1().border_color(RULE).child(q.el) : q.el))));
    const card = div().id(`mcard-${m}`).w(CW).rounded(9).bg(SLATE).border_1().border_color(`${ACC}99`).shadow_lg().overflow_hidden()
      .flex().flex_col().cursor_pointer().on_click((_e, cx) => { this.card = null; cx.notify(); })
      .child(div().h(3).w_full().bg(ACC))
      .child(div().flex().items_center().justify_between().gap(6).px(PAD).py(6).bg(INK).border_b_1().border_color(RULE)
        .child(div().flex().items_center().gap(6)
          .child(div().size(24).rounded(6).flex().items_center().justify_center().bg(`${ACC}26`).border_1().border_color(`${ACC}aa`)
            .child(div().text_size(13).font_bold().text_color(ACC).child(c.title.slice(0, 1))))
          .child(div().flex().flex_col()
            .child(div().text_size(U.TYPE.title + 1).font_bold().text_color(U.COLOR.textLight).child(c.title))
            .when(Boolean(c.role), (el) => el.child(small(c.role, U.COLOR.textDim)))))
        .child(div().flex().items_center().gap(6)
          .child(div().flex().items_center().gap(4).px(6).py(2).rounded(9).bg(`${lc}2b`).border_1().border_color(`${lc}88`)
            .child(pulse(div().size(6).rounded_full().bg(lc), live))
            .child(div().text_size(U.TYPE.small).font_bold().text_color(lc).whitespace_nowrap().child(stateText)))
          .child(div().text_size(U.TYPE.label).text_color(U.COLOR.stoneLight).child("✕"))))
      .child(body);
    // above the machine (back row: above its name tablet too); inside the strip left and right, not above its top
    const estH = HEAD + 2 * PAD + Math.max(...colH);
    const left = Math.max(4, Math.min(W - CW - 4, Math.round(x + mw / 2 - CW / 2)));
    const top = Math.max(4, Math.round(f - mh - (back ? 17 * S : 2 * S) - estH));
    return div().absolute().left(left).top(top).child(card);
  }

  // A machine's heat, drawn over its sprite (no new art, pixels on the sprite grid):
  //   hot     — heat waves rising off its top
  //   fever   — taller, redder waves, a red flush over the machine, sweat drops running down its sides
  //   cooling — cold blue puffs drifting off it and frost twinkles (after a hot spell, for 90 s)
  heatFx(heat, x, f, mw, mh, S) {
    if (!heat || heat === "normal") return [];
    const now = Date.now(), still = this.reducedMotion, T = still ? 0 : now;
    if (!still) this.wakeAt("heat", now + 200, this.cxNow);
    const snap = (v) => Math.round(v / S) * S;
    const px = (X, Y, w, h, color, a) => div().absolute().left(snap(X)).top(snap(Y)).w(Math.max(S, snap(w))).h(Math.max(S, snap(h))).bg(color).opacity(a);
    const top = f - mh, out = [];
    // drawn above the light layer (like the fireflies): heat and frost glow, the night veil must not swallow them
    const el = (e, dy = 0.004) => out.push({ ui: true, y: f + dy, el: e });
    if (heat === "hot" || heat === "fever") {
      const fever = heat === "fever", n = fever ? 4 : 3, rise = (fever ? 20 : 15) * S;
      for (let i = 0; i < n; i++) {
        const cx0 = x + mw * (0.22 + (0.56 * i) / Math.max(1, n - 1));
        for (let k = 0; k < 6; k++) {                     // one wave: 6 pixels going up, wiggling, fading out
          const ph = (T / 700 + i * 0.37 + k / 6) % 1, yy = top + mh * 0.45 - ph * rise; // from the upper body up to its top (the tablet sits above)
          const xx = cx0 + Math.sin(ph * Math.PI * 3 + i * 2) * 2 * S;
          el(px(xx, yy, S, 2 * S, fever ? (k % 2 ? "#ff7a3a" : "#ffc070") : "#ffd9a0", (1 - ph) * (fever ? 0.75 : 0.5)));
        }
      }
      if (fever) {
        el(div().absolute().left(snap(x + mw * 0.1)).top(snap(top + mh * 0.1)).w(snap(mw * 0.8)).h(snap(mh * 0.85)).rounded(6 * S).bg("#ff3010").opacity(still ? 0.16 : 0.12 + 0.06 * Math.sin(T / 400)));
        for (const [sx, d] of [[0.18, 0], [0.82, 0.5]]) {  // sweat drops down both sides
          const ph = (T / 1300 + d) % 1;
          el(px(x + mw * sx, top + mh * (0.2 + 0.55 * ph), 2 * S, 3 * S, "#cfeeff", 0.95 * (1 - ph * 0.7)));
        }
      }
    } else if (heat === "cooling") {
      for (let i = 0; i < 4; i++) {                       // cold puffs drifting out and up, left and right
        const ph = (T / 1600 + i / 4) % 1, side = i % 2 ? 1 : -1;
        const xx = x + mw / 2 + side * (mw * 0.35 + ph * 10 * S), yy = top + mh * 0.35 - ph * 8 * S;
        el(px(xx, yy, (2 + ph * 2) * S, (2 + ph * 2) * S, "#bfe6ff", 0.7 * (1 - ph)));
      }
      for (let i = 0; i < 3; i++) {                       // frost twinkles on the machine
        const on = still ? 1 : (Math.sin(T / 300 + i * 2.1) + 1) / 2;
        const xx = x + mw * (0.25 + 0.25 * i), yy = top + mh * (0.25 + 0.15 * (i % 2));
        el(px(xx, yy, S, S, "#ffffff", 0.9 * on)); el(px(xx - S, yy, S, S, "#d8f2ff", 0.5 * on)); el(px(xx + S, yy, S, S, "#d8f2ff", 0.5 * on));
        el(px(xx, yy - S, S, S, "#d8f2ff", 0.5 * on)); el(px(xx, yy + S, S, S, "#d8f2ff", 0.5 * on));
      }
    }
    return out;
  }

  // TULPAR's raptor: sprints flat out above 80 % GPU; when the work stops it first has a water break (one minute),
  // then curls up to sleep.
  tulparMood(st, name) {
    const now = Date.now();
    if (st.busy) { this.tulparBusyAt = now; }
    if (["high", "warning"].includes(st.level) && A.SIZE["m-tulpar-max"]) return "m-tulpar-max";
    if (st.level === "idle" && this.tulparBusyAt && now - this.tulparBusyAt < 60000 && A.SIZE["m-tulpar-drink"]) return "m-tulpar-drink";
    return name;
  }

  // TENGRI's kiln: two loaded models → a second chimney and two smoke plumes; high load (GPU >= 80 % or VRAM >= 90 %)
  // → overloaded, sparks burst from the mouth.
  tengriMood(st, name) {
    if (["high", "warning"].includes(st.level) && A.SIZE["m-tengri-overload"]) return "m-tengri-overload";
    if (st.level === "active" && (st.models ?? 0) >= 2 && A.SIZE["m-tengri-double"]) return "m-tengri-double";
    return name;
  }

  // TAMGA's keeper: holds up a "!" sign while backup-status reports WARN/UNREACHABLE; carves tablets during the
  // nightly backup; in the morning check window (08:00–08:15) a proud thumbs-up when all is well; else dozes.
  tamgaMood(st, name) {
    if (st.level === "failed" && A.SIZE["m-tamga-alarm"]) return "m-tamga-alarm";
    const d = new Date(), hm = d.getHours() * 60 + d.getMinutes();
    if (st.level === "ok" && hm >= 8 * 60 && hm < 8 * 60 + 15 && A.SIZE["m-tamga-ok"]) return "m-tamga-ok";
    return name;
  }

  // The kitchen and the couch corner, the plants, and whatever the season brought.
  // Wall torches between the desks (and one before the first / after the last), all at the same height, centred
  // in the gap between one desk and the next chair, each throwing a warm up-light onto the rock above its flame.
  // Fires that light the room: the grill's embers (a blaze when the meat burns) and TENGRI's kiln mouth (by load).
  fireLights(g) {
    const S = g.S, out = [];
    if (g.at.counter != null) {
      const w = A.w("counter"), h = A.h("counter"), stage = this.grill?.stage;
      out.push({ x: g.at.counter + w / 2, y: g.base.counter - h * 0.55, floor: g.base.counter + 2 * S, r: 24 * S, k: stage === "fire" ? 2 : 0.9 });
    }
    if (g.at.hearth != null) {
      const w = A.w("hearth"), h = A.h("hearth");
      out.push({ x: g.at.hearth + w * 0.45, y: g.base.hearth - h * 0.3, floor: g.base.hearth + 3 * S, r: 26 * S, k: 0.7 });
    }
    const kx = g.at["m-tengri"];
    if (kx != null) {
      const st = this.mstate?.["m-tengri"]?.level ?? "unknown";
      const k = { offline: 0, unknown: 0.5, idle: 0.7, active: 1.1, high: 1.6, warning: 1.8 }[st] ?? 0.7;
      const ks = g.mScale ?? 1, w = A.w("m-tengri-idle") * ks, h = A.h("m-tengri-idle") * ks;
      if (k > 0) out.push({ x: kx + w * 0.38, y: g.base["m-tengri"] - h * 0.2, floor: g.base["m-tengri"] + 3 * S, r: 18 * S, k });
    }
    return out;
  }

  // The cosy cave: a log beam along the ceiling with ivy hanging from it, and a plank shelf of books, scrolls and
  // potions on the wall above every desk column (between the torches, below the windows).
  furnishWall(g, W) {
    const S = g.S, els = [];
    if (A.SIZE["w-shelf-books"]) {
      for (const i of g.deskIdx) {
        const name = i % 2 ? "w-shelf-potions" : "w-shelf-books";
        const cx = g.deskCenter(i);
        els.push(A.still(name, cx - A.w(name) / 2, g.wallBottom - 3 * S));
      }
    }
    if (A.SIZE["w-beam"]) {
      const bw = A.w("w-beam"), bh = A.h("w-beam");
      for (let x = -bw / 3; x < W; x += bw - 2) els.push(A.still("w-beam", x, bh));
      // ivy only where it hides nothing: the two corners and the outer edges of the windows (never over a sign)
      const keepClear = [[g.zoneX - 40, g.zoneX + 200], ...(this.portraitAt != null ? [[this.portraitAt - 20, this.portraitAt + 160]] : [])];
      const spots = [8 * S, W - 8 * S, ...(this.windowRects ?? []).flatMap((r, j) => [j % 2 ? r.x + r.w - 4 : r.x + 4])]
        .filter((x) => !keepClear.some(([a, b]) => x > a && x < b));
      if (A.SIZE["w-vines1"]) spots.forEach((x, j) => {
        const name = j % 2 ? "w-vines2" : "w-vines1";
        els.push(A.still(name, Math.round(x - A.w(name) / 2), bh - 2 * S + A.h(name)));
      });
    }
    return els;
  }

  sconces(g) {
    const S = g.S;
    const th = A.h("w-torch");
    const base = g.wallBottom - 14 * S; // bottom of the bracket, same for every torch
    // between every second pair of the page's desk columns, plus one before the first and after the last
    const n = g.deskIdx.length, c0 = g.deskCenter(g.deskIdx[0]), col = g.slot || D2.unit * S * 0.7;
    this.flameEls = [];
    const xs = [];
    for (let k = 0; k <= n; k += 2) xs.push(Math.round(c0 - col / 2 + k * col));
    // (their light, and its flicker, is drawn by light.js over the room, from these flame points)
    this.torchPts = xs.map((cx) => ({ x: cx, y: base - th * 0.85 }));
    // FIRE_FX: a lit torch is the unlit torch with its flame animation on the wrap
    if (this.torchLit && FIRE_FX && A.SIZE["w-torch-fx"] && A.SIZE["w-torch-off"]) {
      const cup = base - A.h("w-torch-off") + 3 * S; // the wrap's top: the flame grows out of it
      // (light from the flame's middle; no bright core disc: the flame art is bright itself)
      this.torchPts = xs.map((cx) => ({ x: cx, y: cup - 10 * S, noCore: true }));
      // the flames are light themselves: drawn above the light layer (renderOffice), so neither the night veil nor the
      // moonlit window views redrawn there can cover them
      this.flameEls = xs.map((cx) => A.still("w-torch-fx", cx - A.w("w-torch-fx") / 2, cup));
      return xs.map((cx) => A.still("w-torch-off", cx - A.w("w-torch-off") / 2, base));
    }
    const name = this.torchLit || !A.SIZE["w-torch-off"] ? "w-torch" : "w-torch-off";
    return xs.map((cx) => A.still(name, cx - A.w(name) / 2, base));
  }


  // The daily tally stone: one notch per finished job, kept in localStorage; at local midnight today's count moves to
  // "dün" (yesterday) and the slab is wiped. `bump` adds a notch and remembers when, for the dust puff.
  tally(bumpAt) {
    const day = new Date().toDateString();
    let t;
    try { t = JSON.parse(localStorage.getItem("office.tally") ?? "null"); } catch { t = null; }
    if (!t || typeof t !== "object") t = { day, n: 0, y: null };
    if (t.day !== day) t = { day, n: 0, y: t.n };
    if (bumpAt) { t.n += 1; this.tallyAt = bumpAt; }
    try { localStorage.setItem("office.tally", JSON.stringify(t)); } catch {}
    return t;
  }

  tallyStone(x, y) {
    const S = A.S;
    const t = this.tally(null);
    const w = A.w("w-tally"), h = A.h("w-tally");
    const face = { x: w * 0.14, y: h * 0.46, w: w * 0.72, h: h * 0.36 };
    const marks = [];
    const n = Math.min(t.n, 40); // room for eight groups
    const groupW = 7 * S, rowH = face.h / 2;
    for (let i = 0; i < n; i++) {
      const g = Math.floor(i / 5), k = i % 5;
      const gx = face.x + (g % 4) * (groupW + 2 * S), gy = face.y + Math.floor(g / 4) * rowH;
      if (k < 4) marks.push(div().absolute().left(gx + k * 1.6 * S).top(gy + S).w(Math.max(1, S * 0.6)).h(rowH - 2 * S).bg("#3b3833"));
      else marks.push(div().absolute().left(gx - S * 0.5).top(gy + rowH / 2 - S * 0.4).w(groupW).h(Math.max(1, S * 0.6)).bg("#3b3833"));
    }
    const fresh = this.tallyAt && Date.now() - this.tallyAt < 2500;
    this.tallyPos = { x, y: y + h };
    return div().id("tally-stone").absolute().left(x).top(y).w(w).h(h)
      .cursor_pointer().on_click((_e, cx) => { this.scoreOpen = !this.scoreOpen; this.scoreOpenAt = Date.now(); cx.notify(); })
      .child(A.still("w-tally", 0, h))
      .children(marks)
      .when(fresh, (el) => el.children([0, 1, 2].map((k) => div().absolute().left(face.x + face.w / 2 + (k - 1) * 3 * S)
        .size(2 * S).rounded_full().bg("#d8d2c6").top(face.y + face.h / 2 + k * 2 * S).map((e) => M.loop(e, "opacity", { from: 0, to: 0.9, period: 700 + k * 120 })))))
      .when(t.y != null, (el) => el.child(div().absolute().left(0).top(h - 1).w(w).flex().justify_center().text_size(9).font_bold()
        .text_color("#e8dfcf").child(`dün: ${t.y}`)));
  }

  // The grill's state now (raw → cooked → eaten down to bones, or left alone → charred → fire → put out),
  // kept in localStorage so a reload doesn't reset it. Schedules a redraw at the next change.
  grillNow(now, cx) {
    let gr = this.grill;
    if (!gr) {
      try { gr = JSON.parse(localStorage.getItem("office.grill") ?? "null"); } catch { gr = null; }
      if (!gr || typeof gr !== "object" || !gr.stage) gr = { stage: "cooked", since: now, bites: 0, lastBite: now };
    }
    const was = gr.stage;
    for (;;) {
      if (gr.stage === "raw" && now - gr.since >= COOK_TIME) { const t = gr.since + COOK_TIME; gr = { stage: "cooked", since: t, bites: 0, lastBite: t }; continue; }
      if (gr.stage === "cooked" && gr.bites >= 3) { gr = { ...gr, stage: "bones" }; continue; }
      if (gr.stage === "cooked" && !this.party && now - gr.lastBite >= STALE_TIME) { gr = { stage: "charred", since: gr.lastBite + STALE_TIME }; continue; }
      if (gr.stage === "charred" && now - gr.since >= CHAR_TIME) { gr = { stage: "fire", since: gr.since + CHAR_TIME, hp: FIRE_HP }; continue; }
      break;
    }
    const next = gr.stage === "raw" ? gr.since + COOK_TIME : gr.stage === "cooked" ? gr.lastBite + STALE_TIME
      : gr.stage === "charred" ? gr.since + CHAR_TIME : null;
    if (next && this.grillArmed !== next) { this.grillArmed = next; cx.timer.after(Math.max(50, next - now + 30), (cx) => cx.notify()); }
    this.setGrill(gr);
    if (was !== gr.stage && this.started) {
      if (gr.stage === "fire") this.say([{ who: this.present?.[0] ?? "kaya", text: "YANGIN!! mangal yanıyor 🔥🔥", delay: 0 },
        { who: "mammoth", text: "/me hortumunu kaldırıp su testisine koşuyor 💦", delay: 1500 }], cx);
      if (gr.stage === "cooked") this.say([{ who: this.present?.includes("kaya") ? "kaya" : (this.present?.[0] ?? "kaya"), text: "et pişti! 🍖", delay: 0 }], cx);
      if (gr.stage === "charred") this.say([{ who: this.present?.includes("cakil") ? "cakil" : (this.present?.[0] ?? "cakil"), text: "bir yanık kokusu mu var...?", delay: 0 }], cx);
    }
    return gr;
  }

  setGrill(gr) {
    this.grill = gr;
    try { localStorage.setItem("office.grill", JSON.stringify(gr)); } catch {}
  }

  // A bite off the roast (only once it is cooked).
  bite(now) {
    const gr = this.grill;
    if (gr?.stage !== "cooked") return;
    this.setGrill({ ...gr, bites: gr.bites + 1, lastBite: now });
    // Eating is messy: crumbs and a bone or two land in front of the grill.
    const g = this.g;
    if (g) {
      const S = g.S, n = 1 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++)
        this.spill(Math.random() < 0.35 ? "bone" : "crumbs",
          g.zoneX - 14 * S + Math.random() * (A.w("counter") + 28 * S), Math.min(g.floorY + 6 * S, g.base.counter + (3 + Math.random() * 6) * S));
    }
  }

  // Something on the floor for the tortoise to sweep up: crumbs, a bone, a puddle.
  spill(kind, x, y) {
    this.mess = [...(this.mess ?? []), { id: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`, kind, x, y, seed: Math.random() }].slice(-24);
  }

  // The mess, drawn flat on the floor (under everyone): pixel-art decals (crumbs, scraps, a gnawed bone, a puddle),
  // a variant picked per spill; simple shapes only if a sprite is missing.
  messEls() {
    const S = A.S;
    return (this.mess ?? []).map((m) => {
      const pool = m.kind === "puddle" ? ["m-puddle"] : m.kind === "bone" ? ["m-bone"] : ["m-crumbs-a", "m-crumbs-b", "m-scraps"];
      const name = pool[Math.floor(m.seed * pool.length) % pool.length];
      if (A.SIZE[name]) {
        const flip = m.seed > 0.5 && A.SIZE[`${name}-l`] ? `${name}-l` : name;
        return A.still(flip, m.x - A.w(name) / 2, m.y + A.h(name) / 2);
      }
      if (m.kind === "puddle")
        return div().absolute().left(m.x - 12 * S).top(m.y - 3 * S).w(24 * S).h(6 * S).rounded_full().bg("#7cc8ff").opacity(0.55);
      return div().absolute().left(m.x - 5 * S).top(m.y - 1.5 * S).w(10 * S).h(3 * S).rounded(S).bg("#c9934e");
    });
  }

  // The open-floor point the tortoise sweeps a mess from: the mess itself, unless it lies inside a piece of furniture's
  // footprint (then the nearest open floor beside it, in front first).
  cleanSpot(m) {
    const F = this.floor;
    if (!F) return m;
    const p = { x: Math.max(2, Math.min(F.W - 2, m.x)), y: F.clampY(m.y) };
    // (the floor's own test: its grid cells, not just the furniture rectangles — a cell can be closed by a piece
    // whose rectangle only touches it, and the walker would then be sent to some spot beside it)
    if (F.freeAt(p.x, p.y, [])) return p;
    return F.openSpotNear(p, []) ?? p;
  }

  // The cleaning tortoise: waits in the bottom-left corner; when anything is spilled it walks over
  // (shortest free path, like everyone), sweeps it up, takes the next nearest mess, then goes home.
  tortoise(g, now, cx) {
    const S = g.S;
    if (!A.ANIM["tortoise-walk"]) return null;
    // Its spot: the free bottom-left corner of the floor (front edge, far left), out of everyone's way.
    const dock = g.at.tortoisehome != null
      ? { x: g.at.tortoisehome + A.w("t-tortoisehome") * 0.5, y: g.base.tortoisehome + 4 * S } // right in front of its hut's door
      : { x: 18 * S, y: (this.floor?.bottom ?? this.size.height - 2 * S) - 3 * S };
    const c = (this.cleaner ??= { target: null, sweepUntil: 0 });
    const mess = this.mess ?? [];
    if (c.target && !mess.some((m) => m.id === c.target)) { c.target = null; c.sweepUntil = 0; }
    const pos = this.at.tortoise ? this.posOf(this.at.tortoise, now) : dock;
    const ready = mess.filter((x) => !(c.skip?.[x.id] > now));
    if (!c.target && mess.length && !ready.length) this.wakeAt("tortoise-skip", Math.min(...mess.map((x) => c.skip[x.id])), cx);
    if (!c.target && ready.length)
      c.target = [...ready].sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y))[0].id;
    const m = mess.find((x) => x.id === c.target);
    // Where it sweeps from: the mess itself on open floor, else the nearest open floor beside it (a puddle under the
    // grill, crumbs under a desk: furniture it cannot walk into). Reached when it stands within a few px of that.
    const reach = m ? this.cleanSpot(m) : null;
    const at = m ? this.walk("tortoise", `mess-${m.id}`, reach.x, reach.y, pace(TORTOISE_WALK), cx) : this.walk("tortoise", "dock", dock.x, dock.y, pace(TORTOISE_WALK), cx);
    const here = this.posOf(at, now);
    const arrived = m && now >= at.until && (Math.hypot(here.x - reach.x, here.y - reach.y) < 6 * S || this.beside(at, now, 30 * S));
    const walking = m ? !arrived : now < at.until || at.waitUntil;
    if (m && !arrived && now >= at.until) {
      // never stuck on one mess: its walk is over but it is not there (the way stays blocked) — after 12 s of that,
      // this mess waits 30 s and the next one is taken (a slow walk across the room never counts as stuck)
      c.since ??= now;
      if (!c.sweepUntil && now - c.since > 12000) {
        c.skip = { ...(c.skip ?? {}), [m.id]: now + 30000 }; c.target = null; c.since = null;
        cx.timer.after(30, (cx) => cx.notify());
      } else this.wakeAt("tortoise-stuck", c.since + 12050, cx);
    } else c.since = null;
    let doing = walking ? "walk" : "idle";
    if (m && !walking) {
      if (!c.sweepUntil) { c.sweepUntil = now + 2600; cx.timer.after(2630, (cx) => cx.notify()); }
      if (now >= c.sweepUntil) {
        this.mess = mess.filter((x) => x.id !== m.id);
        c.target = null; c.sweepUntil = 0; c.since = null;
        cx.timer.after(30, (cx) => cx.notify());
      }
      doing = "sweep";
    }
    const side = (at.face ?? 1) < 0 ? "-l" : "";
    if (!walking && now < (this.tortoiseShow ?? 0)) { doing = "sweep"; this.wakeAt("tortoise-show", this.tortoiseShow, cx); }
    const tv = doing === "walk" ? this.walkAnim("tortoise-", at, side) : null;
    const name = doing === "idle" ? `tortoise-walk${side}` : tv && !tv.startsWith("walk-") && tv !== "walk" ? `tortoise-${tv}` : `tortoise-${doing}${side}`;
    const box = 30;
    const el = div().id("tortoise").absolute().left(at.x - (box / 2) * S).top(at.y - box * S).w(box * S).h(box * S)
      .transition("left", { duration: at.dur, easing: "linear" }).transition("top", { duration: at.dur, easing: "linear" })
      .child(div().absolute().left((box / 2 - 9) * S).top((box - 2.5) * S).w(18 * S).h(4 * S).rounded_full().bg("#1a1008").opacity(0.28))
      .child(this.moveWrap(doing === "idle" && A.SIZE["t-tortoise"] ? A.still("t-tortoise", (box / 2) * S - A.w("t-tortoise") / 2, box * S)
        : A.clip(A.ANIM[name] ? name : "tortoise-walk", (box / 2) * S, box * S), this.fxFor("tortoise"), S))
      .children([...this.fxEls(this.fxFor("tortoise"), box * S, box * S, S), this.talkBubble("tortoise", 2 * S, box)].filter(Boolean))
      .cursor_pointer().on_click((_e, cx) => this.poke("tortoise", "tortoise", cx))
      .when(doing === "idle", (el) => el.child(div().absolute().left((box / 2 + 6) * S).top(4 * S).text_size(9).font_bold()
        .text_color("#8b78d6").map((e) => M.frames(e, ["z", "zz", "zzz", ""], 1100))));
    return { y: at.cy + 0.05, el };
  }

  grillSprite(gr) {
    const name = gr.stage === "raw" ? "counter-raw" : gr.stage === "cooked" ? ROAST[Math.min(3, gr.bites)]
      : gr.stage === "bones" ? "counter-bones" : gr.stage === "fire" ? (FIRE_FX && A.SIZE["counter-fx"] ? "counter-charred" : "counter-fire") : "counter-charred";
    return A.SIZE[name] ? name : "counter";
  }

  lounge(g, pizzaHere, when, roast = "counter") {
    const { S, at, base } = g;
    const gy = base.counter;
    // FIRE_FX: a grill on fire is the charred grill with the blaze animation on it
    const blaze = this.grill?.stage === "fire" && FIRE_FX && A.SIZE["counter-fx"];
    const items = [
      { y: gy, el: A.still(roast, at.counter, gy) },
      ...(blaze ? [{ y: gy + 0.005, el: A.still("counter-fx", at.counter + A.w(roast) / 2 - A.w("counter-fx") / 2, gy - A.h(roast) * 0.44) }] : []), // the flames' foot fades out (art), no hard edge on the rim
      { y: gy + 0.01, el: div().id("grill-hit").absolute().left(at.counter).top(gy - A.h(roast)).w(A.w(roast)).h(A.h(roast))
        .children([...this.fxEls(this.fxFor("grill"), A.w(roast), A.h(roast), S), this.talkBubble("grill", -14, A.w(roast) / S)].filter(Boolean))
        .cursor_pointer().on_click((_e, cx) => this.poke("grill", "grill", cx)) },
      // Smoke signal: while an agent waits for the owner, red-orange puffs rise from the grill in threes
      // (slow for one or two waiting agents, fast for three or more).
      ...(this.blockedCount > 0 ? [{ y: gy + 0.02, el: A.still(this.blockedCount >= 3 ? "smoke-signal-fast" : "smoke-signal-slow",
        at.counter + A.w(roast) / 2 - A.w("smoke-signal-slow") / 2, gy - A.h(roast) + 8 * S) }] : []),
      { y: base.cooler, el: A.still("cooler", at.cooler, base.cooler) },
      { y: base.couch, el: A.still("couch-lavender", at.couch, base.couch) },
      ...(at.dinonest == null || !A.SIZE["t-dinonest"] ? [] : [{ y: base.dinonest - 3 * S, el: A.still("t-dinonest", at.dinonest, base.dinonest) }]),
      ...(at.tree == null ? [] : [{ y: base.tree, el: A.still("cattree", at.tree, base.tree) },
        { y: base.tree + 5 * S, el: A.still("t-catbowl", at.tree - 6 * S, base.tree + 5 * S) }]),
      // the tall potted trees: drawn centred on their pot (footprint), fronds spreading above
      ...(at.hearth == null ? [] : [{ y: base.hearth, el: A.still("hearth", at.hearth, base.hearth) }]),
      ...(at.plantL == null ? [] : [{ y: base.plantL, el: A.still("fig", at.plantL + A.w("fig") * 0.225 - A.w("fig") / 2, base.plantL) }]),
      ...(at.plantS == null || !A.SIZE["palm"] ? [] : [{ y: base.plantS, el: A.still("palm", at.plantS + A.w("palm") * 0.2 - A.w("palm") / 2, base.plantS) }]),
      ...(at.tortoisehome == null ? [] : [{ y: base.tortoisehome - 4 * S, el: A.still("t-tortoisehome", at.tortoisehome, base.tortoisehome) }]),
      ...this.shroomSpots(g).map((m) => ({ y: m.base - 0.2, el: A.still("t-glowshrooms", m.x, m.base) })),
      ...this.machines(g),
    ];
    if (when === "halloween") items.push(...[[at.counter - 14 * S, gy + 4 * S], [at.couch - 16 * S, base.couch + 4 * S]]
      .map(([x, y]) => ({ y, el: A.still("pumpkin", x, y) })));
    return items;
  }


  // Flat on the floor, under everything that stands: the rug and a soft contact shadow under every footprint.
  groundShadows(g) {
    const S = g.S;
    const els = [A.still("rug", g.coolerX + A.w("cooler") / 2 - A.w("rug") / 2, g.base.cooler + 8 * S), ...this.messEls()];
    // a woven rug under every desk, the two patterns taking turns
    if (A.SIZE["rug-red"]) for (const i of g.deskIdx) {
      // the desk's projection: front edge along the wall, the sides running back up-right; under the desk and its stool
      const d = g.deskPos(i), name = i % 2 ? "rug-rust" : "rug-red";
      const cx = d.x + (D2.deskX + D2.span / 2) * S;
      els.push(A.still(name, cx - A.w(name) / 2, d.y + 5 * S));
    }
    for (const p of this.floor?.props ?? [])
      els.push(...U.contactShadow(p.x - 2 * S, p.base, p.w + 4 * S, S));
    return els;
  }

  sign(W, g) {
    return U.parchment().absolute().left(W / 2 - 150).top(g.wallBottom - 34).w(300).h(22).justify_center()
      .text_color(U.COLOR.ink).child(TX.nobodyIn);
  }

  // The chair at a desk.
  // Stone-age people bring their own stool when they sit down to type, so the chair steps aside.
  chair(i, pos, sitting) {
    const seat = A.SIZE["t-seat"] ? "t-seat" : "t-stool";
    if (sitting || !A.SIZE[seat]) return div();
    // where the stool is in the seated sprites, its back rest away from the desk
    return A.still(seat === "t-seat" ? "t-seat-l" : seat, pos.x + D2.stool * A.S - A.w(seat) / 2, pos.y - D2.lift * A.S);
  }


  // A desk with its monitor, the bell and a toy on top of it, a keyboard and a mug, the
  // branch on a sticky note, and the nameplate of whoever sits there. When they're sitting,
  // the chair's armrest is drawn again here, over them.
  // A side-profile desk: the slab with its keyboard and monitor (screen facing the stool), the status on the screen,
  // the bot tablets, confetti when done and the nameplate in front. Clicking the desk focuses that agent's pane.
  deskAt(i, pos, g, a, tab, branch, sitting) {
    const S = g.S;
    const st = a?.status;
    const away = Boolean(a) && this.at[a.address]?.spot !== "desk";
    const done = st === "done" && !away;
    const name = deskName(i);
    const dh = (A.SIZE[name]?.[1] ?? D2.h);
    const dx = D2.deskX * S, boxH = D2.h * S + 30 * S;
    const floor = boxH - 6 * S; // the desk's feet inside this box
    const tablets = i === this.tabletDesk() && A.SIZE["t-tablet"]
      ? Math.min(4, (readPulse(this.pulse).botPRs ?? 0) + (this.orcaTablets ?? []).filter((t) => t > Date.now()).length) : 0;
    return div().id(`desk-${i}`).absolute().left(pos.x).top(pos.y - floor).w(D2.unit * S).h(boxH + 18)
      .when(Boolean(a?.pane), (el) => el.cursor_pointer().on_click(() => run("pane.focus", { pane: a.pane })))
      .children([
        A.still(A.SIZE[name] ? name : A.deskOf(i), dx, floor),
        ...this.deskScreen(name, away ? "idle" : st, away, dx, floor),
        ...Array.from({ length: tablets }, (_, k) => A.still("t-tablet", dx + 4 * S, floor + 2 * S - k * 2.5 * S)),
        ...(done ? [this.ding(dx + 20 * S, floor - dh * S - 10 * S), ...this.confetti(a.address, floor)] : []),
      ]);
  }

  // The status on the desk's monitor: an overlay as big as the desk, painted on its slanted glass (art-src/deskscreen.py).
  deskScreen(name, st, screensaver, dx, floor) {
    const show = { working: "code", blocked: "alert", done: "done" }[st] ?? (screensaver ? "rest" : null);
    return show ? [A.still(`${name}-${show}`, dx, floor)] : [];
  }

  // What's on the monitor at (mx, surf): its foot's left edge and the desk surface.
  screen(st, screensaver, mx, surf) {
    const S = A.S;
    const [sx, sy, sw, sh] = A.DESK.screen;
    const el = div().absolute().left(mx + sx * S).top(surf - sy * S).w(sw * S).h(sh * S).overflow_hidden();
    if (st === "working") return el.children(CODE.map((c, k) =>
      div().absolute().left(S * (k % 2 === 0 ? 2 : 4)).top(S * (1.5 + 3 * k)).h(S * 1.5).rounded(S).bg(c)
        .map((e) => M.loop(e, "width", { from: 2 * S, to: S * (17 - (k % 2) * 4), period: 700 + k * 260, easing: "linear" }))));
    if (st === "blocked") return el.bg("#5a2233").flex().items_center().justify_center().text_size(7 * S).font_bold().text_color("#ff8a8a")
      .child("!").map((e) => M.loop(e, "opacity", { from: 0.4, to: 1, period: 700 }));
    if (st === "done") return el.bg("#1f4a36").flex().items_center().justify_center().text_size(6.5 * S).font_bold().text_color("#8af0a8").child("✓");
    return el.when(screensaver, (e) => e.child(div().absolute().top(S * 6).size(S * 2).rounded_full().bg("#7fb8f0")
      .map((e) => M.loop(e, "left", { from: S * 2, to: S * 19, period: 5000 }))));
  }

  sticky(branch, left, top) {
    const S = A.S;
    return div().absolute().left(left).top(top).w(24 * S).h(8 * S).px(2).bg("#fff3a8").rounded(2)
      .border_1().border_color("#ecd36a").flex().items_center().overflow_hidden()
      .text_size(7).text_color("#6b5a1e").child(div().truncate().child(branch));
  }

  ding(left, top) {
    return div().absolute().left(left).top(top).text_size(10).font_bold().text_color("#d99a1e")
      .child("ding!").map((e) => M.loop(e, "opacity", { from: 0, to: 1, period: 640 }));
  }

  // Paper falling over the desk, for as long as the news is unread.
  confetti(seed, floor) {
    const S = A.S;
    let h = 0;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return Array.from({ length: 16 }, (_, k) => {
      const r = ((h >>> (k % 24)) ^ Math.imul(k + 1, 2654435761)) >>> 0;
      const x = (10 + (r % 70)) * S;
      // Fluttering in place at scattered heights (a vertical loop would make the paper fly back up).
      const y = floor - (8 + ((r >>> 7) % 66)) * S;
      return div().absolute().left(x).top(y).w(2 * S).h(k % 3 === 0 ? 4 * S : 2 * S).rounded(S / 2).bg(CONFETTI[k % CONFETTI.length])
        .map((e) => M.loop(e, "left", { from: x - 4, to: x + 4, period: 500 + ((r >>> 5) % 400) }))
        .map((e) => M.loop(e, "top", { from: y - 2 * S, to: y + 2 * S, period: 900 + ((r >>> 3) % 600) }))
        .map((e) => M.loop(e, "opacity", { from: 0.5, to: 1, period: 700 + ((r >>> 9) % 500) }));
    });
  }

  spaceTile(id) {
    const icon = (shared("space.icons") ?? {})[id];
    const c = (shared("space.colors") ?? {})[id] ?? "ansi6";
    const fill = c.startsWith("#") ? c : MARK[c] ?? "#22a99a";
    return div().size(12).flex_none().rounded(3).bg(fill).flex().items_center().justify_center().text_size(8).text_color("#ffffff")
      .when(Boolean(icon?.svg), (el) => el.child(svg(icon.svg).size(8)))
      .when(Boolean(icon?.text), (el) => el.child(icon.text));
  }

  plate(a) {
    const focused = a.focused;
    return U.plank(focused).max_w(this.g?.plateMax ?? (A.SLOT - 8) * A.P)
      .child(div().size(6).flex_none().rounded_full().bg(U.STATUS[a.status] ?? U.STATUS.idle))
      .child(this.spaceTile(a.space))
      .when(remote(a.address), (el) => el.child(div().flex_none().text_size(9).opacity(0.8).child(`🖧 ${a.address.split("/")[0]}`)))
      .child(div().truncate().child(a.space_name + (a.tab_name ? ` · ${a.tab_name}` : "")));
  }

  // One intern in its box: an animal in a necktie, with whatever it's wearing or holding.
  intern(name, face, extra = []) {
    const S = A.S;
    const key = face < 0 ? `${name}-l` : name;
    return [A.still(key, (INTERN_W * S - A.w(name)) / 2, INTERN_H * S), ...extra];
  }

  // Sub-agents: small animals on stools in front of their parent's desk, laptops out.
  interns(a, kids, g) {
    if (!kids.length) return [];
    const S = g.S;
    const pos = g.deskPos(this.desk[a.address]);
    const x0 = g.deskRect(this.desk[a.address]).left;
    const seat = (INTERN_H - 9) * S; // sitting on the stool
    const shown = kids.slice(0, 3);
    const els = shown.map((k, i) => {
      const name = A.internOf(k.address);
      const x = x0 + i * 13 * S;
      this.kids[k.address] = { x, y: pos.y, name };
      const busy = k.status === "working";
      const stuck = k.status === "blocked" || k.status === "error";
      const top = seat - A.h(name);
      return div().id(`intern-${k.address}`).absolute().left(x).top(pos.y + 3 * S - INTERN_H * S).w(INTERN_W * S).h(INTERN_H * S)
        .cursor_pointer().on_click(() => run("terminal.peek", { terminal: k.address }))
        .children([
          A.still("t-stool", (INTERN_W * S - A.w("t-stool")) / 2, INTERN_H * S),
          A.still(`${name}-l`, (INTERN_W * S - A.w(name)) / 2, seat)
            .when(busy, (el) => el.map((e) => M.loop(e, "top", { from: top, to: top - 1.5, period: 260 + i * 40 }))),
          ...(busy ? [A.still("t-laptop", -2 * S, seat + S)] : []),
          ...(stuck ? [this.bubble(top - 18, "#e05252", INTERN_W).child("!").map((e) => M.loop(e, "opacity", { from: 0.5, to: 1, period: 700 }))] : []),
        ]);
    });
    if (kids.length > shown.length)
      els.push(div().absolute().left(x0 + 3 * 13 * S + 6 * S).top(pos.y - 14 * g.P).px(4).rounded(6).bg("#5b4a5e99")
        .text_size(10).text_color("#fffaf0").child(`+${kids.length - shown.length}`));
    return els;
  }

  // Interns that finished: a bow in a graduation cap where they sat, then a hop out the door.
  graduates(g, now, cx) {
    const S = g.S;
    const live = new Set(terminals().filter((t) => t.state === "live").map((t) => t.address));
    for (const [k, info] of Object.entries(this.kids)) {
      if (live.has(k)) continue;
      delete this.kids[k];
      if (!this.started) continue;
      this.grads[k] = { ...info, start: now };
      cx.timer.after(GRAD_BOW + 20, (cx) => cx.notify());
    }
    return Object.entries(this.grads).flatMap(([k, gr]) => {
      const box = (x, y) => div().id(`grad-${k}`).absolute().left(x).top(y - INTERN_H * S).w(INTERN_W * S).h(INTERN_H * S);
      const cap = A.still("t-gradcap", (INTERN_W * S - A.w("t-gradcap")) / 2, INTERN_H * S - A.h(gr.name) + 5 * S);
      if (now < gr.start + GRAD_BOW) {
        return [{ y: gr.y + 3 * S, el: box(gr.x, gr.y + 3 * S)
          .child(div().absolute().size_full().children(this.intern(gr.name, -1, [cap])).map((e) => M.loop(e, "top", { from: 0, to: 2 * S, period: 900 })))
          .child(this.bubble(INTERN_H * S - A.h(gr.name) - 26, "#5b4a5e", INTERN_W).child("🎓 thx!")) }];
      }
      const at = this.walk(`grad:${k}`, "door", g.door.x - (INTERN_W / 2) * S, g.door.y, pace(WALK), cx, { x: gr.x, y: gr.y });
      if (now >= at.until && at.until > 0 && !at.waitUntil) { delete this.grads[k]; delete this.at[`grad:${k}`]; return []; }
      return [{ y: at.cy + 0.1, el: box(at.x, at.y)
        .transition("left", { duration: at.dur, easing: "linear" }).transition("top", { duration: at.dur, easing: "linear" })
        .child(div().absolute().size_full().children(this.intern(gr.name, at.face ?? -1, [cap]))
          .map((e) => M.loop(e, "top", { from: 0, to: -3 * S, period: 240 }))) }];
    });
  }

  // Which walk to show on the current leg: sideways (left/right), or away from us / toward us when the leg runs
  // mostly in depth and the character has those views. `prefix` is the animation name prefix ("p-kaya-", "cat-").
  walkAnim(prefix, at, side) {
    const dx = (at.x ?? 0) - (at.fromX ?? at.x ?? 0), dy = (at.y ?? 0) - (at.fromY ?? at.y ?? 0);
    if (Math.abs(dy) > Math.abs(dx) * 0.6 && Math.abs(dy) > 2) {
      const v = dy < 0 ? "walkup" : "walkdown";
      if (A.ANIM[`${prefix}${v}`]) return v;
    }
    return `walk${side}`;
  }

  // A person-sized box with its feet at (x, y), for anyone who walks.
  // Legs of a path are walked at an even pace; a soft shadow under the feet keeps them on the floor.
  walkerBox(id, at, shadow = true) {
    const S = A.S;
    if (at.hiddenUntil && Date.now() < at.hiddenUntil) this.wakeAt(`show-${id}`, at.hiddenUntil, this.cxNow);
    return div().id(id).absolute().opacity(at.hiddenUntil && Date.now() < at.hiddenUntil ? 0 : 1).left(at.x - (A.BOX_W / 2) * S).top(at.y - A.BOX_H * S).w(A.BOX_W * S).h(A.BOX_H * S)
      .transition("left", { duration: at.dur, easing: "linear" })
      .transition("top", { duration: at.dur, easing: "linear" })
      .when(shadow, (el) => el.children(U.contactShadow((A.BOX_W / 2 - 10) * S, A.BOX_H * S, 20 * S, S)));
  }

  // Something carried in front of the chest, on the side they're facing.
  carried(name, face) {
    const S = A.S;
    const mid = (A.BOX_W / 2) * S;
    return A.still(name, face > 0 ? mid + 3 * S : mid - 3 * S - A.w(name), (A.BOX_H - 10) * S);
  }

  // The classroom: one person per plain shell open on a Herdr machine (lowest free school desk, never swapped). They
  // come in through the door, sit down and type before the mirror; when the shell closes they walk out again. A click on
  // one peeks at that terminal. Empty desks keep their seat; more shells than desks: "+n" over the last one.
  classroom(g, now, cx) {
    const S = g.S, slots = g.classroom ?? [];
    this.classSeat ??= {};
    const shells = (this.hosts ?? []).filter((h) => h.state === "ready").flatMap((h) => h.shells)
      .sort((a, b) => (a.address < b.address ? -1 : 1));
    const live = new Set(shells.map((t) => t.address));
    for (const k of Object.keys(this.classSeat)) {
      if (live.has(k) && this.classSeat[k] < slots.length) continue;
      const key = `shell:${k}`, at = this.at[key];
      if (this.started && at && !live.has(k)) {
        this.leaving[key] = this.classWho(k);
        this.walk(`leave:${key}`, "door", g.door.x, g.door.y, pace(WALK), cx, this.posOf(at, now));
      }
      delete this.classSeat[k]; delete this.at[key]; this.seats?.release(key); delete this.classCast?.[k];
    }
    this.mirrorsOn = [];
    if (!slots.length) return [];
    const taken = new Set(Object.values(this.classSeat));
    for (const t of shells) {
      if (this.classSeat[t.address] != null) continue;
      // under its own machine when a desk is free there, else the lowest free one
      const mine = slots.findIndex((c, j) => !taken.has(j) && c.host && t.address.startsWith(`${c.host}/`));
      const i = mine >= 0 ? mine : slots.findIndex((_, j) => !taken.has(j));
      if (i < 0) break;
      this.classSeat[t.address] = i; taken.add(i);
    }
    const sitting = new Set(), out = [];
    for (const t of shells) {
      const i = this.classSeat[t.address];
      if (i == null) continue;
      const c = slots[i], who = this.classWho(t.address), key = `shell:${t.address}`;
      const at = this.walk(key, `class-${i}`, c.x + CLASS_SEAT * S, c.y, pace(WALK), cx, this.started ? g.door : null);
      const seated = at.spot === `class-${i}` && reached(at, now);
      if (seated) sitting.add(i);
      const anim = seated ? (A.ANIM[`p-${who}-typeside`] ? "typeside-l" : "type") : this.walkAnim(`p-${who}-`, at, (at.face ?? 1) < 0 ? "-l" : "");
      out.push({ y: seated ? c.y + 0.1 : at.cy + 0.1, el: this.walkerBox(`class-${t.address.replace(/[^\w-]/g, "_")}`, at)
        .child(div().absolute().left(0).top(anim === "typeside-l" ? -D2.lift * S : 0).size_full().child(A.actor(who, anim))).cursor_pointer().on_click(() => run("terminal.peek", { terminal: t.address })) });
    }
    this.mirrorsOn = slots.filter((_, i) => sitting.has(i));
    slots.forEach((c, i) => {
      // in the materials of the machine above (art-src/classdesks.py); the seeing mirror on it wakes while somebody
      // works there (runes running down the glass) and sleeps, black, while the desk is empty
      const dx = c.x + CLASS_X * S, desk = `t-class-${c.look}`, seat = `t-classstool-${c.look}`;
      out.push({ y: c.y, el: A.still(desk, dx, c.y) });
      if (sitting.has(i)) out.push({ y: c.y + 0.01, el: A.still(`${desk}-on`, dx, c.y) });
      else out.push({ y: c.y - 0.05, el: A.still(seat, c.x + (CLASS_SEAT + 5) * S - A.w(seat) / 2, c.y - D2.lift * S) });
    });
    const extra = shells.length - Object.keys(this.classSeat).length;
    if (extra > 0) {
      const c = slots[slots.length - 1];
      out.push({ ui: true, y: 1e5, el: div().absolute().left(c.x + 30 * S).top(c.y - 40 * S).px(4).rounded(6).bg("#5b4a5e99")
        .text_size(10).text_color("#fffaf0").child(`+${extra}`) });
    }
    return out;
  }

  // Who sits at a shell's school desk: one of the cast, kept for that terminal; a newcomer gets someone not yet in
  // the classroom when there is one (starting from its address's hash), so neighbours rarely look alike.
  classWho(address) {
    this.classCast ??= {};
    if (this.classCast[address]) return this.classCast[address];
    const cast = A.STAFF.filter((w) => A.ANIM[`p-${w}-walk`]);
    if (!cast.length) return A.CAST[0];
    const used = new Set(Object.entries(this.classCast).filter(([k]) => this.classSeat?.[k] != null).map(([, w]) => w));
    const h = A.hashOf(address);
    const pick = cast.map((_, k) => cast[(h + k) % cast.length]).find((w) => !used.has(w)) ?? cast[h % cast.length];
    return (this.classCast[address] = pick);
  }

  // Closed agents carrying their box out.
  leavers(g, now, cx) {
    return Object.entries(this.leaving).flatMap(([k, who]) => {
      const key = `leave:${k}`;
      this.leftAt ??= {};
      this.leftAt[k] ??= now;
      // Walked every frame, so a walker that had to wait (busy doorway) tries again; given up after 90 s.
      const at0 = this.at[key];
      const at = at0 ? this.walk(key, "door", g.door.x, g.door.y, pace(WALK), cx) : null;
      if (!at || (reached(at, now)) || now - this.leftAt[k] > 90000) {
        delete this.leaving[k]; delete this.at[key]; delete this.leftAt[k]; return [];
      }
      const face = at.face ?? -1;
      return [{ y: at.cy + 0.1, el: this.walkerBox(`leave-${k}`, at).children([A.actor(who, now < at.until ? this.walkAnim(`p-${who}-`, at, face < 0 ? "-l" : "") : "stand"), ...(k.startsWith("orca:") || k.startsWith("shell:") ? [] : [this.carried("t-plantbox", face)])]) }];
    });
  }

  // The desk where bot tablets and finished work land: the boss's, else the chief's, else the first desk.
  tabletDesk() {
    const at = (who) => Object.keys(this.who).find((addr) => this.who[addr] === who && this.desk[addr] != null);
    const addr = at(A.BOSS) ?? at("sef");
    return addr ? this.desk[addr] : 0;
  }

  // The boss hands out work: for each new Orca worker he walks to its desk, holds out the card, says what it is and goes
  // back to his own. Cosmetic: the job was already given when the worker appeared. One at a time; a worker that is gone,
  // a feast, or a way that stays blocked for a minute only skips the walk, never the lines.
  handoverTick(g, here, place, now, cx) {
    const h = this.handovers?.[0];
    if (!h) return;
    const S = g.S, boss = here.find((a) => this.who[a.address] === A.BOSS), desk = this.desk[`orca:${h.id}`];
    h.begun ??= now;
    const tell = () => { if (!h.told) { h.told = true; this.say(T.orcaEvent("start", this.who[`orca:${h.id}`] ?? h.who, h.label), cx); } };
    const over = () => { tell(); this.handovers.shift(); cx.timer.after(40, (cx) => cx.notify()); };
    if (!boss || boss.status === "blocked" || this.feast || this.party || desk == null || !g.deskIdx.includes(desk) || !here.some((a) => a.address === `orca:${h.id}`)
      || now - h.begun > 60000) return over();
    // He sets off once the worker sits: standing there earlier he would shut in an animal resting by the chair, and
    // the worker could not get in.
    const w = this.at[`orca:${h.id}`];
    if (!h.there && !(w?.spot === "desk" && reached(w, now))) { this.wakeAt("handover", now + 500, cx); return; }
    place[boss.address] = { spot: `handover-${h.id}`, x: g.seat(desk).x + 30 * S, y: g.deskPos(desk).y, face: -1 };
    const at = this.at[boss.address];
    if (at?.spot === `handover-${h.id}` && now >= at.until && !at.waitUntil) {
      h.there ??= now; tell();
      if (now - h.there >= HANDOVER_TIME) return over();
      this.wakeAt("handover", h.there + HANDOVER_TIME, cx);
    } else this.wakeAt("handover", now + 1000, cx);
  }

  // Courier trip with a sealed tablet: door → chief's desk → door.
  tabletRun(g, now, cx) {
    const S = g.S;
    const d = g.deskPos(this.tabletDesk());
    const goal = { x: g.deskRect(this.tabletDesk()).left + 22 * S, y: d.y + 9 * S }; // in front of the desk
    const stay = 2000, run = this.delivery;
    const leaving = run.arrivedAt != null && now >= run.arrivedAt + stay;
    const at = this.walk("courier-tablet", leaving ? "door" : "desk", (leaving ? g.door : goal).x, (leaving ? g.door : goal).y, pace(WALK), cx, g.door);
    if (!leaving && run.arrivedAt == null && at.spot === "desk" && reached(at, now)) {
      run.arrivedAt = now;
      this.wakeAt("tablet-leave", now + stay, cx);
    }
    if (leaving && at.spot === "door" && reached(at, now)) {
      delete this.at["courier-tablet"];
      if ((this.deliveryQueue ?? 0) > 0) { this.deliveryQueue -= 1; this.delivery = { start: now }; this.wakeAt("tablet-next", now + 1500, cx); }
      else this.delivery = null;
      return [];
    }
    const walking = now < at.until;
    const face = walking ? at.face : 1;
    const anim = walking ? (!leaving && A.ANIM[`p-${COURIER}-tablet`] ? (face < 0 ? "tablet-l" : "tablet") : this.walkAnim(`p-${COURIER}-`, at, face < 0 ? "-l" : "")) : "stand";
    return [{ y: at.cy + 0.1, el: this.walkerBox("courier-tablet", at)
      .child(A.actor(A.SIZE[`p-${COURIER}`] ? COURIER : A.CAST[0], anim))
      .when(!walking, (el) => el.child(this.bubble((A.BOX_H - A.HEAD) * A.S - 20, "#5b4a5e").child(leaving ? "imza bekliyor ✍️" : "bot tableti! 📜"))) }];
  }

  // The courier: walks in dragging a fresh raw leg, swaps it onto the grill (burnt meat or bones go in the
  // basket), and walks out again.
  courier(counter, g, now, cx) {
    const run = this.courierRun, stay = PLACE_TIME;
    // Clocks start only once he is really standing at the grill (a detour or a wait never cuts the visit short).
    const leaving = run.arrivedAt != null && now >= run.arrivedAt + stay;
    const goal = leaving ? g.door : counter;
    const at = this.walk("courier", leaving ? "door" : "counter", goal.x, goal.y, pace(WALK), cx, g.door);
    if (!leaving && run.arrivedAt == null && at.spot === "counter" && (reached(at, now) || this.beside(at, now, 36 * g.S))) {
      run.arrivedAt = now;
      this.wakeAt("courier-swap", now + stay / 2, cx);
      this.wakeAt("courier-leave", now + stay, cx);
    }
    // The swap happens while he stands at the grill.
    if (run.arrivedAt != null && !run.placed && now >= run.arrivedAt + stay / 2) {
      run.placed = true;
      this.setGrill({ stage: "raw", since: now });
      this.say([{ who: "courier", text: "taze et geldi! çiğ, pişmesini bekleyin 🥩", delay: 0 }], cx);
    }
    if (leaving && at.spot === "door" && reached(at, now)) { this.courierRun = null; delete this.at.courier; return []; }
    const walking = now < at.until;
    const face = walking ? at.face : 1;
    return [{ y: at.cy + 0.1, el: this.walkerBox("courier", at).cursor_pointer().on_click((_e, cx) => this.poke("courier", "courier", cx))
      .child(A.actor(A.SIZE[`p-${COURIER}`] ? COURIER : A.CAST[0],
        walking ? (!leaving && A.ANIM[`p-${COURIER}-drag`] ? (face < 0 ? "drag-l" : "drag")
          : !leaving && A.ANIM[`p-${COURIER}-carry`] ? (face < 0 ? "carry-l" : "carry") : this.walkAnim(`p-${COURIER}-`, at, face < 0 ? "-l" : "")) : "stand"))
      .when(!walking, (el) => el.child(this.bubble((A.BOX_H - A.HEAD) * A.S - 20, "#e8604f").child(leaving ? "afiyet! 🍖" : "taze et! 🥩"))) }];
  }

  person(a, at, g, placeFace, tab, alarmed) {
    const S = g.S;
    const who = this.who[a.address];
    const napping = at.spot === "couch" && !at.alt && !at.waitUntil; // (beside a taken couch seat they stand and wait)
    const walking = Date.now() < at.until;
    const face = walking ? at.face ?? 1 : placeFace;
    const st = a.status;
    const side = face < 0 ? "-l" : "";
    const chatting = at.spot === "cooler" || at.spot === "pizza";
    const eating = at.spot === "pizza" && this.grill?.stage === "cooked" && A.ANIM[`p-${who}-eat`];
    const carryingBaby = walking && this.babyScene?.momAddr === a.address && this.babyScene.phase === "carry" && A.ANIM[`p-${who}-carry`];
    const pf = !walking ? this.fxFor(`p:${a.address}`) : null;
    // Typing only at one's own desk. Anyone standing elsewhere (the game at the jar, beside a taken seat, waiting
    // for a way) holds a mug like the people chatting at the jar — never typing in mid-air.
    const atDesk = at.spot === "desk" && reached(at, Date.now());
    const handing = who === A.BOSS && at.spot.startsWith("handover-") && !walking && Boolean(this.handovers?.[0]?.there);
    const G = this.rps, rpsWinner = at.spot === "rps" && G && G.winner === a.address && ["loser", "final"].includes(G.phase);
    const beingWoken = this.rps?.lift?.who === a.address && this.rps.lift.stage === "wake"; // (gets up on the couch)
    let doing = carryingBaby ? `carry${side}` : walking ? this.walkAnim(`p-${who}-`, at, side) : handing ? `give${side}` : who === A.BOSS && at.spot.startsWith("handover-") ? "read" : eating ? `eat${side}` : chatting ? `drink${side}`
      : beingWoken ? "help" : napping ? "nap"
      : rpsWinner ? "cheer"
      : st === "done" ? "cheer" : st === "blocked" ? "help"
      : st === "unknown" ? (A.ANIM[`p-${who}-unknown`] ? "unknown" : "stand")
      : !atDesk ? `drink${side}`
      : sits(st) ? (A.ANIM[`p-${who}-typeside`] ? "typeside-l" : "type") : "help";
    const front = ["cheer", "help", "read"].includes(pf?.anim); // (drawn facing us: no left and right)
    if (pf?.anim && A.ANIM[`p-${who}-${pf.anim}${front ? "" : side}`])
      doing = front ? pf.anim : `${pf.anim}${side}`;
    // Typing is a seated pose: up on the chair's seat, feet dangling.
    // On the couch (parallel to the wall) they sit up on its seat, COUCH_LIFT above the walk spot by its front.
    const COUCH_LIFT = 8;
    const lift = doing === "type" ? A.CHAIR.rise * S : doing === "typeside-l" ? D2.lift * S : napping && !walking ? COUCH_LIFT * S : 0;
    let body = A.actor(who, doing);
    if (lift) body = div().absolute().left(0).top(-lift).size_full().child(body);
    if (alarmed && !walking) body = div().absolute().size_full().child(body).map((e) => M.loop(e, "top", { from: 0, to: -2 * S, period: 300 }));
    body = this.moveWrap(body, pf, S);
    const sweaty = doing === "type" && tab?.working_since && Date.now() - tab.working_since > SWEAT_AFTER;
    const sweat = sweaty ? [0, 1].map((k) => div().absolute().left((A.BOX_W / 2 + (k ? 9 : -12)) * S).w(2 * S).h(3 * S).rounded(2 * S).bg("#8fd0f5")
      .top((A.BOX_H - 44 + k * 3) * S - lift).map((e) => M.loop(e, "opacity", { from: 0, to: 1, period: 900 + k * 300 }))) : []; // beads up and fades, no flying back up

    const pal = A.hashOf(a.address);
    const top = (A.BOX_H - A.HEAD) * S - 20 - lift;
    at.lift = lift;
    let bubble = null;
    const said = this.talkBubble(who, top);
    if (said) bubble = said;
    else if (walking) bubble = null;
    else if (at.spot === "pizza") bubble = this.bubble(top, "#e8604f").map((e) => M.frames(e, rotate(PIZZA_CHAT, pal % PIZZA_CHAT.length), 1800 + (pal % 900)));
    else if (at.spot === "cooler") { const lines = DP.CHAT[this.dayPart] ?? CHAT; bubble = this.bubble(top, "#5b4a5e").map((e) => M.frames(e, rotate(lines, pal % lines.length), 2200 + (pal % 1500))); }
    // sleeping: no speech bubble (nobody is speaking), just small z's drifting beside the head, low enough to
    // stay clear of the whiteboard and signs on the wall above the couch
    else if (napping) bubble = div().absolute().left((A.BOX_W / 2 + 8) * S).top(top + 22 * S).text_size(10).font_bold()
      .text_color("#b8a8ff").map((e) => M.frames(e, ["z", "zZ", "zZz", "zZ"], 900));
    else if (alarmed) bubble = this.bubble(top, "#e05252").child("HELP!!").map((e) => M.loop(e, "opacity", { from: 0.5, to: 1, period: 400 }));
    else if (st === "blocked") bubble = this.bubble(top, "#e05252").child("!").map((e) => M.loop(e, "opacity", { from: 0.5, to: 1, period: 700 }));
    else if (st === "done") bubble = this.bubble(top - 4 * S, "#2f9a50").child("✓");
    else if (st === "unknown") bubble = this.bubble(top, "#b9862a").child("?").map((e) => M.loop(e, "opacity", { from: 0.45, to: 1, period: 1100 }));

    return this.walkerBox(`person-${a.address}`, at)
      .cursor_pointer().on_click((_e, cx) => ((a.status === "blocked" || a.status === "unknown") && a.pane ? run("pane.focus", { pane: a.pane }) : this.poke(`p:${a.address}`, who, cx)))
      .on_hover((h, cx) => {
        if (h) this.hovered = a.address;
        else if (this.hovered === a.address) this.hovered = null;
        cx.notify();
      })
      .children([body, ...sweat, ...this.fxEls(pf, A.BOX_W * S, A.BOX_H * S, S), ...(bubble ? [bubble] : [])]);
  }

  // What they're working on, in a thought cloud over their head.
  thought(a, at, g) {
    const what = (a.title || a.tab_name || a.program?.name || "thinking…").replace(/\s+/g, " ").trim();
    const text = a.status === "unknown" ? `${TX.noSignal} · ${a.program?.name ?? what}` : what;
    const x = at.x;
    const y = at.y - A.HEAD * g.S - (at.lift ?? 0);
    return div().absolute().left(Math.max(4, x - 20)).top(Math.max(2, y - 46))
      .child(div().max_w(260).px(8).py(4).rounded(10).bg("#ffffff").border_1().border_color("#5b4a5e")
        .text_size(10).text_color("#5b4a5e").child(div().truncate().child(`💭 ${text}`)))
      .child(div().absolute().left(16).top(26).size(7).rounded_full().bg("#ffffff").border_1().border_color("#5b4a5e"))
      .child(div().absolute().left(22).top(35).size(4).rounded_full().bg("#ffffff").border_1().border_color("#5b4a5e"));
  }

  // The cat (dino) walks the floor like everyone else (around furniture and feet) and hops up onto a desk to nap.
  // From one desk to another in the same row it stays up top: along the desk, a leap over the gap (the chair
  // between), along the next one, and so on; otherwise it jumps down, walks, and jumps up again. Animals may
  // jump; the toddler never does.
  kitty(g, cx) {
    const S = g.S;
    const c = this.cat;
    const onDesk = c.goal === "sleep";
    const pos = onDesk ? g.deskPos(c.desk) : null;
    const inNest = c.goal === "nest" && g.at.dinonest != null;
    // sent to the toddler (double-click): right beside where she sits, on her side facing her
    const bg = c.goal === "baby" ? this.critters.baby : null;
    const toBaby = Boolean(bg && bg.x != null && this.babyHere());
    const x = onDesk ? g.deskRect(c.desk).left + 23 * S : inNest ? g.at.dinonest + A.w("t-dinonest") / 2
      : toBaby ? bg.x + (c.side ?? 1) * 14 * S : (c.x ?? g.couchX - 20 * S);
    // in front of the desk / curled up in its nest beside the stone tower / by the toddler / out on the open floor
    const floorY = onDesk ? pos.y + 7 * S : inNest ? g.base.dinonest - 3 * S : toBaby ? bg.y : g.floorY + 6 * S;
    const hop = onDesk ? { x, y: g.deskRect(c.desk).top + 3 * S } : undefined;
    const spot = `${c.goal}-${c.desk}-${c.since}`;
    const prev = this.at.cat;
    const now = Date.now();
    if (onDesk && prev?.deskI != null && prev.deskI !== c.desk && prev.spot !== spot && now >= prev.until && !prev.waitUntil
      && g.deskPos(prev.deskI).back === pos.back) {
      this.at.cat = this.deskTrail(g, prev, c.desk, spot, floorY, hop, now);
      cx.timer.after(40, (cx) => cx.notify());
    }
    const sc = this.babyScene;
    const licking = sc?.phase === "lick";
    const at = licking ? this.walk("cat", `lick-${sc.start}`, sc.lx, sc.ly, pace(CAT_WALK), cx)
      : this.walk("cat", spot, x, floorY, pace(CAT_WALK), cx, undefined, hop);
    if (licking && now >= at.until) at.face = sc.lface;
    at.deskI = onDesk ? c.desk : null;
    const walking = now < at.until;
    const side = (at.face ?? 1) < 0 ? "-l" : "";
    const i = at.pts.findIndex((p) => p.t > now);
    const a = at.pts[Math.max(0, (i < 0 ? at.pts.length : i) - 1)], b = at.pts[i < 0 ? at.pts.length - 1 : i];
    const up = Boolean(a.top || b.top); // on (or jumping onto) a desk top: drawn over the desks
    const el = div().id("cat").absolute().left(at.x - (A.CAT_W / 2) * S).top(at.y - A.CAT_H * S).w(A.CAT_W * S).h(A.CAT_H * S)
      .transition("left", { duration: at.dur, easing: a.arc || b.arc ? "ease-out" : "linear" })
      .transition("top", { duration: at.dur, easing: b.arc ? "ease-out" : a.arc ? "ease-in" : "linear" })
      .when(!up, (el) => el.child(div().absolute().left((A.CAT_W / 2 - 8) * S).top((A.CAT_H - 2.5) * S).w(16 * S).h(4 * S)
        .rounded_full().bg("#1a1008").opacity(0.28)))
      .child(this.moveWrap(A.kitty(walking ? (["walkup", "walkdown"].includes(this.walkAnim("cat-", at, side)) ? this.walkAnim("cat-", at, side) : "walk" + side)
        : (licking && A.ANIM["cat-lick"] ? "lick" : onDesk || inNest ? "sleep" : "sit") + side), this.fxFor("cat"), S))
      .children(this.fxEls(this.fxFor("cat"), A.CAT_W * S, A.CAT_H * S, S))
      .cursor_pointer().on_click((e, cx) => (e?.click_count >= 2 ? this.dinoCommand(cx) : this.poke("cat", "cat", cx)))
      .when((onDesk || inNest) && !walking, (el) => el.child(div().absolute().left((A.CAT_W / 2 + 12) * S).top(0).text_size(9).font_bold()
        .text_color("#8b78d6").map((e) => M.frames(e, ["z", "zz", "zzz", ""], 800))))
      .children([this.talkBubble("cat", -18, A.CAT_W)].filter(Boolean));
    return { y: up ? (pos ?? g.deskPos(0)).y + 0.05 : at.cy + 0.05, el };
  }

  // Along the desk tops from desk `fromI` to desk `toI` (same row): walk to the desk's edge, leap the gap in an
  // arc, land on the next desk, until the target spot.
  deskTrail(g, prev, toI, spot, floorY, hop, now) {
    const S = g.S;
    const top = (i) => g.deskRect(i).top + 3 * S;
    const left = (i) => g.deskRect(i).left + 3 * S;
    const right = (i) => g.deskRect(i).left + g.deskRect(i).w - 3 * S;
    const dir = Math.sign(toI - prev.deskI);
    const start = this.posOf(prev, now);
    const pts = [{ x: start.x, y: start.y, t: now, top: true }];
    const go = (x, y, ms, extra = {}) => { const p = pts[pts.length - 1]; pts.push({ x, y, t: p.t + (ms ?? Math.max(120, Math.abs(x - p.x) / pace(CAT_WALK))), top: true, ...extra }); };
    for (let i = prev.deskI; i !== toI; i += dir) {
      const n = i + dir;
      const edge = dir > 0 ? right(i) : left(i), land = dir > 0 ? left(n) : right(n);
      go(edge, top(i));
      go((edge + land) / 2, Math.min(top(i), top(n)) - 14 * S, 260, { arc: true }); // up …
      go(land, top(n), 260); // … and down
    }
    go(hop.x, hop.y);
    return { spot, gx: hop.x, gy: floorY, ex: hop.x, ey: floorY, hop, pts, until: pts[pts.length - 1].t, face: dir, deskI: toI };
  }

  // Where each busy screen is and its state colour (light.js draws the glow after dark).
  screenLights(g, byDesk) {
    const S = g.S;
    const out = [];
    for (const i of g.deskIdx) {
      const a = byDesk[i];
      if (!a || this.at[a.address]?.spot !== "desk" || a.status === "idle" || a.status === "unknown") continue;
      const pos = g.deskPos(i), dr = g.deskRect(i);
      const color = { working: "#8fc0ff", blocked: "#ff8a8a", done: "#8af0a8" }[a.status] ?? "#8fc0ff";
      const [sx, sy, half] = D2.screens[deskName(i)];
      out.push({ x: dr.left + sx * S, y: pos.y - sy * S, r: 2 * half * S, color });
    }
    // the seeing mirrors somebody works at (set by classroom())
    for (const c of this.mirrorsOn ?? []) {
      const [sx, sy, half, color] = MIRRORS[c.look];
      out.push({ x: c.x + (CLASS_X + sx) * S, y: c.y - sy * S, r: 2 * half * S, color });
    }
    return out;
  }

  // A speech bubble over the middle of a box `boxW` sprite px wide.
  bubble(top, color, boxW = A.BOX_W, flip = false) {
    const el = U.parchment().absolute().top(top).text_color(color);
    return flip ? el.right((boxW * A.S) / 2 - 4) : el.left((boxW * A.S) / 2 - 4);
  }
}
