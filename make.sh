#!/usr/bin/env bash
# Nova Agent (node + tsx). Local only — the deploy/agent-*/switch scripts are NOT called from here.
# ./make.sh              typecheck, then start the visualizer service (http://127.0.0.1:4545)
# ./make.sh <cmd> ...    run the CLI: tsx src/index.ts <cmd> ...   (list, search, healthcheck, ...)
# ./make.sh build        install deps if needed + typecheck
# ./make.sh test         vitest
set -e
cd "$(dirname "$0")"
. "$HOME/an/st/tools/env.sh"
. "$AN_TOOLS/js/lib.sh"
case "${1:-}" in
  build) js_deps; js_run typecheck ;;
  test)  shift; js_deps; js_x vitest run "$@" ;;
  clean) rm -rf dist ./*.tsbuildinfo; [ "${2:-}" = all ] && rm -rf node_modules; true ;;
  "")    js_deps; js_run typecheck; js_run service ;;
  *)     js_deps; js_x tsx src/index.ts "$@" ;;
esac
