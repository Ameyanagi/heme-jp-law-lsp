#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if (( $# > 1 )) || { (( $# == 1 )) && [[ "$1" != --packaged ]]; }; then
  echo "Usage: scripts/test-vscode.sh [--packaged]" >&2
  exit 2
fi
mkdir -p .blood
profile=$(mktemp -d "$PWD/.blood/editor.XXXXXXXX")
cleanup_profile() {
  # Electron can finish a cache write just after the host exits.
  local status=$?
  if ! rm -rf -- "$profile" 2>/dev/null; then
    rm -rf -- "$profile" || echo "Could not completely remove the test profile." >&2
  fi
  exit "$status"
}
trap cleanup_profile EXIT
export XDG_STATE_HOME="$profile/state" XDG_CACHE_HOME="$profile/cache"
export XDG_CONFIG_HOME="$profile/config" XDG_DATA_HOME="$profile/data"
export MESA_SHADER_CACHE_DISABLE=true
export JPLAWLS_TEST_FILES="$profile/examples"
cp -R examples "$JPLAWLS_TEST_FILES"
cp examples/chart.jplaw "$JPLAWLS_TEST_FILES/notes.txt"
cp examples/lantern.jplaw "$profile/outside.jplaw"
cp examples/lantern.jplaw "$JPLAWLS_TEST_FILES/.hidden.jplaw"
# These are restored tabs, not workspace search results. Only the
# companion in the focused draft's own project and group may load.
mkdir -p "$JPLAWLS_TEST_FILES"/{safe,.private,links} "$profile/neighbor"
printf '法令名：星雲法\n第一条　観測法第二条を参照。\n' >"$JPLAWLS_TEST_FILES/start.jplaw"
printf '法令名：観測法\n第二条　背景の星。\n' >"$JPLAWLS_TEST_FILES/safe/target.jplaw"
printf '法令名：星空法\n第一条　月暦法第二条を参照。\n' >"$profile/neighbor/peer.jplaw"
printf '法令名：月暦法\n第二条　月の暦。\n' >"$profile/neighbor/moon.jplaw"
printf '%s\n' '{"folders":[{"path":"examples"},{"path":"neighbor"}]}' >"$profile/two.code-workspace"
printf '非公開の草稿\n' >"$JPLAWLS_TEST_FILES/.private/hidden.jplaw"
cp "$JPLAWLS_TEST_FILES/.private/hidden.jplaw" "$JPLAWLS_TEST_FILES/visible\\.secret.jplaw"
ln -s ../.private "$JPLAWLS_TEST_FILES/links/alias"
ln -s .private/hidden.jplaw "$JPLAWLS_TEST_FILES/symlink.jplaw"
printf '%*s' 1048577 '' >"$JPLAWLS_TEST_FILES/large.jplaw"
printf '法令名：星舟法\n第一条　月。\n第１条　再掲。\n第一条を参照。\n' >"$JPLAWLS_TEST_FILES/other.uslaw"
cp "$JPLAWLS_TEST_FILES/other.uslaw" "$JPLAWLS_TEST_FILES/switch.txt"
# A manifest-only language lets the tests switch into uslaw without a
# second product. No suffix association, provider or code is installed.
mkdir -p "$profile/extensions/test.other-language-0.0.0"
cat >"$profile/extensions/test.other-language-0.0.0/package.json" <<'JSON'
{
  "name": "other-language",
  "publisher": "test",
  "version": "0.0.0",
  "engines": { "vscode": "^1.91.0" },
  "contributes": { "languages": [{ "id": "uslaw" }] }
}
JSON
# A terminal launched by VS Code inherits CLI hooks. Keep this test in its
# own profile, and run the Electron executable so Xvfb lives until exit.
unset ELECTRON_RUN_AS_NODE VSCODE_IPC_HOOK_CLI VSCODE_PORTABLE
if ! editor=$(command -v -- "${VSCODE_BIN:-code}"); then
  echo "VS Code not found. Set VSCODE_BIN to the Linux executable or its bin/code launcher." >&2
  exit 1
fi
editor=$(readlink -f -- "$editor")
if [[ "$editor" == */bin/code && -x "${editor%/bin/code}/code" ]]; then
  editor="${editor%/bin/code}/code"
