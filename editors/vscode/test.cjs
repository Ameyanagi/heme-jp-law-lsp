const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const vscode = require('vscode')

async function open(file, language) {
  const doc = await vscode.workspace.openTextDocument(path.join(process.env.JPLAWLS_TEST_FILES, file))
  assert.equal(doc.languageId, language)
  await vscode.window.showTextDocument(doc, { preview: false })
  return doc
}

function at(doc, fragment) {
  const offset = doc.getText().indexOf(fragment)
  assert.notEqual(offset, -1, `Missing ${fragment} in ${doc.fileName}`)
  return doc.positionAt(offset)
}

function ask(kind, doc, fragment) {
  const positions = fragment ? [at(doc, fragment)] : []
  return vscode.commands.executeCommand('vscode.execute' + kind + 'Provider', doc.uri, ...positions)
}

async function definition(doc, fragment, target, expected, offset = 0) {
  const point = doc.positionAt(doc.offsetAt(at(doc, fragment)) + offset)
  const matches = await vscode.commands.executeCommand('vscode.executeDefinitionProvider', doc.uri, point)
  assert.equal(matches.length, 1, fragment)
  const hit = matches[0]
  assert.equal((hit.targetUri || hit.uri).toString(), target.uri.toString())
  assert.equal(target.getText(hit.targetSelectionRange || hit.range), expected)
}

async function hover(doc, fragment, expected) {
  const hovers = await ask('Hover', doc, fragment)
  const hit = hovers.find(h => h.contents.some(item => item.value.replaceAll('&nbsp;', ' ').includes(expected)))
  assert.ok(hit, `No hover containing ${expected}. Got ${JSON.stringify(hovers.map(h => h.contents.map(item => item.value)))}`)
  assert.equal(doc.getText(hit.range), fragment)
}

async function references(doc, fragment, source, expected) {
  const matches = await ask('Reference', doc, fragment)
  assert.ok(matches.some(m => m.uri.toString() === source.uri.toString() &&
    source.getText(m.range) === expected), `Missing reference ${expected}`)
}

// Exercise the structure, call hierarchy and search providers on the chart example.
async function structure(doc, peer) {
  const fragment = '第１２条の２第一項'
  const run = (name, ...args) => vscode.commands.executeCommand('vscode.execute' + name, ...args)
  const marks = await run('DocumentHighlights', doc.uri, at(doc, fragment))
  const { Read, Write } = vscode.DocumentHighlightKind
  assert.deepEqual(marks.map(m => [doc.getText(m.range), m.kind]), [[fragment, Read], ['第十二条の二', Write]])
  const folds = await run('FoldingRangeProvider', doc.uri)
  assert.deepEqual(folds.map(f => [f.start, f.end]), [[2, 4], [6, 8]])
  const [selection] = await run('SelectionRangeProvider', doc.uri, [at(doc, fragment)])
  const texts = []
  for (let next = selection; next; next = next.parent) texts.push(doc.getText(next.range))
  const line = doc.lineAt(at(doc, fragment)).text
  const article = doc.getText(new vscode.Range(2, 0, 4, line.length))
  const units = [fragment, line, article, doc.getText()]
  assert.deepEqual(texts.filter(text => units.includes(text)), units)
  const symbols = await run('WorkspaceSymbolProvider', '１２')
  const found = symbols.filter(s => s.location.uri.toString() === doc.uri.toString())
  assert.deepEqual(found.map(s => [s.name, s.containerName, doc.getText(s.location.range)]),
    [['第十二条の二 第１２条の２（星図の用意）', '星舟法 · 第12条の2', '第十二条の二']])

  // Definition returns a LocationLink with origin and full article target span.
  const [link] = await run('DefinitionProvider', doc.uri, at(doc, fragment))
  assert.equal(doc.getText(link.originSelectionRange), fragment)
  assert.equal(link.targetUri.toString(), doc.uri.toString())
  assert.equal(doc.getText(link.targetSelectionRange), '第十二条の二')
  assert.equal(link.targetRange.start.line, 6)
  assert.equal(link.targetRange.end.line, 8)

  // Call hierarchy traces incoming and outgoing citations across open drafts.
  const prepared = await vscode.commands.executeCommand('vscode.prepareCallHierarchy', doc.uri, at(doc, fragment))
  assert.equal(prepared.length, 1)
  const item = prepared[0]
  assert.equal(item.uri.toString(), doc.uri.toString())
  assert.equal(item.name, '第十二条の二')
  assert.equal(item.detail, '星舟法 · （星図の用意）')
  assert.equal(doc.getText(item.selectionRange), '第十二条の二')
  assert.equal(item.range.start.line, 6)
  assert.equal(item.range.end.line, 8)
  const incoming = await vscode.commands.executeCommand('vscode.provideIncomingCalls', item)
  const inEdges = incoming.map(call => [
    call.from.uri.toString(), call.from.name,
    call.fromRanges.map(r => (call.from.uri.toString() === doc.uri.toString() ? doc : peer).getText(r))
  ])
  assert.deepEqual(inEdges.sort(), [
    [doc.uri.toString(), '第一条', [fragment]],
    [peer.uri.toString(), '第二条', ['第十二条の二']]
  ].sort())
  const outgoing = await vscode.commands.executeCommand('vscode.provideOutgoingCalls', item)
  const outEdges = outgoing.map(call => [
    call.to.uri.toString(), call.to.name,
    call.fromRanges.map(r => doc.getText(r))
  ])
  assert.deepEqual(outEdges.sort(), [
    [doc.uri.toString(), '第一条', ['第一条']],
    [peer.uri.toString(), '第二条', ['第二条']]
  ].sort())
}

