# Protocol and architecture

Heme JP Law is a standalone [Blood](https://github.com/anomalyco/blood) language server built on [Heme](https://ameyanagi.github.io/heme-lsp/) (`0e3e0147`). This page covers the standalone LSP interface, the offline `[.Stdio]` capability model, incremental indexing, verification, and benchmarks.

## Standalone stdio server

`scripts/fetch.sh` verifies `package.lock`, compiles `./heme-jp-law-lsp`, copies the binary and fictional examples into `editors/vscode/`, and installs the locked VS Code client dependencies:

```sh
scripts/fetch.sh
code --extensionDevelopmentPath="$PWD/editors/vscode" examples/*.jplaw
```

The compiled executable `./heme-jp-law-lsp` speaks the Language Server Protocol directly over standard I/O with no editor-specific coupling:

- Configure non-VS Code LSP clients to start `./heme-jp-law-lsp` over stdio and send `languageId: "jplaw"`.
- The server registers only `language_ids: ["jplaw"]` via `heme.Server.checked`, validating handler wiring at startup before serving any request.
- Heme negotiates **UTF-8**, **UTF-16**, or **UTF-32** position encodings with the client automatically so surrogate pairs and emoji (such as `🪐` in `chart.jplaw`) never shift offsets.
- Both the VS Code middleware and the server itself exclude `.uslaw` URIs so US statute drafts never enter the Japanese index even if manually switched to `jplaw`.

## Offline `[.Stdio]` capability model

In [package.blood](../package.blood), the runtime package declares `caps: [.Stdio]` and its `heme` dependency declares `caps: [.Stdio]`:

- The language server has **no filesystem capability** and **no network capability**.
- It analyzes exclusively the in-memory document snapshots sent by the editor over stdin and replies over stdout.
- Because the server never touches disk or the network, the VS Code extension declares `untrustedWorkspaces.supported: true` and works in **Restricted Mode**.
- Companion-tab restoration lives in the VS Code extension (`editors/vscode/tabs.cjs`) with strict guards (open tabs only, same editor group and workspace folder, max 8 tabs, 300 ms budget, 1 MiB file cap, no hidden paths, no symlinks).

## Push-only diagnostics

Diagnostics (`duplicate-heading` and `ambiguous-heading`, source `heme-jp-law`) are published proactively via `textDocument/publishDiagnostics` after every open, edit, or close.

The server intentionally does **not** advertise LSP pull diagnostics (`textDocument/diagnostic`), because `vscode-languageclient` requests pull diagnostics in addition to displaying pushed ones, which would cause every warning to appear twice in VS Code's Problems panel.

## Incremental indexing

The [incremental index](../src/incremental.blood) avoids full-document rescans on ordinary edits:

- On an edit, it rescans the changed lines and their successor, walking forward through intervening notes and wrapped list fragments until the incoming act, part, law number, connector, and article endpoint agree with the cached outline.
- Changes that alter global structure—such as the first nonblank line (`法令名`), `附則` boundaries, or heading identities—trigger a clean rebuild of that draft's outline.
- [Conflict tracking](../src/diagnostics.blood) refreshes affected peer drafts whenever a shared main-body heading moves, changes width, or disappears.

## Verification and benchmarks

Every part of the server, extension, and VSIX package has automated checks. Run the full verification suite from the repository root:

```sh
blood check --frozen
blood lint --frozen
blood test --frozen
blood test --frozen --engine vm
blood test --frozen --engine native
blood test --frozen --release
blood test --frozen --asan
blood test --frozen --ubsan
blood test --frozen -k 'Partial citations' -k 'Completion ranges' -k 'Incremental indices' -k 'Wrapped query' --fuzz 256
blood test --frozen --engine native -k 'Four drafts' -k 'Incremental indices' -k 'Wrapped query' --seeds 16384
shellcheck scripts/*.sh
actionlint
node --test scripts/tabs.test.cjs
scripts/test-vscode.sh
scripts/test-package.sh
scripts/test-vscode.sh --packaged
```

Key verification layers:

- **Differential incremental tests** ([incremental_tests.blood](../src/incremental_tests.blood)): Compare incremental edits against fresh scans, and verify navigation, outline, highlights, folding, selection ranges, and call hierarchy after edits across UTF-8, UTF-16, and UTF-32.
- **Protocol matrix & lifecycle tests** ([verify_tests.blood](../src/verify_tests.blood)): Exercise editor capability profiles, encodings, and cross-draft transitions via `heme_verify`.
- **Independent four-draft model** ([linked_model_tests.blood](../src/linked_model_tests.blood)): Checks published diagnostic versions, counts, and related link ranges after every open, edit, or close. A 16,384-seed run exercises 196,608 events.
- **VSIX & VS Code E2E tests** ([test-package.sh](../scripts/test-package.sh), [test-vscode.sh](../scripts/test-vscode.sh)): Verify that stray files cannot enter the VSIX archive, check every packaged dependency and license, and run isolated Restricted Mode VS Code sessions on both the source and installed VSIX extensions.

### Benchmarks

```sh
blood bench --frozen --samples 21 --warmup-ms 250 --min-ms 60
```

- [bench/edits.blood](../bench/edits.blood) exercises in-memory LSP edits on 4,801-line drafts with 1,200 articles, comparing incremental updates (`_edits`) against complete rescans (`_full`) for body edits, line insertions/removals, and edits alongside a peer draft sharing all 1,200 headings.
- [bench/long_lines.blood](../bench/long_lines.blood) measures single-character edits before 1,000, 4,000, or 8,000 rejected references on one line while still resolving an explicitly named article at the end.

## Heme ecosystem

Heme JP Law is part of the [Heme](https://ameyanagi.github.io/heme-lsp/) language server family:

| Guides | Source | Focus |
| --- | --- | --- |
| [Heme](https://ameyanagi.github.io/heme-lsp/) | [GitHub](https://github.com/Ameyanagi/heme-lsp) | Blood LSP framework, incremental document model, and verification harness. |
| [Heme US Law](https://ameyanagi.github.io/heme-us-law-lsp/) | [GitHub](https://github.com/Ameyanagi/heme-us-law-lsp) | Cross-draft navigation for US statutory drafts (`.uslaw`). |
| [Heme US Patent](https://ameyanagi.github.io/heme-us-patent-lsp/) | [GitHub](https://github.com/Ameyanagi/heme-us-patent-lsp) | Claim dependency checks, Quick Fixes, and navigation for US patent claims (`.uspat`). |
| [Heme JP Patent](https://ameyanagi.github.io/heme-jp-patent-lsp/) | [GitHub](https://github.com/Ameyanagi/heme-jp-patent-lsp) | Claim reference checks, completion, and navigation for Japanese patent claims (`.jppat`). |

## Provenance and licensing

The Japanese statute implementation was split from [Ameyanagi/heme-law-lsp at 9472fe4](https://github.com/Ameyanagi/heme-law-lsp/commit/9472fe4f9e743ef8ae0452dd7c83e5409f839047). The repository builds independently from its locked dependencies.

Original code is dual-licensed under the [MIT License](../LICENSE-MIT) or [Apache License 2.0](../LICENSE-APACHE) at your option (`MIT OR Apache-2.0`). See [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md) for upstream notices.
