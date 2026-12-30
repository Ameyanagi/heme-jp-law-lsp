const { readFile } = require('node:fs/promises')
const path = require('node:path')
const vscode = require('vscode')
const { LanguageClient, RevealOutputChannelOn, State, TransportKind } = require('vscode-languageclient/node')

const messages = vscode.env.language.startsWith('ja') ? require('./package.nls.ja.json') : require('./package.nls.json')
const documentSelector = [
  { language: 'jplaw', scheme: 'file' },
  { language: 'jplaw', scheme: 'untitled' }
]

// A manual mode override must not send a US draft to this server.
async function syncDraft(event, next) {
  const doc = event.document || event
  if (!doc.uri.path.toLowerCase().endsWith('.uslaw')) await next(event)
}

// VS Code can restore a tab without creating its TextDocument until focus.
// Prime a bounded number of already-open file tabs, never a directory.
async function primeTabs() {
  const { window, workspace } = vscode
  const source = window.activeTextEditor?.document
  const local = uri => uri.scheme === 'file' && !uri.authority && !uri.query && !uri.fragment && uri.path.endsWith('.jplaw')
  if (source?.languageId !== 'jplaw' || !local(source.uri)) return
  const folder = uri => workspace.getWorkspaceFolder(uri)?.uri.toString()
  const root = folder(source.uri)
  if (!root) return
  const group = window.tabGroups.activeTabGroup
  const seen = new Set(workspace.textDocuments.map(doc => doc.uri.toString()))
  const pending = []
  let priming = true
  async function load(tab, uri) {
    const { type, size } = await workspace.fs.stat(uri)
    if (type !== vscode.FileType.File || size > 1024 * 1024 || !priming || source.isClosed) return
    if (!group.tabs.includes(tab) || tab.input?.uri?.toString() !== uri.toString()) return
    // Let VS Code choose the mode. The client only syncs Japanese drafts.
    await workspace.openTextDocument(uri)
  }
  for (const tab of group.tabs) {
    if (!(tab.input instanceof vscode.TabInputText)) continue
    const { uri } = tab.input
    if (!local(uri)) continue
    if (seen.has(uri.toString()) || folder(uri) !== root) continue
    if (workspace.asRelativePath(uri, false).split(path.sep).some(part => part.startsWith('.'))) continue
    seen.add(uri.toString())
    pending.push(load(tab, uri))
    if (pending.length === 8) break
  }
  // Missing files and slow mounts must not prevent startup.
  if (!pending.length) return
  let timer
  const limit = new Promise(resolve => { timer = setTimeout(resolve, 300) })
  await Promise.race([Promise.allSettled(pending), limit])
  clearTimeout(timer)
  priming = false
}

// Ignore command arguments. Reuse these exact untitled documents so
// running Open Example twice never duplicates targets or discards edits.
const copies = new Map()
let opening
async function showExample() {
  for (const name of ['lantern.jplaw', 'chart.jplaw']) {
    let doc = copies.get(name)
    if (!doc || doc.isClosed || doc.languageId !== 'jplaw') {
      const content = await readFile(path.join(__dirname, 'examples', name), 'utf8')
      doc = await vscode.workspace.openTextDocument({ language: 'jplaw', content })
      copies.set(name, doc)
    } else if (name === 'lantern.jplaw') {
      continue
    }
    await vscode.window.showTextDocument(doc, { preview: false })
  }
}

function openExample() {
  opening ??= showExample().finally(() => { opening = undefined })
  return opening
}

function showState(status, state) {
  const starting = state === State.Starting
  const active = state === State.Running
  const { Information, Warning } = vscode.LanguageStatusSeverity
  status.busy = starting
  status.severity = starting || active ? Information : Warning
  status.text = messages[starting ? 'status.starting' : active ? 'status.active' : 'status.stopped']
  status.detail = messages[starting || active ? 'status.local' : 'status.unavailable']
}

// Keep startup errors in Output and the scoped language status, including
// errors for which the client normally forces a separate notification.
class DraftClient extends LanguageClient {
  error(message, data) {
    super.error(message, data, false)
  }
}

let client

exports.activate = async function (context) {
  context.subscriptions.push(vscode.commands.registerCommand('heme-jp-law.openExample', openExample))
  const status = vscode.languages.createLanguageStatusItem('heme-jp-law.status', documentSelector)
  context.subscriptions.push(status)
  status.name = 'Heme JP Law'
  showState(status, State.Starting)

  const command = path.join(__dirname, 'bin', 'heme-jp-law-lsp')
  client = new DraftClient(
    'heme-jp-law.client', 'Heme JP Law',
    { command, transport: TransportKind.stdio, options: { cwd: path.dirname(command) } },
    {
      documentSelector,
      middleware: { didOpen: syncDraft, didChange: syncDraft, didClose: syncDraft },
      revealOutputChannelOn: RevealOutputChannelOn.Never,
      initializationFailedHandler: () => false
    }
  )
  context.subscriptions.push(client.onDidChangeState(({ newState }) => showState(status, newState)))
  // Existing documents are synchronized when the language client starts.
  await primeTabs()
  try {
    await client.start()
  } catch {
    showState(status, State.StartFailed)
  }
}

exports.deactivate = () => client?.needsStop() ? client.stop() : undefined