async function outline(doc, labels) {
  const symbols = (await ask('DocumentSymbol', doc)) ?? []
  assert.deepEqual(symbols.map(s => s.name), labels)
  assert.deepEqual(symbols.map(s => doc.getText(s.selectionRange)), labels)
}

async function diagnostics(doc, code, expected, ready = () => true) {
  for (let i = 0; i < 100; i++) {
    const items = vscode.languages.getDiagnostics(doc.uri).filter(d => d.source === 'heme-jp-law')
    if (items.length === 0 && !code) return
    if (items.length === 1 && items[0].code === code &&
        (!expected || doc.getText(items[0].range) === expected) && ready(items[0])) return items[0]
    await new Promise(resolve => setTimeout(resolve, 75))
  }
  assert.fail(`Expected ${code || 'no diagnostics'} for ${doc.fileName}`)
}

async function replace(doc, text, replacement) {
  const start = at(doc, text)
  const end = doc.positionAt(doc.offsetAt(start) + text.length)
  const edit = new vscode.WorkspaceEdit()
  edit.replace(doc.uri, new vscode.Range(start, end), replacement)
  assert.ok(await vscode.workspace.applyEdit(edit))
}

async function append(doc, suffix) {
  const edit = new vscode.WorkspaceEdit()
  edit.insert(doc.uri, doc.positionAt(doc.getText().length), suffix)
  assert.ok(await vscode.workspace.applyEdit(edit))
}

// VS Code uses an object for a label with a caption beside it.
const labelOf = item => item.label.label ?? item.label

// Apply the provider's exact edit inside VS Code and check the entire
// document, including the suffix after a cursor in the middle of a token.
async function complete(doc, before, after, expected, keep = '') {
  await append(doc, '\n🪐 ' + before + after)
  const original = doc.getText()
  const cursor = doc.positionAt(original.length - after.length)
  const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', doc.uri, cursor)
  const item = result.items.find(i => labelOf(i) === expected)
  assert.ok(item, `No completion for ${expected}`)
  const replaced = item.range?.replacing || item.range
  assert.equal(doc.getText(replaced), before + after.slice(0, after.length - keep.length))
  assert.equal(item.insertText, expected)
  const edit = new vscode.WorkspaceEdit()
  edit.replace(doc.uri, replaced, item.insertText)
  assert.ok(await vscode.workspace.applyEdit(edit))
  assert.equal(doc.getText(), original.slice(0, -before.length - after.length) + expected + keep)
}

const command = 'heme-jp-law.openExample'
const chartLabels = ['第一条', '第十二条の二']

function settings(doc) {
  const editor = vscode.workspace.getConfiguration('editor', doc)
  return {
    wrap: editor.get('wordWrap'),
    unicode: editor.get('unicodeHighlight')
  }
}

