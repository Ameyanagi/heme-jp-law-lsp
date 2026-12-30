# Heme JP Law

Navigate Japanese statute drafts in local files and unsaved tabs.
The extension bundles a Linux x64 language server and works offline in
Restricted Mode. It offers no legal advice or verification of legislation.

**Migrating from Heme Law?** Uninstall `heme-local.heme-law` first to avoid
duplicate providers. Keep your `.jplaw` files and existing `jplaw` associations.

## Try two linked drafts

1. Press **Ctrl+Shift+P** and run **Heme JP Law: Open Example**. Keep both
   unsaved tabs open. They contain fictional text. Running the command
   again preserves edits to those tabs.
2. Press **F12** on `第二条` in `「星灯法」第二条` to jump to the other draft.
   Use **Shift+F12** there to find references.
3. Hover over `第１２条の２第一項` to preview `第十二条の二`. Press
   **Ctrl+Shift+O** for the outline or type `第` for suggestions.

Open a `.jplaw` file, or press **Ctrl+K M** and choose **Japanese statute
draft** for a local text file or an unsaved tab. Put `法令名：星舟法` on the
first nonblank line to link drafts by exact act name. Without a header,
unqualified citations stay in the current draft.

When you focus a local `.jplaw` draft, the first **F12** can wait up to
300 ms for up to eight other open `.jplaw` tabs in the same editor group
and workspace folder. The extension skips hidden paths, backslashes,
symbolic links (including linked directories), nonlocal files and files
over 1 MiB. If a target is missing, focus its tab once. Unopened files
stay closed.

Each standalone `附則` starts a new sequence. A dated citation needs the
exact written law number and a unique matching article. Duplicate headings
within a sequence get warnings. If two drafts of the same act share
main-body numbers, the Problems panel links their headings.

The server analyzes only open drafts. Check **Output → Heme JP Law** if
startup fails. See the [project guide](https://github.com/Ameyanagi/heme-jp-law-lsp#readme)
for the grammar and limitations.

## 日本語で使う

旧版の Heme Law（`heme-local.heme-law`）をお使いの場合は、候補や診断の
重複を避けるため、先に旧版をアンインストールしてください。既存の
`.jplaw` ファイルと `jplaw` の関連付けはそのまま使えます。

1. **Ctrl+Shift+P** で **Heme JP Law: 日本法令の例を開く** を実行します。
   架空の草稿が未保存のタブで二つ開きます。両方とも開いたままにします。
   再実行しても開いているタブの編集内容はそのまま残ります。
2. `「星灯法」第二条` の `第二条` で **F12** を押すと、もう一方の草稿に
   移動します。移動先で **Shift+F12** を押すと参照元を確認できます。
3. `第１２条の２第一項` にポインターを合わせると `第十二条の二` の
   見出しが表示されます。**Ctrl+Shift+O** でアウトラインを開き、
   `第` を入力すると補完候補を確認できます。

`.jplaw` ファイルを開くか、テキストファイルや未保存のタブで **Ctrl+K M**
を押して **日本法令草稿**（Japanese statute draft）を選びます。
最初の空行でない行に `法令名：星舟法` のように書くと、法令名が完全に一致する
草稿間で移動できます。法令名を省略した場合、条番号だけの参照は同じ草稿に限ります。

ローカルの `.jplaw` 草稿を選ぶと、同じエディターグループとワークスペースフォルダーで
既に開いている別の `.jplaw` タブを最大八つまで読み込みます。最初の **F12** で最大
300 ミリ秒待ちます。隠しファイルや隠しフォルダー、パスにバックスラッシュを含むもの、
シンボリックリンクやその配下、リモートのファイル、1 MiB を超えるファイルは除外します。
移動できないときは参照先のタブを一度選んでください。開いていない草稿は読み込みません。

独立した `附則` 行ごとに条番号を数え直します。法令番号を指定した参照では、
番号の表記が一致し、該当する条文が一つに絞れる場合だけ移動できます。
同一区分内の重複は警告になり、同名の草稿間で本則の条番号が重複すると
「問題」パネルに相手の草稿へのリンクが表示されます。

制限モードでも、開いている草稿だけを端末内で解析します。法令の取得や
効力の確認、法律相談は行いません。起動できない場合は「出力」の
**Heme JP Law** をご確認ください。[日本語ガイド](https://github.com/Ameyanagi/heme-jp-law-lsp/blob/main/README.ja.md)
に詳しい書式と制限をまとめています。
