#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Blood needs a local receipt before it can fetch in frozen mode.
mkdir -p .blood
saved=$(mktemp .blood/lock.XXXXXXXX)
trap 'rm -f "$saved"' EXIT
cp package.lock "$saved"
blood pkg fetch
diff -u "$saved" package.lock
blood pkg fetch --frozen
blood build --frozen --release jplawls.main -o heme-jp-law-lsp
install -Dm755 heme-jp-law-lsp editors/vscode/bin/heme-jp-law-lsp
install -Dm644 -t editors/vscode/examples \
  examples/chart.jplaw examples/lantern.jplaw examples/supplements.jplaw
npm ci --prefix editors/vscode --include=dev --no-audit --no-fund --ignore-scripts