async function closeUntitled(doc) {
  assert.ok(doc.isUntitled)
  await vscode.window.showTextDocument(doc, { preview: false })
  await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor')
  for (let i = 0; i < 100 && !doc.isClosed; i++) await new Promise(resolve => setTimeout(resolve, 30))
  assert.ok(doc.isClosed, 'the temporary example must close')
}

async function checkCommands(extension) {
  const labels = async file => JSON.parse(await fs.readFile(path.join(extension.extensionPath, file), 'utf8'))
  const standard = await labels('package.nls.json')
  const japanese = await labels('package.nls.ja.json')
  assert.deepEqual(Object.keys(standard).sort(), Object.keys(japanese).sort())
  const { commands, languages, configurationDefaults } = extension.packageJSON.contributes
  assert.deepEqual(languages.map(l => l.id), ['jplaw'])
  assert.deepEqual(languages[0].extensions, ['.jplaw'])
  assert.deepEqual(Object.keys(configurationDefaults), ['[jplaw]'])
  assert.deepEqual(commands.map(c => c.command), [command])
  const [item] = commands
  assert.equal(item.category, 'Heme JP Law')
  const key = 'command.openExample'
  const label = typeof item.title === 'string' ? item.title : item.title.value
  assert.ok([standard[key], japanese[key]].includes(label))
  assert.match(japanese[key], /例を開く/)
}

