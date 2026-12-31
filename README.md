# Heme JP Law

[Documentation](https://ameyanagi.github.io/heme-jp-law-lsp/) · [日本語ドキュメント](https://ameyanagi.github.io/heme-jp-law-lsp/ja/) · [日本語ガイド (README)](README.ja.md)

Heme JP Law lets you follow article references between open Japanese statute
drafts. The VS Code extension includes a [Blood](https://github.com/anomalyco/blood)
language server built on [Heme](https://github.com/Ameyanagi/heme-lsp).
It works with local files and unsaved tabs, including in Restricted Mode.

The server receives editor snapshots over standard I/O. It has no filesystem
or network capability. It searches only open drafts and offers no legal
advice, verification of citations, or access to official texts. All
[examples](examples/) are fictional.

**Migrating from Heme Law?** Uninstall `heme-local.heme-law` before installing
`ameyanagi.heme-jp-law` to avoid duplicate results. Your `.jplaw` files and
`jplaw` language associations stay the same.

## Install in VS Code

Build the Linux x64 package on a glibc-based x86-64 Linux host with
[Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26),
Clang 16 or newer, Git, `unzip`, Node.js 24 with npm and desktop VS Code 1.91 or
newer. Run the following from the repository root.

```sh
scripts/package.sh
code --install-extension "$PWD/dist/heme-jp-law-linux-x64.vsix"
code --new-window
```

The build fetches locked dependencies on a cold cache. Once installed, the
extension starts its bundled executable from a fixed directory and works
offline. The language status shows startup progress. If startup fails,
check **Output → Heme JP Law**.

## Try a linked pair

Press **Ctrl+Shift+P** and run **Heme JP Law: Open Example** (Japanese UI
**日本法令の例を開く**). The command opens unsaved copies of
[lantern.jplaw](examples/lantern.jplaw) and [chart.jplaw](examples/chart.jplaw)
with the chart active. Keep both tabs open. Running the command again
returns to the same drafts and preserves unsaved changes.

1. Press **F12** on `第二条` in `「星灯法」第二条` to visit the lantern
   draft. Use **Shift+F12** to see references back to the chart.
2. Hover over `第１２条の２第一項` in the chart to preview `第十二条の二`.
   Press **Ctrl+Shift+O** to browse headings and captions.
3. Type `第` for suggestions or press **Ctrl+Space** after `第１２条の`.
   Each suggestion shows its caption or opening text. Completion keeps the
   heading's spelling and preserves following paragraph and item numbers,
   even in the middle of an existing citation.
4. Add a new line containing `第１２条の２　重複。`. The Problems panel
   links the duplicate to the first heading. Undo the edit to clear it.
5. Open [supplements.jplaw](examples/supplements.jplaw) separately. Expand
   its two `附則` groups in Outline. In the main text, `附則第二条` has one
   destination. Hover over `第一条` in `附則第一条` to see why it has two.
6. Press **Ctrl+T** and type `第２条` or `灯` to find headings in any open
   draft, or press **Shift+Alt+H** on `第十二条の二` to trace incoming and
   outgoing citations across both drafts. See
   [Move around a draft](#move-around-a-draft) for folding, highlights,
   selection and call hierarchy.

Navigation works on a citation or with the caret immediately after it.
If two completed citations touch, the article under the caret takes
precedence. When typing `第一条第` or `第一条第一項第`, you can continue
with an item or paragraph number without an article menu getting in the way.
Close the example tabs before opening additional copies of the same drafts.

## Write a draft

A local `.jplaw` file automatically selects **Japanese statute draft**
(**日本法令草稿**). For a `.txt` file or an unsaved tab, use **Ctrl+K M**
to select the language. The extension sends only `file` and `untitled`
documents in the `jplaw` mode. Other language IDs stay inactive, even
if their text contains Japanese articles. A file ending in `.uslaw` stays
out of the Japanese index even if its mode is changed manually.

VS Code may restore a tab before loading its text. When you focus a local
`.jplaw` draft, the extension asks VS Code to load up to eight other open
`.jplaw` tabs per editor group and workspace folder. The first **F12**,
**Ctrl+T** or Call Hierarchy query can wait up to 300 ms for them, even if
you started with an untitled draft or **Open Example**. The extension skips
hidden paths, backslashes, symbolic links (including linked directories),
nonlocal files and files over 1 MiB. If a target is missing, focus its tab
once. The extension never scans the folder or opens a draft that has no tab.

```text
法令名：星舟法

（星図の用意）
第十二条の二　星図は青色で描く。
２　第一条及び「星灯法」第二条を参照する。
```

- Use one act per draft. An optional `法令名：星舟法` or `法令名: 星舟法`
  on the first nonblank line links open drafts by exact act name. With
  no header, a bare article stays in the same draft. An explicit name
  can point to another open draft from an unnamed excerpt.
- Begin a heading with an article number, whitespace and body text.
  An immediately preceding `（見出し）` line supplies its caption.
  A heading can follow `前文`, `総則` or a numbered item such as `二　灯台`
  directly, even without a final `。` or a blank line.
  ASCII digits, full-width digits and common kanji numerals through `万`
  normalize to positive numbers of up to eight digits. Repeated branches
  keep their identity. `第十三条ノ二` matches `第１３条の２`. A fraction
  such as `の三分の一` stays outside the article number.
- Put names containing punctuation or particles in `「」`. A recognized
  law number between the name and article, as in
  `星舟法（令和八年法律第九十九号）第十二条ノ二`, is skipped.
  The act name selects the draft. The server cannot identify an edition.
- In `星灯法第一条（第三項を除く。）及び第二条` both articles refer to
  星灯法. Lists can include paragraph numbers, nested notes, mixed-width
  punctuation and connectors such as `若しくは` and `まで及び`. A named act
  still applies in `星灯法（第一条）及び第二条` and across lines containing
  a law number, a complete note, a paragraph number or a connector.
  For example, all three lines below form one list under 星灯法. The last
  article stays out of Outline. A blank line ends the list.

  ```text
  星灯法第一条第二項、
  第三項及び
  第三条を参照。
  ```
- `本法`, `この法律` and forms such as `この政令`, `本条例` and `この規則`
  identify the local act. A new name or sentence can end a list. For relative names such as `同法`, hover explains why
  the act cannot be identified. The scanner skips uncertain references
  such as `契約書第一条`, `別紙１の第二条`, `ガイドラインの第一条` and
  `改正前における第一条`. Prefer an explicit act or a clear boundary
  such as `参照：第一条`.

The mode enables word wrap and allows ordinary Japanese text and full-width
spaces in Restricted Mode. Invisible and ambiguous character warnings stay
enabled. Hovers, diagnostics and suggestion details use Japanese regardless
of editor locale. Menus and language status use English or Japanese.

### Supplementary provisions

Start a new sequence with a separate `附則` or `附　則` line. A label in
parentheses and a final `抄` are optional. Inside a block, `第一条` and
`附則第一条` stay in that block. Use `本則第一条` for the main text.

Outside a block, `附則第一条` or `星灯法附則第一条` resolves only when
one matching supplementary heading is open. For
`附則（令和五年法律第一号）第一条` the entire written law number inside
the parentheses must match, even when cited inside a different block.
This includes any month and day or agency name, as in
`令和五年三月三十一日内閣府令第一号`. `第一号` and `第１号` are different labels.
The law number and normalized article number must identify one heading.
Ambiguous matches are excluded from suggestions and navigation.

### Move around a draft

- **Shift+Alt+H** (**Show Call Hierarchy**) on an article heading,
  paragraph-only `附則` header or resolved citation traces incoming citations
  (which articles or paragraph-only `附則` blocks across open drafts cite
  this article) and outgoing citations (which articles this article or
  paragraph-only `附則` cites), grouped by caller under the same resolution
  rules as **F12** and **Shift+F12**. Citations outside any article or `附則`
  (for example, before the first article) appear in **Shift+F12** (Find All
  References) rather than Call Hierarchy incoming calls.
- **F12** returns full article spans (`LocationLink`) where supported so
  peek views show the caption and body while placing the cursor on the
  heading, and falls back to plain locations for simpler editors. Hover
  renders escaped Markdown where supported with a plain-text fallback.
- **Ctrl+T** searches article headings in every open draft. A query can use
  the heading's own spelling, a caption or the number in ASCII, full-width
  or kanji digits, so `12` finds `第十二条`. An act name such as `星図法`
  lists its articles. If the query matches only another spelling or the act
  name, the result shows that text as well. Each result names its act and
  `附則` block in its container and also appends the ASCII normalized number
  (such as `星図法 · 第12条`) when the heading uses kanji or full-width digits,
  so multi-word VS Code queries like `星図法 12`, `12 星図法` and `12の2 星舟法`
  work in either order. Body text is not searched.
- Put the caret on an article number to highlight its heading and citations
  in the current draft. The main text and each `附則` stay separate. Highlights
  follow the same rules as **Shift+F12**, so an ambiguous `附則第一条` or a
  relative name such as `同法` has none, and neither does a missing heading.
- Each article of two or more lines folds together with its `（見出し）` line.
  Each `附則` folds as a block. In VS Code, **Fold All Regions** folds just the
  `附則` blocks. Editors that limit the number of folds get those blocks first.
- **Shift+Alt+Right** grows the selection from a citation to its line,
  article, `附則` block and the whole draft.

### Compare drafts

Hover previews a matching heading or explains which draft to open.
Missing targets are common in excerpts and do not produce warnings.
The diagnostic source is `heme-jp-law`.

| Code | What the Problems panel shows |
| --- | --- |
| `duplicate-heading` | A warning at each repeated article number within the same sequence, with a link to the first heading. |
| `ambiguous-heading` | One informational notice per affected draft, counting distinct shared main-body numbers under the same act name and linking to a matching peer. |

**F12** on a shared main-body heading lists all candidates. **Shift+F12**
groups uses by act and number. Closing a draft removes it from the index.
Related links appear in clients that support diagnostic related information.

The grammar is deliberately limited. Tables of contents, amendment text,
omitted article markers, split notes, unrecognized names, relative references such as
`前条` and ambiguous prose can be missed or misread. Ranges are not
expanded. Suggestions show up to 100 distinct numbers at a time.

## Build and test

`scripts/fetch.sh` verifies the Blood lock, builds `./heme-jp-law-lsp`,
copies the executable and examples into the extension, and installs the
locked npm dependencies. The standalone server speaks LSP over stdio.
Configure other clients to send `languageId: "jplaw"`.

```sh
scripts/fetch.sh
code --extensionDevelopmentPath="$PWD/editors/vscode" examples/*.jplaw
```

Reload the development window after rebuilding. For verification, run
the following from the repository root.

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

The editor tests need GNU `timeout` and desktop VS Code with its CLI.
Set `VSCODE_BIN` to the executable or `bin/code` launcher if needed.
Headless Linux also needs `xvfb-run` and `xauth`. Both runs use temporary
copies and fresh Restricted Mode profiles for the first jump between
restored tabs, activation before focus, group and project isolation, the
example command and saved draft navigation. The Node tests also simulate
delayed file checks, cancellation and tab changes during a request.
`scripts/test-package.sh` builds the VSIX with stray files present and
checks that none entered the archive. The packaged run installs the
VSIX into an isolated directory and checks its files against the build.

### Indexing and benchmarks

[Heme](https://github.com/Ameyanagi/heme-lsp/tree/0e3e014772ca130b6f9fc0da5f8096873f69154b/heme)
negotiates UTF-8, UTF-16 or UTF-32 positions. The [incremental index](src/incremental.blood)
rescans changed lines and their successor, following intervening notes
and list fragments until the incoming act, part, law number, connector
and article endpoint agree. It rebuilds
on changes to the first nonblank line, supplement boundaries or heading
identities. [Conflict tracking](src/diagnostics.blood) refreshes affected
peers when a shared heading moves, changes width or disappears.

The [incremental tests](src/incremental_tests.blood) compare edits with fresh
scans, and differential `check_rebuild` tests verify navigation, outline,
highlights, folding, selection ranges and call hierarchy after edits across
UTF-8, UTF-16 and UTF-32. Protocol matrix and lifecycle scenario tests in
[verify_tests.blood](src/verify_tests.blood) check editor profiles,
encodings and cross-draft transitions. The independent
[four-draft model](src/linked_model_tests.blood) checks the latest published
versions, counts and link ranges after each open, edit or close. A run of
16,384 seeds covers 196,608 events.

Diagnostics are published after each change. The server does not offer
pull diagnostics, because the VS Code client would request them as well
and show each finding twice.

```sh
blood bench --frozen --samples 21 --warmup-ms 250 --min-ms 60
```

The [benchmarks](bench/edits.blood) exercise in-memory LSP edits to
4,801-line drafts with 1,200 articles. Each `_edits` and `_full` pair
compares incremental indexing and a complete rescan for a body edit,
line insertion or removal, or a change alongside a second draft sharing
all 1,200 headings. Timing includes document updates and diagnostics.
Initial indexing, transport and rendering are outside the timer.
[Long-line cases](bench/long_lines.blood) measure a one-character edit
before 1,000, 4,000 or 8,000 rejected references on one line. The index
must still find the explicitly named article at the end.

## Provenance and licensing

The Japanese implementation was split from
[Ameyanagi/heme-law-lsp at 9472fe4](https://github.com/Ameyanagi/heme-law-lsp/commit/9472fe4f9e743ef8ae0452dd7c83e5409f839047).
The project is independently buildable from this repository and its locked
dependencies. Original code is available under the [MIT License](LICENSE-MIT)
or [Apache License 2.0](LICENSE-APACHE) at your option
(`MIT OR Apache-2.0`). See [third-party notices](THIRD-PARTY-NOTICES.md).
