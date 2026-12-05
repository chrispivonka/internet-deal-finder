#!/usr/bin/env bash
set -euo pipefail

destination=${1:-release}
mkdir -p "$destination"
destination=$(cd "$destination" && pwd -P)

# The release's version comes from its tag (RELEASE_VERSION, set by the pipeline); package.json
# keeps the development version.
if [[ -n ${RELEASE_VERSION:-} ]]; then
  npm pkg set version="$RELEASE_VERSION"
fi
version=$(node -p 'require("./package.json").version')
semver='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$'
if [[ ! "$version" =~ $semver ]]; then
  printf 'Unsupported release version: %s\n' "$version" >&2
  exit 1
fi

package=$(npm pack --ignore-scripts --pack-destination "$destination" --loglevel=error)

cd "$destination"
shasum -a 256 "$package" > SHA256SUMS
