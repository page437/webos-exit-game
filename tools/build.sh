#!/bin/sh
# Builds dist/de.drs.exitgame_<version>_all.ipk: TV app, service and games.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p 'require("./app/appinfo.json").version')
grep -q "VERSION = '$version'" app/tv.js || { echo "Version in app/tv.js passt nicht zu appinfo.json" >&2; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
data="$work/data/usr/palm"; app="$data/applications/de.drs.exitgame"; svc="$data/services/de.drs.exitgame.service"
mkdir -p "$app" "$svc/games" "$data/packages/de.drs.exitgame" "$work/control" dist
cp app/* "$app/"
cp -r service/* "$svc/"
for g in games/*/; do cp -r "$g" "$svc/games/"; done
cat > "$data/packages/de.drs.exitgame/packageinfo.json" <<J
{ "id": "de.drs.exitgame", "version": "$version", "app": "de.drs.exitgame", "services": ["de.drs.exitgame.service"] }
J
size=$(du -sk "$work/data" | cut -f1)
printf 'Package: de.drs.exitgame\nVersion: %s\nSection: misc\nPriority: optional\nArchitecture: all\nInstalled-Size: %s\nMaintainer: page437\nDescription: Exit-Game\nwebOS-Package-Format-Version: 2\nwebOS-Packager-Version: x.y.x\n' "$version" "$((size * 1024))" > "$work/control/control"
find "$work" -type d -exec chmod 755 {} +; find "$work" -type f -exec chmod 644 {} +
tar -C "$work/control" --owner=0 --group=0 -czf "$work/control.tar.gz" ./control
tar -C "$work/data" --owner=0 --group=0 -czf "$work/data.tar.gz" ./usr
printf '2.0\n' > "$work/debian-binary"
out="dist/de.drs.exitgame_${version}_all.ipk"
python3 tools/mkipk.py "$out" "$work/debian-binary" "$work/control.tar.gz" "$work/data.tar.gz"
echo "$out"
