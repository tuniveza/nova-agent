#!/usr/bin/env bash
# Everything that has to pass before web files go live, in one command (ns CLAUDE.md 2c-2f):
#   scripts/deploy-check.sh [--places A,B] <web files…>      (paths relative to web/: calendar/js/cal.js agent/chat.html)
# Builds the trees (scripts/deploy-trees.sh: before = live now, after = live + only these files; hard links, one
# rsync), then scripts/deploy-check.ts. Each app only on its own screens (ns CLAUDE.md 2c.6), worked out from the files:
#   - Nova Desk (web/calendar/ → Calendar and its host Agent; web/agent/ → every Desk place; web/invoicer/ → Invoicer…):
#     Blink on the computer and tablet-on-its-side forms (forms-check), WebKit and Gecko on the computer and
#     tablet-on-its-side profiles (desk), speed on the computer and tablet-on-its-side devices;
#   - Nova Phone (web/phone/): all three engines on every phone and upright-tablet profile (phone), Blink's phone and
#     upright-tablet forms, speed on those devices;
#   - both: web/shared/, or anything web/phone/ loads from outside it.
# One looks session; one long-lived browser per engine (WebKit and Gecko each in one container for the run), every
# task side by side in its own context, before and after next to each other; anything that ran out of time done
# again alone; then speed alone (perf.ts, before, after, before, after); a progress line per item, one table, then
# DEPLOY OK or DEPLOY BLOCKED, the total time and each stage's.
#   --places A,B: only these Desk places (and Agent). DEPLOY_CHECK_CHROMIUM / _WEBKIT / _FIREFOX: how many tasks each
#   browser runs at once (default: by the machine's processors; it never changes what each task does).
# Results in .checks/deploy/<run>/ (out/, report.txt). DEPLOY OK writes passed.json: scripts/deploy-files.sh deploys
# exactly those files, as they were checked, and nothing else. Exits 1 when blocked.
set -euo pipefail
cd "$(dirname "$0")/.."
opts=(); files=()
while [ $# -gt 0 ]; do
  case $1 in
    --places) opts+=(--places "$2"); shift 2;;
    --places=*) opts+=("$1"); shift;;
    -h|--help) sed -n '2,22p' "$0"; exit 0;;
    *) files+=("${1#web/}"); shift;;
  esac
done
[ ${#files[@]} -gt 0 ] || { sed -n '2,22p' "$0"; exit 2; }
run=".checks/deploy/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$run"
scripts/deploy-trees.sh "$run" "${files[@]}" 2>&1 | tee "$run/report.txt"
set +e
node_modules/.bin/tsx scripts/deploy-check.ts "$run" "${opts[@]}" "${files[@]}" 2>&1 | tee -a "$run/report.txt"
code=${PIPESTATUS[0]}
echo "(this report: $run/report.txt)"
exit "$code"
