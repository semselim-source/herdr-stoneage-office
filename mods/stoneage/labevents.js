// Lab events for the #ofis channel (pure: no gpui; art-src/test-labevents.mjs). Each probe is compared with the
// state kept from the earlier ones; only changes become lines. The first probe after a start only sets the state.
//   down / up   — a GPU node or TAMGA unreachable on two probes in a row (one miss can be a hiccup), and back
//   backups     — backup-status turns WARN, and OK again
//   fever / cool — a node at FEVER_ON °C or more, and back under FEVER_OFF (a gap, so a node at the edge is quiet)
//   botPR       — the number of open bot PRs went up
import { readPulse } from "./telemetry.js";

export const FEVER_ON = 85, FEVER_OFF = 80;
const NODES = [["m-tulpar", "TULPAR"], ["m-tengri", "TENGRI"]];

// prev: the state from the last call (or null); pulse: the probe line (null when the probe failed: nothing is
// concluded from that); now: ms; tx: strings (TX.lab). Returns { state, events: [{ text, good }] }.
export function labEvents(prev, pulse, now, tx) {
  if (!pulse || typeof pulse !== "object") return { state: prev, events: [] };
  const st = readPulse(pulse);
  const first = !prev;
  const s = first ? { nodes: {}, backups: null, botPRs: null } : JSON.parse(JSON.stringify(prev));
  const ev = [];
  const say = (text, good = false) => { if (!first) ev.push({ text, good }); };
  const reach = [...NODES.map(([m, n]) => [m, n, st[m]?.level === "offline" ? false : st[m]?.level === "unknown" ? null : true]),
    ["m-tamga", "TAMGA", pulse.tamga?.up === true ? true : pulse.tamga?.up === false ? false : null]];
  for (const [m, name, up] of reach) {
    const n = (s.nodes[m] ??= { down: false, misses: 0, downAt: 0, fever: false });
    if (up === false) {
      n.misses += 1;
      if (!n.down && (n.misses >= 2 || first)) { n.down = true; n.downAt = now; say(tx.down(name)); }
    } else if (up === true) {
      n.misses = 0;
      if (n.down) { n.down = false; say(tx.up(name, Math.max(1, Math.round((now - n.downAt) / 60000))), true); }
    }
    const temp = st[m]?.temp ?? null;
    if (temp != null && up !== false) {
      if (!n.fever && temp >= FEVER_ON) { n.fever = true; say(tx.fever(name, temp)); }
      else if (n.fever && temp < FEVER_OFF) { n.fever = false; say(tx.cool(name, temp), true); }
    }
  }
  const b = pulse.tamga?.backups;
  if (b === "warn" || b === "ok") {
    if (b === "warn" && s.backups !== "warn") say(tx.backupWarn);
    if (b === "ok" && s.backups === "warn") say(tx.backupOk, true);
    s.backups = b;
  }
  const pr = st.botPRs;
  if (pr != null) {
    if (s.botPRs != null && pr > s.botPRs) say(tx.botPR(pr - s.botPRs, pr), true);
    s.botPRs = pr;
  }
  return { state: s, events: ev };
}
