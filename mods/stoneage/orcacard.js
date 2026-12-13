// The Orca card (📜 Orca, or a click on the delivered tablets): Orca's recent worker jobs with what each was asked
// and what it said last. Pure: no gpui (art-src/test-orcacard.mjs). Data comes from read-only orca CLI calls in
// main.js: worker-list (jobs), brief (the task text), worker-read (the transcript).

// The task's title from a dispatch brief: the text after "=== TASK ===". A "TASK CARD" header line is skipped for
// its "Goal:" line when there is one. Short, one line.
export function taskTitle(preamble) {
  const p = String(preamble ?? "");
  const i = p.indexOf("=== TASK ===");
  const body = (i >= 0 ? p.slice(i + 12) : "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (!body.length) return null;
  const goal = body.find((l) => /^goal:/i.test(l));
  let t = /^task card/i.test(body[0]) && goal ? goal.replace(/^goal:\s*/i, "") : body[0];
  t = t.replace(/[`*_#]/g, "");
  return t.length > 90 ? `${t.slice(0, 88)}…` : t;
}

// The worker's last words: the last assistant text block in a worker-read transcript (or null).
export function lastWords(result) {
  const msgs = result?.transcript?.messages ?? [];
  for (let k = msgs.length - 1; k >= 0; k--) {
    if (msgs[k]?.role !== "assistant") continue;
    const blocks = msgs[k].blocks ?? [];
    for (let j = blocks.length - 1; j >= 0; j--) if (blocks[j]?.type === "text" && String(blocks[j].text ?? "").trim()) {
      const t = String(blocks[j].text).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // markdown links: their text only, no paths
        .replace(/\s+/g, " ").replace(/[`*_#]/g, "").trim();
      return t.length > 160 ? `${t.slice(0, 158)}…` : t;
    }
  }
  return null;
}

// worker-list's state → the card's: running | done | failed | stopped | other
export function jobState(w) {
  if (w?.liveness === "live" && !["succeeded", "failed", "stopped"].includes(w?.state)) return "running";
  return { succeeded: "done", failed: "failed", stopped: "stopped" }[w?.state] ?? (w?.liveness === "live" ? "running" : "other");
}

// workers: worker-list's list; details: { [dispatchId]: { title, last } }. Returns up to `max` rows, newest first
// (worker-list already lists the newest first): { id, state, place, title, last }.
export function orcaRows(workers, details, max = 6) {
  return (Array.isArray(workers) ? workers : []).filter((w) => w && w.dispatchId).slice(0, max).map((w) => ({
    id: w.dispatchId, state: jobState(w),
    place: String(w.workspace ?? "").split("/").pop() || "?",
    title: details?.[w.dispatchId]?.title ?? null,
    last: details?.[w.dispatchId]?.last ?? null,
  }));
}
