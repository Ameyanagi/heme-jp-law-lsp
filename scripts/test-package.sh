#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Leave any other files in the caller's build directories untouched.
mkdir -p editors/vscode/{bin,examples}
traps=()
trap 'rm -f -- "${traps[@]}"' EXIT
for pattern in bin/stray.XXXXXXXX examples/stray.XXXXXXXX.uslaw examples/stray.XXXXXXXX.jplaw; do
  traps+=("$(mktemp "editors/vscode/$pattern")")
done
scripts/package.sh
files=$(unzip -Z1 dist/heme-jp-law-linux-x64.vsix)
for file in "${traps[@]}"; do
  if grep -Fq "${file##*/}" <<<"$files"; then
    echo "Unexpected test file packaged: $file" >&2
    exit 1
  fi
done
echo 'Heme JP Law VSIX excluded all stray binaries and examples'
