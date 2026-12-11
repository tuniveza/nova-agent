#!/usr/bin/env bash
# The anatomy of Nova Desk and Nova Phone (a PDF): real signed-in screenshots of the live site (Chromium only),
# each part numbered from the DOM, with a key. What is shot and labelled: scripts/anatomy/screens.ts.
#   bash na/scripts/anatomy/make.sh              (shoot again, then build the PDF)
#   bash na/scripts/anatomy/make.sh --no-shoot   (build from the last shots: layout or wording changes only)
# Env: OUT (shots, default na/.checks/anatomy), PDF (default ns/nova-desk-and-phone-anatomy.pdf).
# The shoot uses the shared looks session (scripts/lib/looks.ts): never run it beside another check.
set -euo pipefail
NA="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${OUT:-$NA/.checks/anatomy}"
PDF="${PDF:-$(dirname "$NA")/nova-desk-and-phone-anatomy.pdf}"
cd "$NA"
if [[ "${1:-}" != "--no-shoot" ]]; then npx tsx scripts/anatomy/shoot.ts "$OUT"; fi
npx tsx scripts/anatomy/build.ts "$OUT" "$PDF"
