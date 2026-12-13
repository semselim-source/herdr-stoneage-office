// The daily scorecard (click the tally stone): per agent today — jobs finished, time spent working, times it waited
// for approval — and how much of it ran on local models. Pure (art-src/test-scorecard.mjs); main.js keeps the
// record in localStorage and feeds it from track().

// Local models (no cloud tokens): OpenCode here runs only on the lab's Ollama (PLAN-001), and Orca's local workers
// are OpenCode too. Everything else (Claude, Codex, Grok, …) counts as cloud.
export const isLocal = (prog) => /opencode|ollama|llama|gpt-oss|qwen|lmstudio|local/i.test(String(prog ?? ""));

const fresh = (day) => ({ day, rows: {}, yesterday: null });
const total = (rows) => Object.values(rows).reduce((s, r) => ({ done: s.done + r.done, local: s.local + (r.local ? r.done : 0) }), { done: 0, local: 0 });

// The record for `day` (a Date.toDateString()); at a new day today's totals move to `yesterday` and the rows start over.
export function today(card, day) {
  if (!card || typeof card !== "object" || !card.rows) return fresh(day);
  if (card.day === day) return card;
  const t = total(card.rows);
  return { ...fresh(day), yesterday: { done: t.done, local: t.local } };
}

const row = (card, a) => {
  const name = `${a.space_name ?? "?"}${a.tab_name ? ` · ${a.tab_name}` : ""}`;
  const prog = `${a.program?.key ?? ""} ${a.app ?? ""}`.trim();
  return (card.rows[name] ??= { name, prog, local: isLocal(prog), done: 0, workMs: 0, waits: 0 });
};

// One look at the agents: `prev` is each address's status at the last look, `dt` the time since it (ms; gaps over a
// minute — the Mac asleep, the window hidden — count as one minute at most). Returns the updated card.
export function observe(card, list, prev, dt, day) {
  const c = today(card, day);
  const step = Math.max(0, Math.min(60000, dt || 0));
  for (const a of list ?? []) {
    if (!a || !a.address) continue;
    const was = prev?.[a.address];
    if (a.status === "working") row(c, a).workMs += step;
    if (was && was !== a.status && a.status === "done") row(c, a).done += 1;
    if (was && was !== a.status && a.status === "blocked") row(c, a).waits += 1;
  }
  return c;
}

// What the card shows: rows (busiest first), the totals and the local share.
export function scoreView(card, day) {
  const c = today(card, day);
  const rows = Object.values(c.rows).filter((r) => r.done || r.workMs >= 60000 || r.waits)
    .sort((x, y) => y.done - x.done || y.workMs - x.workMs);
  const t = total(c.rows);
  const work = Object.values(c.rows).reduce((s, r) => s + r.workMs, 0);
  const localWork = Object.values(c.rows).reduce((s, r) => s + (r.local ? r.workMs : 0), 0);
  return { rows, done: t.done, localShare: work > 0 ? Math.round((localWork / work) * 100) : null, yesterday: c.yesterday };
}

export const hm = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`; };
