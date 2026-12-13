// The morning check (Orca automation "SAKRU sabah kontrolu", 08:00, PLAN-025): its latest run as the office shows it
// (TAMGA's card, a line in #ofis). Pure (art-src/test-morning.mjs). main.js reads the run with the read-only
// `orca automations runs --id … --limit 1 --json`. Orca calls a run "completed" even when the agent inside failed,
// so the run's screen text decides: an "Error:" line means it did not run.

const CHROME = /New session|Session failed|SAKRU morning check|Run exactly these|scripts\/lab-pulse\.sh|answer in Turkish|WARN veya UNREACHABLE|hangi makinede model|Do not edit|or any other command|shift\+tab|ctrl\+p|~\/SAKRU-AI-LAB|Build ·|opencode$|^\+$|morning backup check/i;

// run: one entry of `automations runs` (or null). Returns null when there is no run, else
// { at: ms, ok: boolean, error: string|null, lines: string[] } — at most 8 lines of the summary.
export function morningRun(run) {
  if (!run || typeof run !== "object") return null;
  const at = Number(run.scheduledFor ?? run.startedAt ?? 0) || null;
  const raw = String(run.outputSnapshot?.content ?? "");
  const lines = raw.split("\n")
    // box drawing out; then a wide gap ends the line (what follows is the TUI's side panel)
    .map((l) => l.replace(/[┃│╹▀▄█╻━─]/g, " ").trim().replace(/\s{4,}.*$/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const err = lines.find((l) => /^Error:/i.test(l));
  if (err) return { at, ok: false, error: err.replace(/^Error:\s*/i, "").slice(0, 80), lines: [] };
  if (run.status && !["completed", "succeeded", "done"].includes(run.status)) return { at, ok: false, error: String(run.status), lines: [] };
  const body = lines.filter((l) => !CHROME.test(l) && !/^[x+•]$/.test(l)).slice(0, 8);
  return body.length ? { at, ok: true, error: null, lines: body } : { at, ok: false, error: "no output", lines: [] };
}
