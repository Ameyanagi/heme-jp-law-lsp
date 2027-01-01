# Getting started

Heme JP Law lets you follow article references across open Japanese statute drafts (`.jplaw`) in VS Code. The extension bundles a [Blood](https://github.com/anomalyco/blood) language server built on [Heme](https://ameyanagi.github.io/heme-lsp/), works with local files and unsaved tabs, and runs in Restricted Mode without filesystem or network access.

> Prefer Japanese? Read the [日本語ガイド](ja.md).

## Install in VS Code

Build the Linux x64 package on a glibc-based x86-64 Linux host with [Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30), Clang 16 or newer, Git, `unzip`, Node.js 24 with npm, and desktop VS Code 1.91 or newer. Run these commands from the repository root:

```sh
scripts/package.sh
code --install-extension "$PWD/dist/heme-jp-law-linux-x64.vsix"
code --new-window
```

The build fetches locked dependencies on a cold cache. Once installed, the extension launches its bundled executable from a fixed directory and works completely offline.

The language status item (`{}` in the status bar) reports whether Heme JP Law is starting, active, or stopped. If startup fails, open **Output → Heme JP Law** to inspect the log.

**Migrating from Heme Law?** Uninstall `heme-local.heme-law` before installing `ameyanagi.heme-jp-law` so diagnostics, navigation results, and completions do not appear twice. Existing `.jplaw` files and `jplaw` language associations stay the same.

## Try the linked examples

All [examples](../examples/) are fictional. Press **Ctrl+Shift+P** and run **Heme JP Law: Open Example** (in Japanese UI: **日本法令の例を開く**). The command opens unsaved copies of [lantern.jplaw](../examples/lantern.jplaw) and [chart.jplaw](../examples/chart.jplaw) with the chart draft active.

Keep both tabs open so cross-draft references resolve. Running the command again returns to the same example tabs and preserves unsaved changes.

![The hover in chart.jplaw identifies 星灯法 第二条 and its heading 灯火 in the other open draft.](screenshots/jp-law-hover.png)

Try these six steps on the open examples:

1. **Jump across drafts** — Place the caret on `第二条` in `「星灯法」第二条` on line 9 of `chart.jplaw` and press **F12** to jump to `lantern.jplaw`. Press **Shift+F12** there to list references back to `chart.jplaw`.
2. **Hover and outline** — Hover over `第１２条の２第一項` in `chart.jplaw` to preview `第十二条の二` and its caption `（星図の用意）`. Press **Ctrl+Shift+O** to browse headings and captions.
3. **Complete article numbers** — Type `第` for suggestions, or press **Ctrl+Space** after `第１２条の`. Each suggestion shows its caption or opening text directly in the menu. Accepting a suggestion keeps the heading's spelling and preserves trailing paragraph and item numbers, even in the middle of an existing citation.
4. **Check duplicate headings** — Add a new line containing `第１２条の２　重複。`. The Problems panel reports a `duplicate-heading` warning with a link to the first heading. Undo the edit to clear it.
5. **Explore supplementary provisions** — Open [supplements.jplaw](../examples/supplements.jplaw) separately and expand its two `附則` groups in Outline. In the main text, `附則第二条` resolves uniquely; hover over `第一条` in `附則第一条` to see why two candidates prevent an automatic jump.
6. **Search headings and trace callers** — Press **Ctrl+T** and type `第２条`, `12 星舟法`, or `灯` to search headings across all open drafts. Press **Shift+Alt+H** on `第十二条の二` to trace incoming and outgoing citations across both drafts.

Navigation works when the caret is inside a citation or immediately after it. If two completed citations touch, the article under the caret takes precedence. When typing `第一条第` or `第一条第一項第`, article suggestions stay out of the way so you can continue typing a paragraph or item number.

Close the example tabs before opening additional copies of the same drafts to avoid duplicate headings under the same act name.

## File modes and companion tabs

A local `.jplaw` file automatically selects **Japanese statute draft** (**日本法令草稿**). For a `.txt` file or an unsaved tab, press **Ctrl+K M** and choose `jplaw`.

- The extension sends only `file` and `untitled` documents whose language ID is `jplaw`. Other language modes remain inactive even if they contain Japanese article text.
- Any file ending in `.uslaw` is excluded from the Japanese index even if its language mode is switched to `jplaw` manually.
- The `jplaw` mode enables word wrap and allows ordinary Japanese text and full-width spaces (`\u3000`) in Restricted Mode, while keeping invisible and ambiguous Unicode character warnings active.

### Restoring companion tabs

VS Code can restore editor tabs from a previous session before loading their document text into memory. When you focus a local `.jplaw` draft, the extension asks VS Code to load up to **eight** other open `.jplaw` tabs in the same editor group and workspace folder. A file opened outside every workspace folder does not trigger this.

The first **F12**, **Shift+F12**, hover, completion, **Ctrl+T**, or **Shift+Alt+H** request can wait up to **300 ms** for those companion tabs to materialize—even if you started in an untitled draft or **Open Example**.

For safety and predictability, companion-tab loading strictly skips:

- Hidden files and folders inside the workspace folder (any name starting with `.`)
- Paths containing backslashes
- Symbolic links, including files inside symlinked directories
- Nonlocal or virtual files
- Files larger than **1 MiB**

If a target draft is still not loaded, focus its tab once. The extension never scans the workspace directory and never opens a file that does not already have a tab.

## Next steps

- Learn the exact syntax rules in [Recognized forms](recognized-forms.md).
- Explore all LSP features in [Editor features](features.md).
- Inspect the offline capability model, standalone stdio protocol, and verification suite in [Protocol & architecture](protocol.md).
