# Sourced by the QA scripts that patch the installed mod's main.js for a moment (qa-shot, qa-atmos, qa-layout).
#
#   . "$(dirname "$0")/qa-guard.sh"; qa_guard_begin    # before patching: lock + backup + restore on any exit
#
# - One run at a time: a lock directory (a second run waits up to 2 min, then gives up untouched) — two runs
#   restoring each other's backups would leave one run's patch behind.
# - The backup is kept outside /tmp, in ~/.cache/stoneage-qa/, so it survives the run.
# - main.js is restored on every exit: normal end, an error, Ctrl+C (INT), TERM or HUP (a closed terminal).
# - A run killed outright (kill -9, a crash) cannot restore; the next run finds its backup, restores it first and
#   says so. `qa-guard.sh` can also be run directly to do just that: `bash art-src/qa-guard.sh`.
# - Afterwards no TEMP- marker may be left in main.js (every QA patch tags its lines TEMP-…).
QA_M="$HOME/.config/herdr-app/mods/stoneage/main.js"
QA_DIR="$HOME/.cache/stoneage-qa"
QA_BAK="$QA_DIR/main.js.bak"
QA_LOCK="$QA_DIR/lock"

qa_recover() {
  if [ -f "$QA_BAK" ]; then
    cp "$QA_BAK" "$QA_M" && rm -f "$QA_BAK"
    echo "qa-guard: restored main.js from an interrupted run" >&2
  fi
  if grep -q "TEMP-" "$QA_M"; then
    echo "qa-guard: WARNING main.js still has TEMP- lines (check: grep -n TEMP- $QA_M)" >&2
    return 1
  fi
  return 0
}

qa_restore() {
  [ -f "$QA_BAK" ] && cp "$QA_BAK" "$QA_M" && rm -f "$QA_BAK"
  grep -q "TEMP-" "$QA_M" && echo "qa-guard: WARNING TEMP- lines left in main.js" >&2
  rmdir "$QA_LOCK" 2>/dev/null
  return 0
}

qa_guard_begin() {
  mkdir -p "$QA_DIR"
  local waited=0
  until mkdir "$QA_LOCK" 2>/dev/null; do
    # a lock whose run is gone (killed outright) is stale
    if [ -f "$QA_LOCK.pid" ] && ! kill -0 "$(cat "$QA_LOCK.pid" 2>/dev/null)" 2>/dev/null; then rm -rf "$QA_LOCK" "$QA_LOCK.pid"; continue; fi
    [ $waited -ge 120 ] && { echo "qa-guard: another QA run holds the lock; nothing changed" >&2; exit 2; }
    sleep 1; waited=$((waited + 1))
  done
  echo $$ > "$QA_LOCK.pid"
  qa_recover || { rmdir "$QA_LOCK"; rm -f "$QA_LOCK.pid"; exit 3; }   # never back up a patched main.js
  cp "$QA_M" "$QA_BAK"
  trap 'qa_restore; rm -f "$QA_LOCK.pid"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap 'exit 129' HUP
}

# run directly: just recover from an interrupted run
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  if [ -d "$QA_LOCK" ] && ! kill -0 "$(cat "$QA_LOCK.pid" 2>/dev/null)" 2>/dev/null; then rm -rf "$QA_LOCK" "$QA_LOCK.pid"; fi
  qa_recover && echo "qa-guard: main.js clean"
fi
