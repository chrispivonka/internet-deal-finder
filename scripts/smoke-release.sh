#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

release_dir=$(cd "${1:-release}" && pwd -P)
archives=("$release_dir"/*.tgz)
if (( ${#archives[@]} != 1 )); then
  echo 'Expected exactly one packaged application.' >&2
  exit 1
fi
(cd "$release_dir" && shasum -a 256 --check --strict SHA256SUMS)

smoke_dir=$(mktemp -d)
server_pid=
cleanup() {
  if [[ -n "$server_pid" ]]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
  fi
  rm -rf -- "$smoke_dir"
}
trap cleanup EXIT

tar -xzf "${archives[0]}" -C "$smoke_dir"
cd "$smoke_dir/package"
test -f public/app.js
test -f public/index.html

smoke_port=${RELEASE_SMOKE_PORT:-3107}
base_url="http://127.0.0.1:$smoke_port"
PORT="$smoke_port" node server.mjs &
server_pid=$!
curl -fsS --retry 10 --retry-connrefused --retry-delay 1 "$base_url/" -o /dev/null
kill -0 "$server_pid"

for asset in public/*.js public/*.css; do
  curl -fsS "$base_url/${asset#public/}" -o /dev/null
done
for route in suggest coverage; do
  http_status=$(curl -sS -o /dev/null -w '%{http_code}' "$base_url/api/$route")
  test "$http_status" = 405
  http_status=$(curl -sS -o /dev/null -w '%{http_code}' \
    -H 'Content-Type: application/json' --data '{}' "$base_url/api/$route")
  test "$http_status" = 400
done
http_status=$(curl -sS -o /dev/null -w '%{http_code}' \
  -H 'Content-Type: application/json' --data '{}' "$base_url/api/prices")
test "$http_status" = 405
printf 'Packaged app and API smoke test passed.\n'