fi
mkdir -p "$profile/user/User"
cat >"$profile/user-settings.json" <<'JSON'
{
  "chat.disableAIFeatures": true,
  "extensions.autoCheckUpdates": false,
  "extensions.autoUpdate": "off",
  "update.mode": "none",
  "telemetry.telemetryLevel": "off"
}
JSON
cp "$profile/user-settings.json" "$profile/user/User/settings.json"
extension="$PWD/editors/vscode"
driver="$extension"
if [[ "${1:-}" == --packaged ]]; then
  # Only the test driver is a development extension. Install the actual
  # VSIX separately so Restricted Mode remains enabled for the server.
  package="$PWD/dist/heme-jp-law-linux-x64.vsix"
  if [[ ! -f "$package" ]]; then
    echo "Missing $package. Run scripts/package.sh first." >&2
    exit 1
  fi
  driver="$profile/driver"
  mkdir -p "$driver"
  cat > "$driver/package.json" <<'EOF'
{
  "name": "heme-jp-law-test-host",
  "publisher": "test",
  "version": "0.0.0",
  "engines": { "vscode": "^1.91.0" }
}
EOF
  cli=$editor
  if [[ -x "$(dirname "$editor")/bin/code" ]]; then cli="$(dirname "$editor")/bin/code"; fi
  timeout 60s "${VSCODE_CLI:-$cli}" --user-data-dir="$profile/user" --extensions-dir="$profile/extensions" \
    --disable-telemetry --install-extension "$package" </dev/null
  installed=("$profile"/extensions/ameyanagi.heme-jp-law-*)
  test "${#installed[@]}" -eq 1
  extension="${installed[0]}"
  grep -Fq 'MIT OR Apache-2.0' "$extension/LICENSE.txt"
  test ! -e "$extension/test.cjs"
  test ! -e "$extension/node_modules/@vscode/vsce"
  for file in extension.cjs tabs.cjs jplaw-language-configuration.json package.nls{,.ja}.json; do
    cmp "editors/vscode/$file" "$extension/$file"
  done
  test -x "$extension/bin/heme-jp-law-lsp"
  cmp heme-jp-law-lsp "$extension/bin/heme-jp-law-lsp"
  for example in examples/*.jplaw; do cmp "$example" "$extension/$example"; done
fi
export JPLAWLS_TEST_EXTENSION="$extension"
display=()
if [[ -z "${DISPLAY:-}" && "$OSTYPE" == linux* ]]; then
  display=(xvfb-run -a)
fi
# Separate user data prevents a restored tab from activating the language
# client before we test each cold start.
for suite in restored untitled command api examples drafts; do
  export JPLAWLS_SUITE="$suite"
  user="$profile/$suite"
  mkdir -p "$user/User"
  cp "$profile/user-settings.json" "$user/User/settings.json"
  launch=("$JPLAWLS_TEST_FILES")
  if [[ "$suite" == restored ]]; then
    # No test code opens or focuses the background tab before the first
    # jump. Other tabs must stay unloaded even with the same draft text.
    launch+=(--goto "$JPLAWLS_TEST_FILES/chart.jplaw:9:14" "$profile/outside.jplaw:4:8"
      "$JPLAWLS_TEST_FILES/other.uslaw:1:1" "$JPLAWLS_TEST_FILES/.hidden.jplaw:4:8"
      "$JPLAWLS_TEST_FILES/.private/hidden.jplaw:1:1" "$JPLAWLS_TEST_FILES/visible\\.secret.jplaw:1:1"
      "$JPLAWLS_TEST_FILES/links/alias/hidden.jplaw:1:1" "$JPLAWLS_TEST_FILES/symlink.jplaw:1:1"
      "$JPLAWLS_TEST_FILES/large.jplaw:1:1" "$JPLAWLS_TEST_FILES/lantern.jplaw:4:8")
  elif [[ "$suite" == untitled || "$suite" == command || "$suite" == api ]]; then
    launch=("$profile/two.code-workspace" --goto "$JPLAWLS_TEST_FILES/notes.txt:1:1"
      "$JPLAWLS_TEST_FILES/start.jplaw:2:8" "$JPLAWLS_TEST_FILES/safe/target.jplaw:2:1"
      "$profile/neighbor/peer.jplaw:2:8" "$profile/neighbor/moon.jplaw:2:1")
    if [[ "$suite" == api ]]; then
      for i in {1..8}; do
        extra="$JPLAWLS_TEST_FILES/safe/extra-$i.jplaw"
        printf '第一条　予備の草稿。\n' >"$extra"
        launch+=("$extra:1:1")
      done
    fi
  fi
  if ! timeout 90s "${display[@]}" "$editor" \
    --user-data-dir="$user" --extensions-dir="$profile/extensions" \
    --disable-telemetry --disable-updates --disable-gpu --skip-welcome --skip-release-notes \
    --extensionDevelopmentPath="$driver" \
    --extensionTestsPath="$PWD/editors/vscode/test.cjs" \
    "${launch[@]}" </dev/null >"$profile/test.log" 2>&1; then
    tail -80 "$profile/test.log" >&2
    exit 1
  fi
  grep 'Heme JP Law passed' "$profile/test.log" || {
    echo "VS Code exited without the $suite result. Check VSCODE_BIN ($editor)." >&2
    exit 1
  }
  cmp "$profile/user-settings.json" "$user/User/settings.json"
done
