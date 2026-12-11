#!/usr/bin/env bash
# The phone app on every phone engine (ns CLAUDE.md 2d), before any deploy:
#   (every phone, upright and sideways, and upright tablets: Nova Phone's screens, ns CLAUDE.md 2c.6)
#   WebKit (every iPhone browser) and Firefox (Gecko) in the Playwright container (this computer lacks WebKit's
#   libraries), Chromium (Blink: Chrome, Samsung, Edge on Android) here. Signed in; writes caught, nothing changes.
#   scripts/phone-engines.sh [live|local]      (local: this folder's web/, or WEB_ROOT, under the live site)
# All three engines, and every phone profile in each, run at the same time (ns CLAUDE.md 2f): the same steps,
# waits and checks as one at a time, in their own windows, sharing one looks session (scripts/lib/looks.ts: held
# for the whole run, ended at the end unless something else still uses it).
# First, on each engine, scripts/noise-proof.ts proves which messages are the tool's own (with the app's code
# left out); only those are dropped. Each engine has a hard time limit (PHONE_ENGINE_MINUTES, default 25); one
# that runs out is stopped (its container by name) and done again alone, and the output says so (2f.5).
# ONE_AT_A_TIME=1 runs them one after another instead (to rule out the machine being too busy, if timings look off).
# Exits 1 if any engine had a problem. Screenshots, each engine's log and <engine>.json in .phone-check/.
# (scripts/deploy-check.sh runs the same checks on its before and after trees as part of the whole check.)
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-local}"
version=$(node -e "console.log(require('playwright/package.json').version)")
image="mcr.microsoft.com/playwright:v${version}-noble"
here="$(pwd)"
out="$here/.phone-check"
limit=$(( ${PHONE_ENGINE_MINUTES:-25} * 60 ))
tag="phonecheck-$$"
mkdir -p "$out"
podman image exists "$image" || podman pull "$image" || { echo "Couldn't get $image"; exit 1; }

# The one looks session, held until the end however the run ends
export LOOKS_FILE="${LOOKS_FILE:-$here/.checks/looks.json}"
node_modules/.bin/tsx scripts/lib/looks.ts hold > "$out/hold.log" 2>&1 &
holder=$!
until grep -q '^held' "$out/hold.log" 2>/dev/null; do
  kill -0 "$holder" 2>/dev/null || { cat "$out/hold.log"; echo "Couldn't start the looks session"; exit 1; }
  sleep 0.5
done
export LOOKS_HELD=1
cleanup() {
  podman ps -a --filter "name=^$tag-" --format '{{.Names}}' 2>/dev/null | xargs -r podman rm -f -t 2 >/dev/null 2>&1 || true
  kill "$holder" 2>/dev/null || true
  wait "$holder" 2>/dev/null || true
}
trap cleanup EXIT

# (a copy of the project made to check while work goes on, scripts/check-copy.sh, borrows the real node_modules;
# a WEB_ROOT outside this folder is mounted too)
mounts=(-v "$here:$here")
real="$(realpath node_modules)"; [ "$real" != "$here/node_modules" ] && mounts+=(-v "$real:$real")
envs=(-e HOME=/tmp -e NODE_OPTIONS=--dns-result-order=ipv4first -e LOOKS_FILE -e LOOKS_HELD)
if [ -n "${WEB_ROOT:-}" ]; then
  WEB_ROOT="$(realpath "$WEB_ROOT")"; export WEB_ROOT; envs+=(-e WEB_ROOT)
  case $WEB_ROOT in "$here"/*) ;; *) mounts+=(-v "$WEB_ROOT:$WEB_ROOT:ro");; esac
fi
inside() {  # engine secs command…  (in the container, named, stopped by name when its time is up)
  local e=$1 secs=$2; shift 2
  local name="$tag-$e-$RANDOM"
  local rc=0
  timeout --kill-after=10 "$secs" podman run --rm --init --name "$name" --network=host --ipc=host --userns=keep-id "${envs[@]}" \
    -e NOISE_PROVEN -e PHONE_CHECK_PARALLEL -e ONE_AT_A_TIME "${mounts[@]}" -w "$here" "$image" "$@" || rc=$?
  podman rm -f -t 2 "$name" >/dev/null 2>&1 || true
  return $rc
}
on() {  # engine secs command…
  local e=$1 secs=$2; shift 2
  if [ "$e" = chromium ]; then timeout --kill-after=10 "$secs" "$@"; else inside "$e" "$secs" "$@"; fi
}

# What's proven to be the tool's own noise, per engine
declare -A proven
for engine in webkit firefox chromium; do on "$engine" 180 node_modules/.bin/tsx scripts/noise-proof.ts "$engine" > "$out/proof-$engine.log" 2>&1 & proven[$engine]=$!; done
for engine in webkit firefox chromium; do
  wait "${proven[$engine]}" || true
  proven[$engine]=$(sed -n 's/^PROVEN //p' "$out/proof-$engine.log")
done

run() {  # engine parallel secs
  NOISE_PROVEN="${proven[$1]}" PHONE_CHECK_PARALLEL=$2 ONE_AT_A_TIME=$([ "$2" = 1 ] && echo 0 || echo 1) \
    on "$1" "$3" node_modules/.bin/tsx scripts/phone-check.ts "$1" "$mode" "$out" > "$out/$1.log" 2>&1
}
parallel=1; [ "${ONE_AT_A_TIME:-}" = 1 ] && parallel=0
started=$(date +%s)
declare -A rc
if [ "$parallel" = 1 ]; then
  declare -A pid
  for engine in webkit firefox chromium; do run "$engine" 1 "$limit" & pid[$engine]=$!; done
  for engine in webkit firefox chromium; do rc[$engine]=0; wait "${pid[$engine]}" || rc[$engine]=$?; done
else
  for engine in webkit firefox chromium; do rc[$engine]=0; run "$engine" 0 "$limit" || rc[$engine]=$?; done
fi
# (ran out of time side by side: done again alone, before it's called a fault)
alone=""
for engine in webkit firefox chromium; do
  if [ "${rc[$engine]}" = 124 ] || [ "${rc[$engine]}" = 137 ]; then
    echo "($engine ran out of time after $((limit / 60)) min side by side: doing it again alone)"
    alone+=" $engine"
    rc[$engine]=0; run "$engine" 0 $((limit * 2)) || rc[$engine]=$?
  fi
done
bad=0
for engine in webkit firefox chromium; do
  echo "=== $engine ==="
  grep -v "^npm notice" "$out/$engine.log" || true
  [ "${rc[$engine]}" = 0 ] || bad=1
  { [ "${rc[$engine]}" = 124 ] || [ "${rc[$engine]}" = 137 ]; } && echo "$engine: RAN OUT OF TIME, even alone"
done
for engine in webkit firefox chromium; do sed -n 's/^  /noise proof: /p' "$out/proof-$engine.log"; done
echo "took $(( ($(date +%s) - started) / 60 )) min $(( ($(date +%s) - started) % 60 )) s; engines WebKit, Gecko, Blink, every profile ($([ "$parallel" = 1 ] && echo "side by side" || echo "one at a time"))${alone:+; done again alone:$alone}"
[ "$bad" = 0 ] && echo "ALL ENGINES CLEAR" || echo "SOMETHING FAILED: don't deploy"
exit $bad
