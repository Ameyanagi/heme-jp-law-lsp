# Editor features

Heme JP Law provides navigation, hierarchy, symbol search, highlights, folding, selection expansion, hover, completion, outline, and conflict diagnostics across open `jplaw` drafts.

## Feature summary

| Feature | Shortcut (VS Code) | Behavior |
| --- | --- | --- |
| Go to Definition | **F12** | Jumps across open drafts using full article `LocationLink` spans (with plain `Location` fallback). |
| Find All References | **Shift+F12** | Lists citations and headings across open drafts matching the resolved act, part, and article number. |
| Call Hierarchy | **Shift+Alt+H** | Traces cross-statute incoming and outgoing citations for articles and paragraph-only `附則` blocks. |
| Workspace Symbols | **Ctrl+T** | Searches headings across open drafts by kanji, full-width, ASCII digits, caption, or act name. |
| Document Highlights | Caret placement | Highlights the heading (`Write`) and citations (`Read`) in the current draft. |
| Folding Ranges | Editor fold controls | Folds multi-line articles with their `（見出し）` caption and folds `附則` blocks as regions. |
| Selection Ranges | **Shift+Alt+Right** | Expands selection from citation → line → article → `附則` block → entire draft. |
| Hover | Pointer hover | Previews target heading and caption in escaped Markdown (with plain-text fallback). |
| Completion | Type `第` / **Ctrl+Space** | Suggests up to 100 distinct article numbers with captions shown in `label_details`. |
| Document Outline | **Ctrl+Shift+O** | Shows main-body headings and nested `附則` groups under `日本法令条文`. |
| Diagnostics | Problems panel | Reports `duplicate-heading` and `ambiguous-heading` under source `heme-jp-law`. |

## Navigation and `LocationLink`

Press **F12** on any resolved citation or article heading (or with the caret immediately after it):

- Where the editor supports `LocationLink`, the server returns the **full article span** (including its preceding `（見出し）` caption and body lines, excluding trailing blank lines) as `targetRange`, places the cursor on the heading number (`targetSelectionRange`), and highlights the cited number as `originSelectionRange`.
- Simpler editors that do not advertise `LocationLink` automatically receive plain `Location` results from Heme.
- On a shared main-body heading that appears in multiple open drafts with the same act name, **F12** lists every candidate.

Press **Shift+F12** to find all references grouped by resolved act, part (`本則` vs specific `附則`), and normalized article number. Closing a draft removes its entries from the index immediately.

## Cross-statute Call Hierarchy

Press **Shift+Alt+H** (**Show Call Hierarchy**) on an article heading, a paragraph-only `附則` header, or any resolved citation:

- **Incoming calls** list every article—and every paragraph-only `附則` block—across all open drafts that cites the target article, grouped by caller with exact citation ranges.
- **Outgoing calls** list every resolved target article cited inside the selected article or paragraph-only `附則` block, grouped by callee.
- A paragraph-only `附則` header has outgoing calls only, because it has no article number to cite.
- Call Hierarchy applies the exact same resolution rules as **F12** and **Shift+F12**, including dated and unique `附則` targets.
- Citations outside any article or paragraph-only `附則` (such as a preamble before the first article) appear in **Shift+F12** rather than Call Hierarchy incoming calls.
- Each hierarchy item carries a document content hash so stale or tampered client items after edits safely return empty results instead of mismatched ranges.

## Workspace Symbols (`Ctrl+T`)

Press **Ctrl+T** to search article headings in every open draft:

- Match by the heading's written spelling, its `（見出し）` caption, its act name, or its normalized number in **ASCII**, **full-width**, or **kanji** digits (`12` finds `第十二条`, and `第２条` finds `第二条`).
- When a query matches only an alternate numeral spelling or the act name, the server includes that matched text in the symbol name so editor-side filtering keeps the result visible.
- Each result sets its container to the act name and `附則` block, and appends the ASCII normalized number (such as `星図法 · 第12条`) whenever the heading uses kanji or full-width digits. Because VS Code splits `Ctrl+T` queries on spaces and filters later words against `name` or `containerName`, multi-word queries like `星図法 12`, `12 星図法`, and `12の2 星舟法` work in either order.
- Body text is intentionally excluded from Workspace Symbols so broad prose matches do not flood the picker.

## Document Highlights

Place the caret on a resolved article number to highlight its heading (`Write`) and citations (`Read`) in the **current draft**:

- Main-body (`本則`) and each `附則` block stay separate.
- Highlights follow the same resolution rules as **Shift+F12**, so an ambiguous `附則第一条`, a relative name such as `同法`, or a citation with no open heading produces no highlights.
- When the heading lives in another open draft, citations to that target within the current draft are still highlighted together.

## Folding and Selection Ranges

- **Folding**: Every article spanning two or more lines folds together with its preceding `（見出し）` line. Where the editor supports `collapsedText`, captioned articles display `${heading}…` (for example, `第十二条の二…`) when folded.
- **Supplement regions**: Each `附則` block folds as a `.Region` folding range. In VS Code, **Fold All Regions** collapses just the `附則` blocks. Editors that enforce a folding range limit receive `附則` blocks first, followed by articles in document order.
- **Selection expansion**: Press **Shift+Alt+Right** repeatedly to expand from the citation under the caret → line → enclosing article (including caption) → enclosing `附則` block → entire draft.

## Hover and Completion

### Escaped Markdown hover

Hover previews the matching heading (`この草稿` or `別の草稿`, act name, `附則` label, article number, and caption or opening text):

- Draft text is escaped for Markdown metacharacters before rendering so punctuation or symbols inside untrusted drafts always appear literally.
- Clients that prefer plain text receive an unescaped plain-text representation automatically.
- Missing targets are normal in partial excerpts and never generate diagnostic warnings; instead, hover explains why the target did not resolve (for example, which `法令名：…` draft to open, why `同法` cannot be resolved automatically, or how many ambiguous `附則` headings exist).

### Completion with `label_details`

Typing `第` triggers suggestions automatically, or press **Ctrl+Space** after a partial article number such as `第１２条の`:

- Suggestions return `is_incomplete: true` so the editor refreshes equivalents like `第１２` → `第十二` as you type.
- Each item populates `label_details.description` (and `detail`) with the heading's caption or opening excerpt, visible right inside the completion list even for unfocused items.
- Accepting a completion replaces only the article identifier, preserving trailing paragraph/item numbers (like `第一項`) and surrounding prose.
- Typing `第一条第` or `第一条第一項第` suppresses article completions so you can continue entering a paragraph or item number without IME interference.
- Ambiguous supplementary headings are omitted from suggestions. Up to **100** distinct article numbers are suggested at once.

## Outline and Diagnostics

- **Outline (`Ctrl+Shift+O`)**: Lists main-body headings at the top level and nests each `附則` block as a collapsible namespace group (`日本法令条文`).
- **Diagnostics (`heme-jp-law`)**: Published after every document change (push-only).

| Code | Severity | Meaning |
| --- | --- | --- |
| `duplicate-heading` | Warning | Reported on each repeated article number within the same sequence (main body or the same `附則` block), with a related link back to the first heading. |
| `ambiguous-heading` | Information | One notice per affected draft when multiple open drafts share the same act name and overlapping main-body article numbers, reporting the count of shared numbers and linking to a matching peer. |

Hovers, diagnostics, and suggestion details use Japanese regardless of editor locale. Extension commands, menus, and language status adapt to English or Japanese.