async function jumpToBracket(doc, pair) {
  const editor = vscode.window.activeTextEditor
  const start = at(doc, pair)
  editor.selection = new vscode.Selection(start, start)
  await vscode.commands.executeCommand('editor.action.jumpToBracket')
  const end = doc.offsetAt(start) + pair.length
  for (let i = 0; i < 50; i++) {
    const cursor = doc.offsetAt(editor.selection.active)
    if (cursor === end || cursor === end - 1) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  assert.fail(`Go to Bracket did not recognize ${pair}`)
}

async function tryExample(other) {
  const files = ['chart.jplaw', 'lantern.jplaw']
  const citation = '第二条'
  const word = '第１２条の２第一項'
  const texts = await Promise.all(files.map(name => fs.readFile(path.join(process.env.JPLAWLS_TEST_FILES, name), 'utf8')))
  const before = new Set(vscode.workspace.textDocuments)
  await vscode.commands.executeCommand(command, other.uri)
  const created = vscode.workspace.textDocuments.filter(doc => doc.isUntitled && !before.has(doc))
  assert.equal(created.length, 2)
  for (const draft of created) {
    assert.equal(draft.languageId, 'jplaw')
    assert.ok(draft.isDirty)
  }
  const [source, target] = texts.map(text => created.find(doc => doc.getText() === text))
  assert.ok(source && target, 'open exact copies of both packaged samples')
  assert.equal(vscode.window.activeTextEditor?.document, source)
  await outline(source, chartLabels)
  await definition(source, citation, target, citation)
  await hover(source, citation, '別の草稿')
  await references(target, citation, source, citation)
  await structure(source, target)
  await definition(target, '第十二条の二', source, '第十二条の二')
  const point = at(source, word).translate(0, 3)
  assert.equal(source.getText(source.getWordRangeAtPosition(point)), word)
  await jumpToBracket(source, '「星灯法」')
  const { wrap, unicode } = settings(source)
  assert.equal(wrap, 'on')
  assert.equal(unicode.invisibleCharacters, true)
  assert.equal(unicode.ambiguousCharacters, true)
  assert.notEqual(unicode.allowedCharacters['\u200b'], true)
  assert.equal(unicode.nonBasicASCII, false)
  assert.equal(unicode.allowedCharacters['　'], true)
  assert.equal(unicode.allowedLocales.ja, true)
  await append(target, '\n第三条　編集は残る。')
  await vscode.commands.executeCommand(command)
  assert.equal(vscode.window.activeTextEditor?.document, source)
  assert.equal(vscode.workspace.textDocuments.filter(doc => doc.isUntitled && !before.has(doc)).length, 2)
  assert.ok(target.getText().endsWith('編集は残る。'))
  await definition(source, citation, target, citation)
  await diagnostics(source)
  await diagnostics(target)
  await closeUntitled(target)
  assert.equal((await ask('Definition', source, citation)).length, 0)
  await hover(source, citation, '法令名：星灯法')
  await diagnostics(source)
  await closeUntitled(source)
}

async function linkedDrafts() {
  const create = async body => {
    const doc = await vscode.workspace.openTextDocument({ language: 'jplaw', content: '法令名：星空法\n' + body })
    await vscode.window.showTextDocument(doc, { preview: false })
    return doc
  }
  const source = await create('第一条　星。\n第二条　空。\n第一条を参照。')
  const peer = await create('第１条　月。\n第二条　夜。')
  const notice = await diagnostics(source, 'ambiguous-heading', '第一条')
  assert.equal(notice.severity, vscode.DiagnosticSeverity.Information)
  assert.match(notice.message, /2件/)
  assert.equal(notice.relatedInformation?.length, 1)
  const link = notice.relatedInformation[0]
  assert.match(link.message, /別の草稿/)
  assert.equal(link.location.uri.toString(), peer.uri.toString())
  assert.equal(peer.getText(link.location.range), '第１条')
  await hover(source, '第一条', '2件')

  await replace(peer, '第１条', '（夜空）\n第０１条')
  const moved = await diagnostics(source, 'ambiguous-heading', '第一条',
    item => item.relatedInformation?.[0]?.location.range.start.line === 2)
  assert.equal(peer.getText(moved.relatedInformation[0].location.range), '第０１条')
  await closeUntitled(peer)
  await diagnostics(source)
  await hover(source, '第一条', 'この草稿')
  await closeUntitled(source)
}

async function checkAuthority() {
  const create = async content => {
    const doc = await vscode.workspace.openTextDocument({ language: 'jplaw', content })
    await vscode.window.showTextDocument(doc, { preview: false })
    return doc
  }
  const target = await create('法令名：星灯法\n第一条　点灯。\n第二条　灯火。')
  const heading = '第２条'
  const header = '法令名：星舟法\n第２条　星舟。\n'
  const citation = '第二条'
  const detail = '灯火。'
  const leads = [
    '星灯法第一条（第三項を除く。）及び', '手続は、星灯法\n', '星灯法第一条及び\n',
    '星灯法第一条（星舟法第三条(第一項を除く。)を除く。），又は\n',
    '星灯法第一条第一項、\n第二項及び\n', '星灯法第一条及び\n（目的）\n',
    '手続は、星灯法\n（令和八年法律第九十九号）\n', '星灯法（第一条）及び\n',
    '星灯法第一条〔第三項を除く。〕及び', '星灯法第一条《第三項。》及び', '星灯法第一条〈注。〉及び'
  ]
  const rejected = '手続は、契約書\n'
  let prefix = leads[0]
  const source = await create(header + prefix + citation + 'を参照。')
  const suggestions = async () => {
    const caret = at(source, citation).translate(0, citation.length - 1)
    const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', source.uri, caret)
    return result.items.filter(item => item.kind === vscode.CompletionItemKind.Reference)
  }
  for (const next of leads) {
    if (next !== prefix) await replace(source, prefix, next)
    prefix = next
    await definition(source, citation, target, citation)
    await references(target, citation, source, citation)
    await hover(source, citation, detail)
    const items = await suggestions()
    assert.ok(items.some(item => labelOf(item) === citation && item.detail === detail && item.label.description === detail))
    assert.ok(items.every(item => labelOf(item) !== heading))
  }
  for (const next of ['契約書第一条第一項、\n第二項及び\n', 'ガイドライン\n', 'ISO 9001\n',
    '星灯法における', '別紙１の', rejected]) {
    await replace(source, prefix, next)
    prefix = next
    assert.equal((await ask('Definition', source, citation)).length, 0)
    assert.equal((await ask('Reference', source, citation)).length, 0)
    assert.equal((await suggestions()).length, 0)
    await outline(source, [heading])
    await diagnostics(source)
  }
  await replace(source, rejected + citation, '星灯法【' + citation + '】')
  await definition(source, citation, target, citation)
  await hover(source, citation, detail)
  await replace(source, '星灯法【' + citation + '】', '契約書（' + citation + '）')
  assert.equal((await ask('Definition', source, citation)).length, 0)
  assert.equal((await suggestions()).length, 0)
  await append(source, '\n同法第０２条を参照。')
  await hover(source, '第０２条', '法令名を明記')
  assert.equal((await ask('Definition', source, '第０２条')).length, 0)
  await append(source, '\n一　星図\n二　星灯法\n第三条　乙。\n第３条を参照。')
  await outline(source, [heading, '第三条'])
  await definition(source, '第３条', source, '第三条')
  await append(source, '\n〔括弧〕《注記》〈補足〉')
  for (const pair of ['〔括弧〕', '《注記》', '〈補足〉']) await jumpToBracket(source, pair)
  for (const partial of ['第三条第', '第三条第一項第']) {
    await append(source, '\n' + partial)
    const caret = source.positionAt(source.getText().length)
    const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', source.uri, caret)
    assert.ok(!result.items.some(item => item.kind === vscode.CompletionItemKind.Reference))
  }
  await diagnostics(source)
  await closeUntitled(source)
  await closeUntitled(target)
}

async function tryLanguagePicker(plain) {
  await outline(plain, [])
  const text = plain.getText()
  const draft = await vscode.languages.setTextDocumentLanguage(plain, 'jplaw')
  await outline(draft, chartLabels)
  await definition(draft, '第１２条の２第一項', draft, '第十二条の二')
  const restored = await vscode.languages.setTextDocumentLanguage(draft, 'plaintext')
  await outline(restored, [])
  assert.equal(restored.getText(), text)
  assert.equal(await fs.readFile(restored.uri.fsPath, 'utf8'), text)

  const scratch = await vscode.workspace.openTextDocument({ language: 'plaintext', content: text })
  const typed = await vscode.languages.setTextDocumentLanguage(scratch, 'jplaw')
  await vscode.window.showTextDocument(typed, { preview: false })
  await outline(typed, chartLabels)
  await append(typed, '\n第１条　再掲。')
  await diagnostics(typed, 'duplicate-heading')
  await closeUntitled(typed)
}

async function inactive(doc) {
  await outline(doc, [])
  for (const kind of ['Definition', 'Reference', 'Hover']) {
    const result = await ask(kind, doc, '第一条')
    assert.equal(result?.length ?? 0, 0, kind + ' must be absent for ' + doc.uri)
  }
  const pos = at(doc, '第一条').translate(0, 1)
  const list = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', doc.uri, pos)
  assert.ok(!list.items.some(i => i.kind === vscode.CompletionItemKind.Reference))
  const calls = await vscode.commands.executeCommand('vscode.prepareCallHierarchy', doc.uri, at(doc, '第一条'))
  assert.equal(calls?.length ?? 0, 0, 'CallHierarchy must be absent for ' + doc.uri)
  await diagnostics(doc)
}

async function switchModes(doc) {
  const text = doc.getText()
  for (const language of ['jplaw', 'uslaw', 'jplaw', 'plaintext']) {
    doc = await vscode.languages.setTextDocumentLanguage(doc, language)
    await vscode.window.showTextDocument(doc, { preview: false })
    if (language === 'jplaw') {
      await diagnostics(doc, 'duplicate-heading', '第１条')
      await outline(doc, ['第一条', '第１条'])
    } else {
      await inactive(doc)
    }
  }
  assert.equal(doc.getText(), text)
  if (doc.isUntitled) await closeUntitled(doc)
  else assert.equal(await fs.readFile(doc.uri.fsPath, 'utf8'), text)
}

async function exampleSuite(plain, other) {
  const initial = settings(plain)
  await tryExample(other)
  await checkAuthority()
  await linkedDrafts()
  assert.deepEqual(settings(plain), initial, 'example commands must leave plaintext settings unchanged')
  await tryLanguagePicker(plain)
  await switchModes(await open('switch.txt', 'plaintext'))
  await switchModes(await vscode.workspace.openTextDocument({ language: 'plaintext', content: other.getText() }))
  await append(other, '第一条　追加。\n')
  await inactive(other)
  const provider = vscode.workspace.registerTextDocumentContentProvider('jplaw-test', {
    provideTextDocumentContent: () => other.getText()
  })
  try {
    const virtual = await vscode.workspace.openTextDocument(vscode.Uri.parse('jplaw-test:/local.jplaw'))
    assert.equal(virtual.languageId, 'jplaw')
    await inactive(virtual)
  } finally {
    provider.dispose()
  }
  assert.equal(vscode.workspace.isTrusted, false)
  console.log('Heme JP Law passed cold command, unsaved navigation, authority changes, linked notices, mode switching and scoped settings')
}

async function restoredTabs(ext) {
  const { window, workspace } = vscode
  for (let i = 0; i < 100 && !ext.isActive; i++) {
    await new Promise(resolve => setTimeout(resolve, 75))
  }
  assert.ok(ext.isActive, 'an active Japanese draft must start the client')
  const active = window.activeTextEditor?.document
  assert.equal(active?.languageId, 'jplaw')
  const names = ['chart.jplaw', 'lantern.jplaw']
  const group = window.tabGroups.activeTabGroup
  const tabs = group.tabs.filter(t => t.input instanceof vscode.TabInputText)
  const skipped = ['.hidden.jplaw', '../outside.jplaw', 'other.uslaw', '.private/hidden.jplaw',
    'visible\\.secret.jplaw', 'links/alias/hidden.jplaw', 'symlink.jplaw', 'large.jplaw']
  const relative = file => path.relative(process.env.JPLAWLS_TEST_FILES, file)
  const label = tab => relative(tab.input.uri.fsPath)
  assert.deepEqual(tabs.map(label).sort(), [...names, ...skipped].sort())
  assert.ok(names.includes(path.basename(active.fileName)))
  const other = tabs.find(tab => !tab.isActive && names.includes(label(tab))).input.uri
  const fromChart = path.basename(active.fileName) === names[0]
  const citation = fromChart ? '第二条' : '第十二条の二'
  const hits = await ask('Definition', active, citation)
  assert.equal(hits.length, 1, 'first definition request must reach the background tab')
  assert.equal((hits[0].targetUri || hits[0].uri).toString(), other.toString())
  const target = workspace.textDocuments.find(doc => doc.uri.toString() === other.toString())
  assert.equal(target.getText(hits[0].targetSelectionRange || hits[0].range), citation)
  assert.equal(window.activeTextEditor.document, active, 'the background draft must not steal focus')
  const ws = await vscode.commands.executeCommand('vscode.executeWorkspaceSymbolProvider', fromChart ? '灯火' : '星図')
  assert.ok(ws.some(s => s.location.uri.toString() === other.toString()), 'workspace symbols must include restored companion')
  const unexpected = workspace.textDocuments.filter(doc =>
    [...skipped, 'supplements.jplaw'].includes(relative(doc.fileName)))
  assert.deepEqual(unexpected.map(doc => doc.fileName), [], 'unrelated or unopened documents must stay unloaded')
  await diagnostics(active)
  await diagnostics(target)
  assert.equal(workspace.isTrusted, false)
  console.log('Heme JP Law passed the first cross-draft definition from cold --goto tabs in Restricted Mode')
}

// Activation and first focus can occur in different turns. Keep the
// background tabs unloaded until their own group and folder are active.
async function laterFocus(ext, suite) {
  const { window, workspace, ViewColumn } = vscode
  assert.equal(workspace.workspaceFolders.length, 2)
  const [drafts, neighbor] = workspace.workspaceFolders
  const start = vscode.Uri.joinPath(drafts.uri, 'start.jplaw')
  const target = vscode.Uri.joinPath(drafts.uri, 'safe', 'target.jplaw')
  const peer = vscode.Uri.joinPath(neighbor.uri, 'peer.jplaw')
  const moon = vscode.Uri.joinPath(neighbor.uri, 'moon.jplaw')
  const group = window.tabGroups.activeTabGroup
  const loaded = uri => workspace.textDocuments.find(doc => doc.uri.toString() === uri.toString())
  assert.equal(window.activeTextEditor?.document.languageId, 'plaintext')
  assert.equal(ext.isActive, false)
  for (const uri of [start, target, peer, moon]) {
    assert.ok(group.tabs.some(t => t.input?.uri?.toString() === uri.toString()), uri.toString())
    assert.ok(!loaded(uri), 'restored but unloaded: ' + uri)
  }

  if (suite === 'command') {
    await vscode.commands.executeCommand(command)
    assert.ok(window.activeTextEditor.document.isUntitled)
  } else if (suite === 'untitled') {
    const doc = await workspace.openTextDocument({ language: 'jplaw', content: '第一条　下書き。' })
    await window.showTextDocument(doc, { preview: false })
  }
  const source = await workspace.openTextDocument(start)
  for (let i = 0; i < 100 && !ext.isActive; i++) await new Promise(resolve => setTimeout(resolve, 75))
  assert.ok(ext.isActive, 'activation should finish before focusing the file')
  assert.notEqual(window.activeTextEditor.document, source)
  assert.ok(!loaded(target) && !loaded(peer) && !loaded(moon))

  if (suite === 'untitled') {
    await window.showTextDocument(source, { viewColumn: ViewColumn.Two, preview: false })
    assert.notEqual(window.tabGroups.activeTabGroup, group)
    assert.equal((await ask('Definition', source, '第二条')).length, 0)
    assert.ok(!loaded(target), 'the first editor group is inactive')
  }
  async function firstJump(doc, destination) {
    await window.showTextDocument(doc, { viewColumn: ViewColumn.One, preview: false })
    // No waiting for a provider, retrying F12 or visiting the companion.
    const hits = await ask('Definition', doc, '第二条')
    assert.equal(hits.length, 1, 'first F12 after ' + suite + ' activation on ' + doc.fileName)
    assert.equal((hits[0].targetUri || hits[0].uri).toString(), destination.toString())
    assert.equal(loaded(destination).getText(hits[0].targetSelectionRange || hits[0].range), '第二条')
    assert.equal(window.activeTextEditor.document, doc)
  }
  await firstJump(source, target)
  assert.ok(!loaded(peer) && !loaded(moon), 'the other workspace folder must stay unloaded')
  const extras = group.tabs.filter(t => /\/extra-\d\.jplaw$/.test(t.input?.uri?.path))
  function checkLimit() {
    assert.equal(extras.length, 8)
    assert.equal(extras.filter(tab => loaded(tab.input.uri)).length, 7, 'the target used the first of eight slots')
  }
  if (suite === 'api') checkLimit()
  await firstJump(await workspace.openTextDocument(peer), moon)
  if (suite === 'api') {
    await firstJump(source, target)
    checkLimit()
  }
  assert.equal(workspace.isTrusted, false)
  console.log('Heme JP Law passed first F12 after ' + suite + ' activation and project switching in Restricted Mode')
}

exports.run = async function () {
  assert.equal(vscode.workspace.workspaceFolders?.[0].uri.fsPath, process.env.JPLAWLS_TEST_FILES)
  assert.equal(vscode.workspace.isTrusted, false, 'exercise the extension in Restricted Mode')
  const ext = vscode.extensions.getExtension('ameyanagi.heme-jp-law')
  assert.ok(ext, 'the isolated profile must discover Heme JP Law')
  assert.equal(ext.extensionPath, process.env.JPLAWLS_TEST_EXTENSION)
  assert.equal(ext.packageJSON.capabilities?.untrustedWorkspaces?.supported, true)
  const suite = process.env.JPLAWLS_SUITE
  if (suite === 'restored') return restoredTabs(ext)
  if (['untitled', 'command', 'api'].includes(suite)) return laterFocus(ext, suite)
  const plain = await open('notes.txt', 'plaintext')
  const unrelated = await open('other.uslaw', 'plaintext')
  await inactive(unrelated)
  const other = await vscode.languages.setTextDocumentLanguage(unrelated, 'uslaw')
  await inactive(other)
  assert.equal(ext.isActive, false, 'unrelated file and language must leave the extension inactive')
  if (process.env.JPLAWLS_SUITE === 'examples') {
    await checkCommands(ext)
    await exampleSuite(plain, other)
    return
  }
  const jp = await open('chart.jplaw', 'jplaw')
  for (let i = 0; i < 100 && !ext.isActive; i++) {
    await new Promise(resolve => setTimeout(resolve, 75))
  }
  assert.ok(ext.isActive, 'Opening a .jplaw file should activate Heme JP Law')
  const lantern = await open('lantern.jplaw', 'jplaw')
  const supplements = await open('supplements.jplaw', 'jplaw')
  await inactive(other)
  await inactive(plain)

  await definition(jp, '第１２条の２第一項', jp, '第十二条の二')
  await definition(jp, '第二条', lantern, '第二条')
  await hover(jp, '第１２条の２第一項', '星図の用意')
  await references(jp, '第十二条の二', lantern, '第十二条の二')
  await outline(jp, chartLabels)
  await definition(lantern, '第十二条の二', jp, '第十二条の二')
  await definition(supplements, '第十二条ノ二を', jp, '第十二条の二')
  await definition(supplements, '第１３条の２と', supplements, '第十三条ノ二')
  await hover(supplements, '第二条', '試験用の地図')
  await hover(supplements, '第１条', '二回目の観測')
  assert.equal((await ask('Definition', supplements, '第一条の番号')).length, 0)
  const groups = await ask('DocumentSymbol', supplements)
  assert.deepEqual(groups.map(s => s.name), ['第一条', '第十三条ノ二', '附　則', '附 則'])
  assert.deepEqual(groups[2].children.map(s => s.name), ['第一条', '第二条'])
  assert.deepEqual(groups[3].children.map(s => s.name), ['第一条'])
  await diagnostics(supplements)
  await append(supplements, '\n附則（令和九年法律第九十八号）第０１条を参照。\n附則（令和五年法律第一号）第００１条を参照。')
  await hover(supplements, '第０１条', '二回目の観測')
  await append(supplements, '\n附則（令和九年法律第９８号）第０００１条を参照。')
  assert.equal((await ask('Definition', supplements, '第０００１条')).length, 0)
  await hover(supplements, '第０００１条', '法令番号と条番号')
  assert.equal((await ask('Definition', supplements, '第００１条')).length, 0)
  await hover(supplements, '第００１条', '法令番号と条番号')
  await replace(supplements, '（令和九年法律第九十八号）　抄', '（令和五年法律第一号）　抄')
  assert.equal((await ask('Definition', supplements, '第０１条')).length, 0)
  await hover(supplements, '第００１条', '二回目の観測')
  await diagnostics(supplements)

  await replace(lantern, '星灯法', '星舟法')
  await replace(lantern, '第二条', '第１条')
  await diagnostics(lantern, 'ambiguous-heading', '第１条')
  const conflict = await diagnostics(jp, 'ambiguous-heading', '第一条')
  assert.match(conflict.message, /1件/)
  assert.equal(conflict.relatedInformation[0].location.uri.toString(), lantern.uri.toString())
  await replace(lantern, '星舟法', '星灯法')
  await replace(lantern, '第１条', '第二条')
  await diagnostics(jp)
  await diagnostics(lantern)
  await definition(jp, '第二条', lantern, '第二条')

  await append(jp, '第１２条の２　重複。\n')
  const warning = await diagnostics(jp, 'duplicate-heading')
  assert.equal(warning.severity, vscode.DiagnosticSeverity.Warning)
  assert.match(warning.message, /重複/)
  assert.equal(jp.getText(warning.range), '第１２条の２')
  assert.equal(warning.relatedInformation?.length, 1)
  assert.match(warning.relatedInformation[0].message, /条番号/)
  const earlier = warning.relatedInformation[0].location
  assert.equal(earlier.uri.toString(), jp.uri.toString())
  assert.equal(jp.getText(earlier.range), '第十二条の二')
  await replace(jp, '第１２条の２　重複。', '第十三条　追加。')
  await diagnostics(jp)
  await outline(jp, ['第一条', '第十二条の二', '第十三条'])
  await complete(jp, '第１２条の', '', '第十二条の二')
  await complete(jp, '第１２', '条の２第一項に従う。', '第十二条の二', '第一項に従う。')

  await append(jp, '\n星灯法第一条第一項若しくは第二項又は第２条を参照する。\n星灯法（案）第二条及び第１３条を参照する。')
  await definition(jp, '第２条', lantern, '第二条')
  assert.equal((await ask('Definition', jp, '第１３条')).length, 0)
  await replace(jp, '（星図の用意）', '第一条を参照。\n（星図の更新）')
  await hover(jp, '第１２条の２第一項', '星図の更新')
  await references(jp, '第十二条の二', lantern, '第十二条の二')
  assert.equal(vscode.workspace.isTrusted, false)
  assert.ok(await jp.save(), 'save the disposable chart')
  assert.equal(await fs.readFile(jp.uri.fsPath, 'utf8'), jp.getText())
  await definition(jp, '第２条', lantern, '第二条', '第２条'.length)
  await definition(lantern, '第十二条の二', jp, '第十二条の二')
  await inactive(other)
  await diagnostics(jp)
  const forced = await vscode.languages.setTextDocumentLanguage(other, 'jplaw')
  await inactive(forced)
  await definition(jp, '第２条', lantern, '第二条', '第２条'.length)
  console.log('Heme JP Law passed file activation, saved navigation, outline, completion and live diagnostics in Restricted Mode')
}
