#!/usr/bin/env bash
set -euo pipefail

destination=${1:-release}
mkdir -p "$destination"
destination=$(cd "$destination" && pwd -P)

pages_dir=$(mktemp -d)
trap 'rm -rf -- "$pages_dir"' EXIT

version=$(node -p 'require("./package.json").version')
semver='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$'
if [[ ! "$version" =~ $semver ]]; then
  printf 'Unsupported release version: %s\n' "$version" >&2
  exit 1
fi

npm run build:pages -- "$pages_dir"
package=$(npm pack --ignore-scripts --pack-destination "$destination" --loglevel=error)
pages="internet-deal-finder-v$version-pages.tar.gz"
tar -czf "$destination/$pages" -C "$pages_dir" .

cd "$destination"
shasum -a 256 "$package" "$pages" > SHA256SUMS
