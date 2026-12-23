#!/bin/sh
# Copies one game to the TV without reinstalling the app.
# Usage: tools/install-game.sh games/<id> <TV address>
set -eu
cd "$(dirname "$0")/.."
game=${1:?Spielordner fehlt}; tv=${2:?Adresse des Fernsehers fehlt}
node tools/check-game.js "$game"
ssh "root@$tv" 'mkdir -p /media/internal/exitgames'
tar -C "$(dirname "$game")" -cf - "$(basename "$game")" | ssh "root@$tv" 'tar -C /media/internal/exitgames -xf - && chmod -R a+rX /media/internal/exitgames'
echo "Fertig. Die App am Fernseher neu öffnen."
