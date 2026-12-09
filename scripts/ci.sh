#!/usr/bin/env bash
# Repository-specific CI checks, run by the shared pipeline (custom-checks) after `npm test`:
# syntax checks, a smoke test of the local server, and a build and smoke test of the release
# package.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

echo "::group::syntax checks"
find api public scripts test -type f \( -name '*.js' -o -name '*.mjs' \) -print0 | xargs -0 -n 1 node --check
node --check server.mjs
echo "::endgroup::"

echo "::group::local server smoke test"
node server.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 1 http://localhost:3000/ >/dev/null
for asset in public/*.js public/*.css; do
  curl --fail --silent --show-error "http://localhost:3000/${asset#public/}" >/dev/null
done
for route in suggest coverage; do
  test "$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' "http://localhost:3000/api/$route")" = 405
done
kill "$pid" 2>/dev/null || true
echo "::endgroup::"

echo "::group::release package"
out=$(mktemp -d)
bash scripts/build-release.sh "$out"
bash scripts/smoke-release.sh "$out"
echo "::endgroup::"
