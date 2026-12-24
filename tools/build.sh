#!/bin/sh
# Builds dist/io.github.page437.exitgame_<version>_all.ipk: TV app, service and games.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p 'require("./app/appinfo.json").version')
grep -q "VERSION = '$version'" app/tv.js || { echo "Version in app/tv.js passt nicht zu appinfo.json" >&2; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
data="$work/data/usr/palm"; app="$data/applications/io.github.page437.exitgame"; svc="$data/services/io.github.page437.exitgame.service"
mkdir -p "$app" "$svc/games" "$data/packages/io.github.page437.exitgame" "$work/control" dist
# PUBLIC=1: for others. Only games that are in git (no secret ones) and no key; the TV
# makes its own. Otherwise: own certificate per computer, never uploaded.
public=${PUBLIC:-}
if [ -z "$public" ] && [ ! -s service/tls/key.pem ]; then
  mkdir -p service/tls
  openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 3650 -subj "/CN=Exit-Game" -addext "subjectAltName=DNS:exit-game.local" -keyout service/tls/key.pem -out service/tls/cert.pem 2>/dev/null
fi
cp app/* "$app/"
cp -r service/* "$svc/"
[ -z "$public" ] || rm -rf "$svc/tls"
for g in games/*/; do
  if [ -n "$public" ] && [ -z "$(git ls-files "$g")" ]; then continue; fi
  cp -r "$g" "$svc/games/"
done
find "$svc/games" -name "*.py" -delete
cat > "$data/packages/io.github.page437.exitgame/packageinfo.json" <<J
{ "id": "io.github.page437.exitgame", "version": "$version", "app": "io.github.page437.exitgame", "services": ["io.github.page437.exitgame.service"] }
J
size=$(du -sk "$work/data" | cut -f1)
printf 'Package: io.github.page437.exitgame\nVersion: %s\nSection: misc\nPriority: optional\nArchitecture: all\nInstalled-Size: %s\nMaintainer: page437\nDescription: Exit-Game\nwebOS-Package-Format-Version: 2\nwebOS-Packager-Version: x.y.x\n' "$version" "$((size * 1024))" > "$work/control/control"
find "$work" -type d -exec chmod 755 {} +; find "$work" -type f -exec chmod 644 {} +
tar -C "$work/control" --owner=0 --group=0 -czf "$work/control.tar.gz" ./control
tar -C "$work/data" --owner=0 --group=0 -czf "$work/data.tar.gz" ./usr
printf '2.0\n' > "$work/debian-binary"
out="dist/${public:+public/}io.github.page437.exitgame_${version}_all.ipk"; mkdir -p "$(dirname "$out")"
python3 tools/mkipk.py "$out" "$work/debian-binary" "$work/control.tar.gz" "$work/data.tar.gz"
echo "$out"
