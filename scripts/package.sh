#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -s)-$(uname -m)" != Linux-x86_64 ]]; then
  echo "Build the Linux x64 extension on an x86-64 Linux host." >&2
  exit 1
fi
scripts/fetch.sh
mkdir -p dist
# VS Code exposes this text in the extension details. Keep the two
# original-code licenses distinct from upstream notices.
license_file="$PWD/editors/vscode/LICENSE.txt"
if [[ -e "$license_file" ]]; then
  echo "A generated license file is already present" >&2
  exit 1
fi
stage=$(mktemp -d "$PWD/.blood/package.XXXXXXXX")
trap 'rm -f "$license_file"; rm -rf -- "$stage"' EXIT
{
  printf '%s\n\n' "SPDX-License-Identifier: MIT OR Apache-2.0" \
    "Original code is available under either of the following licenses, at your option."
  cat LICENSE-MIT LICENSE-APACHE
  printf '\n\n'
  cat THIRD-PARTY-NOTICES.md
} > "$license_file"
name=heme-jp-law-linux-x64.vsix
(
  cd editors/vscode
  node_modules/.bin/vsce package --target linux-x64 --out "$stage/$name"
)
# Only replace the last known good artifact once the archive itself passes.
unzip -Z1 "$stage/$name" | node scripts/check-package.cjs
mv "$stage/$name" "dist/$name"
