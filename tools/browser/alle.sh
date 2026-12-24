#!/bin/sh
# Runs every check at once, about a minute. Needs Playwright and Chromium:
#   NODE_PATH=<node_modules with playwright> CHROME=<chromium> tools/browser/alle.sh <output dir>
cd "$(dirname "$0")/../.."
out=${1:?Ausgabeordner fehlt}; mkdir -p "$out"; rm -f "$out"/*.ergebnis
run() { name=$1; shift; if timeout 100 "$@" > "$out/$name.log" 2>&1; then echo "ok      $name"; else echo "FEHLER  $name"; tail -15 "$out/$name.log"; fi > "$out/$name.ergebnis"; }
run regeln npm test &
for g in games/*/; do run "spiel-$(basename "$g")" node tools/check-game.js "$g" & done
for f in tools/browser/*.js; do n=$(basename "$f" .js); mkdir -p "$out/$n"; run "$n" node "$f" "$out/$n" & done
run schnelltest-browser node tools/browser-quick.js "$out/schnelltest" &
wait
cat "$out"/*.ergebnis
! grep -q FEHLER "$out"/*.ergebnis
