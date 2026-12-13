// node art-src/test-orcacard.mjs — the Orca card's model (orcacard.js)
import { taskTitle, lastWords, jobState, orcaRows } from "../orcacard.js";
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log("FAIL", msg); } };
const pre = "You are working inside Orca…\n---\n\n=== TASK ===\nTASK CARD — PLAN-028 level 3.\n\nGoal: a first draft of `RECIPE.md`, the brief.\n\nRead…";
ok(taskTitle(pre) === "a first draft of RECIPE.md, the brief.", `goal line: ${taskTitle(pre)}`);
ok(taskTitle("x\n=== TASK ===\n\nSummarise the audit into reports/.\nMore") === "Summarise the audit into reports/.", "first line");
ok(taskTitle("no task here") === null && taskTitle(null) === null, "no task: null");
ok(taskTitle("=== TASK ===\n" + "a".repeat(200)).length === 89, "long title cut");
const tr = { transcript: { messages: [
  { role: "user", blocks: [{ type: "text", text: "commit" }] },
  { role: "assistant", blocks: [{ type: "text", text: "Working on it" }, { type: "tool-call", name: "shell" }] },
  { role: "assistant", blocks: [{ type: "text", text: "Pushed `x` to origin (`9671594`);\n tree clean." }, { type: "tool-result", output: "…" }] },
] } };
ok(lastWords(tr) === "Pushed x to origin (9671594); tree clean.", `last words: ${lastWords(tr)}`);
ok(lastWords({ transcript: { messages: [{ role: "assistant", blocks: [{ type: "text", text: "Committed [R.md](/Users/x/R.md) as 9b1" }] }] } }) === "Committed R.md as 9b1", "links: text only");
ok(lastWords({}) === null && lastWords(null) === null, "no transcript");
ok(jobState({ state: "succeeded", liveness: "exited" }) === "done", "done");
ok(jobState({ state: "failed" }) === "failed" && jobState({ state: "stopped" }) === "stopped", "failed / stopped");
ok(jobState({ state: "running", liveness: "live" }) === "running" && jobState({ state: "dispatched", liveness: "live" }) === "running", "running");
const W = [1, 2, 3, 4, 5, 6, 7].map((k) => ({ dispatchId: `ctx_${k}`, state: "succeeded", liveness: "exited", workspace: `id::/a/b/job-${k}` }));
const rows2 = orcaRows([...W].reverse(), { ctx_7: { title: "T7", last: "L7" } }); // worker-list: newest first
ok(rows2.length === 6 && rows2[0].id === "ctx_7" && rows2[5].id === "ctx_2", "kept in list order (newest first), six");
ok(rows2[0].place === "job-7" && rows2[0].title === "T7" && rows2[1].title === null, "place and details");
ok(orcaRows(null, null).length === 0, "nothing");
console.log(fails ? `${fails} failures` : "orcacard ok");
process.exit(fails ? 1 : 0);
