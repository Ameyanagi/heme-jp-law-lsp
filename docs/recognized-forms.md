# Recognized forms

Heme JP Law uses a focused, deterministic scanner designed for Japanese statute drafts. Understanding what the scanner recognizes—and deliberately skips—helps you structure drafts so cross-references resolve cleanly.

## Act headers and scope

Write one statute per draft. An optional header on the **first nonblank line** links open drafts that share the exact same act name:

```jplaw
法令名：星舟法

（星図の用意）
第十二条の二　星図は青色で描く。
２　第一条及び「星灯法」第二条を参照する。
```

- Both full-width `法令名：星舟法` and ASCII `法令名: 星舟法` are accepted.
- Without a `法令名` header, bare citations stay scoped to the current draft.
- An unnamed excerpt can still cite another open draft by naming that act explicitly (for example, `「星灯法」第二条`).

## Headings and captions

Begin an article heading with an article number, whitespace, and body text:

- An immediately preceding `（見出し）` line provides the heading's caption for hover, Outline, completion descriptions, workspace symbol search, and folding.
- A heading can follow `前文`, `総則`, or a numbered item such as `二　灯台` directly without requiring a trailing `。` or a blank line.
- ASCII digits (`12`), full-width digits (`１２`), and common kanji numerals through `万` normalize to positive integers of up to **eight digits**.
- Branch numbers preserve their full identity (`第十二条の二`, `第十三条ノ二`, `第１３条の２` normalize cleanly and match across spellings).
- Fractions such as `の三分の一` stay outside the article number and are never misread as branches.

## Naming other acts and law numbers

When referencing another open draft, write the act name immediately before the article number:

- Enclose act names containing particles or punctuation in corner brackets `「」`, such as `「星灯法」第二条`.
- A recognized law number in parentheses between the act name and the article number—such as `星舟法（令和八年法律第九十九号）第十二条ノ二`—is skipped when selecting the target act. The act name picks the open draft; the server does not distinguish statutory editions or amendment dates for main-body citations.

## Lists and wrapped lines

A named act carries forward across an article list, including paragraph numbers, nested parenthetical notes, mixed-width punctuation, and connectors such as `及び`, `若しくは`, and `まで及び`:

- In `星灯法第一条（第三項を除く。）及び第二条`, both `第一条` and `第二条` refer to `星灯法`.
- Parenthesized articles keep the enclosing act, as in `星灯法（第一条）及び第二条`.
- Lists can span multiple lines across a law number, a complete parenthetical note, a paragraph number, or a connector. A blank line always ends the list.

```jplaw
星灯法第一条第二項、
第三項及び
第三条を参照。
```

In this three-line list, `第三条` resolves to `星灯法` and is not mistaken for a heading in Outline.

## Local, relative, and skipped references

| Form | Behavior |
| --- | --- |
| `本法`, `この法律`, `この政令`, `本条例`, `この規則` | Refers to the current draft's act. |
| `同法` and other relative act names | Skipped for navigation and highlights; hover explains that the target act cannot be identified automatically and suggests naming the act explicitly. |
| `契約書第一条`, `別紙１の第二条`, `ガイドラインの第一条`, `改正前における第一条` | Deliberately skipped as uncertain prose references. Prefer an explicit act name or a clear boundary such as `参照：第一条`. |

A new act name or a new sentence can end a carried-over list.

## Supplementary provisions (`附則`)

Start a new numbering sequence with a standalone `附則` or `附　則` line. An optional parenthesized label (such as a law number) and trailing `抄` are supported:

```jplaw
附　則
第一条　最初の観測を記録する。
第二条　試験用の地図を配る。
第一条を参照する。

附 則　（令和九年法律第九十八号）　抄
第一条　二回目の観測を記録する。
附則第１条を参照する。
```

Resolution rules for supplementary provisions:

- **Inside a `附則` block**: bare `第一条` and `附則第一条` stay inside that block. Write `本則第一条` to refer back to the main body.
- **Outside a `附則` block**: `附則第一条` or `星灯法附則第一条` resolves only when **exactly one** matching supplementary heading is open.
- **Dated `附則` citations**: in `附則（令和五年法律第一号）第一条`, the entire written law number inside parentheses must match verbatim—even when cited from inside another `附則` block. Month, day, and agency names (such as `令和五年三月三十一日内閣府令第一号`) are part of the match, and `第一号` and `第１号` are treated as distinct labels.
- **Ambiguous supplements**: when a law number and normalized article number match more than one supplementary heading, navigation, highlights, and completion omit the ambiguous target rather than guessing. Hover explains how many matching headings exist.

## Intentional grammar limits

The scanner is intentionally conservative so it stays fast and predictable on real drafts:

- Tables of contents, amendment text, omitted article markers, split multi-line notes, unrecognized act names, relative references such as `前条`, and ambiguous prose can be missed or misread.
- Article ranges (such as `第一条から第五条まで`) are not expanded into intermediate articles.
- Completion returns at most **100** distinct article numbers per request.
- The server inspects only open drafts and never provides legal advice, citation verification, or access to official statutory texts.
