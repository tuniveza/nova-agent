#!/usr/bin/env bash
# restart the service whenever a source file changes
set -e
cd "$(dirname "$0")"
. "$HOME/an/st/tools/env.sh"
. "$AN_TOOLS/js/lib.sh"
js_deps
exec js_x tsx watch src/visualizer/server.ts "$@"
