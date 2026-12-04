#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

tag=$1
repo=$2
cd "${3:-release}"
archives=(./*.tgz)
if (( ${#archives[@]} != 1 )); then
  echo 'Expected one release package.' >&2
  exit 1
fi
files=("${archives[@]}" ./SHA256SUMS)
shasum -a 256 --check --strict SHA256SUMS

find_release() {
  gh api --paginate --slurp "repos/$repo/releases?per_page=100" |
    jq -ce --arg tag "$tag" '
      [.[][] | select(.tag_name == $tag)]
      | if length <= 1 then (.[0] // {})
        else error("Multiple releases have the same version tag") end'
}

check_assets() {
  local name file digest uploaded_digest
  local asset_list
  asset_list=$(gh api --paginate --slurp "repos/$repo/releases/$release_id/assets?per_page=100" | jq -ce 'add // []')
  missing=()
  for file in "${files[@]}"; do
    name=${file#./}
    digest=$(shasum -a 256 "$file" | cut -d ' ' -f 1)
    uploaded_digest=$(jq -er --arg name "$name" '
      [.[] | select(.name == $name)]
      | if length == 0 then "missing"
        elif length == 1 and .[0].state == "uploaded" then (.[0].digest // "unknown")
        else error("Asset is duplicated or its upload is incomplete: " + $name) end
    ' <<< "$asset_list")
    if [[ "$uploaded_digest" == missing ]]; then
      missing+=("$file")
    elif [[ "$uploaded_digest" != "sha256:$digest" ]]; then
      printf 'Checksum mismatch or unavailable for existing asset %s.\n' "$name" >&2
      exit 1
    fi
  done
  if (( $(jq 'length' <<< "$asset_list") + ${#missing[@]} != ${#files[@]} )); then
    echo 'The existing release contains unexpected assets.' >&2
    exit 1
  fi
}

release=$(find_release)
if [[ "$release" == '{}' ]]; then
  flags=(--draft --verify-tag --generate-notes)
  if [[ "$tag" == *-* ]]; then
    flags+=(--prerelease --latest=false)
  fi
  gh release create "$tag" --repo "$repo" "${flags[@]}"
  # GitHub can take a few seconds to include a new draft in its release listing.
  for delay in 0 1 2 4 8; do
    if (( delay )); then sleep "$delay"; fi
    release=$(find_release)
    if [[ "$release" != '{}' ]]; then break; fi
  done
  if [[ "$release" == '{}' ]]; then
    echo 'The new release draft is not visible yet. Retry publication to resume it.' >&2
    exit 1
  fi
fi

release_id=$(jq -er '.id | numbers' <<< "$release")
check_assets
if [[ "$(jq -r '.draft' <<< "$release")" == false ]]; then
  if (( ${#missing[@]} )); then
    echo 'The published release is missing expected assets.' >&2
    exit 1
  fi
  echo "$tag is already published with verified assets."
  exit 0
fi

if (( ${#missing[@]} )); then
  gh release upload "$tag" --repo "$repo" "${missing[@]}"
  check_assets
  if (( ${#missing[@]} )); then
    echo 'The draft is still missing expected assets.' >&2
    exit 1
  fi
fi
gh release edit "$tag" --repo "$repo" --draft=false
