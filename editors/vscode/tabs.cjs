const { lstat } = require('node:fs/promises')
const path = require('node:path')

const local = uri => uri?.scheme === 'file' && !uri.authority && !uri.query && !uri.fragment &&
  !uri.path.includes('\\') && path.isAbsolute(uri.fsPath) && path.resolve(uri.fsPath) === uri.fsPath

function eligible(root, uri) {
  if (!local(uri) || !uri.path.endsWith('.jplaw')) return false
  const relative = path.relative(root.fsPath, uri.fsPath)
  return relative && !path.isAbsolute(relative) && !relative.split(path.sep).some(part => part.startsWith('.'))
}

// A link may be above the workspace folder. Stop before inspecting
// anything below it, even if the leaf itself is a regular file.
async function regularFile(target, current, inspect) {
  let file = path.parse(target).root
  for (const part of target.slice(file.length).split(path.sep)) {
    if (!current() || !(await inspect(file)).isDirectory()) return
    file = path.join(file, part)
  }
  if (!current()) return
  const info = await inspect(file)
  if (info.isFile()) return info
}

// A restored tab can exist before VS Code materializes its TextDocument.
// Focus may arrive much later than activation, including after Open Example.
function restoreTabs(context, vscode, inspect = lstat) {
  const { window, workspace, TabInputText } = vscode
  const groups = new WeakMap()
  const tabUri = tab => tab?.input instanceof TabInputText ? tab.input.uri : undefined
  const folder = uri => workspace.getWorkspaceFolder(uri)?.uri
  let focus

  function prepare(refresh = false) {
    const editor = window.activeTextEditor
    const source = editor?.document
    const group = window.tabGroups.activeTabGroup
    const root = source?.languageId === 'jplaw' && local(source.uri) && folder(source.uri)
    if (!local(root) || !eligible(root, source.uri) || source.isClosed ||
        tabUri(group.activeTab)?.toString() !== source.uri.toString()) {
      focus = undefined
      return
    }
    const key = root.toString()
    const sourceKey = source.uri.toString()
    if (focus?.editor === editor && focus.source === source && focus.group === group &&
        focus.key === key && focus.sourceKey === sourceKey) {
      if (!refresh) return focus.project.ready
    } else {
      const projects = groups.get(group) ?? new Map()
      groups.set(group, projects)
      // Reserve at most eight distinct paths per group and project. A
      // cancelled focus may retry a reserved path, never a completed one.
      const project = projects.get(key) ?? { slots: new Map() }
      projects.set(key, project)
      focus = { editor, source, group, key, sourceKey, project, id: Symbol() }
    }
    const batch = focus
    const { project } = batch
    const { slots } = project
    const seen = new Set(workspace.textDocuments.map(doc => doc.uri.toString()))
    const pending = []
    const deadline = performance.now() + 300
    let checking = true
    let sourceCheck
    const current = () => checking && performance.now() < deadline && focus === batch &&
      !source.isClosed && source.languageId === 'jplaw' && source.uri.toString() === sourceKey &&
      window.activeTextEditor === editor && editor.document === source && window.tabGroups.activeTabGroup === group &&
      tabUri(group.activeTab)?.toString() === sourceKey && folder(source.uri)?.toString() === key

    async function load(tab, uri, id) {
      const present = () => current() && group.tabs.includes(tab) && tabUri(tab)?.toString() === id &&
        folder(uri)?.toString() === key
      let sourceValid = false
      try {
        sourceCheck ??= regularFile(source.uri.fsPath, current, inspect)
        sourceValid = Boolean(await sourceCheck)
        if (!sourceValid) return
        const info = await regularFile(uri.fsPath, present, inspect)
        if (!info || info.size > 1024 * 1024 || !present()) return
        if (workspace.textDocuments.some(doc => doc.uri.toString() === id)) return
        slots.set(id, null)
        // Leave language selection and focus to the editor.
        await workspace.openTextDocument(uri)
      } finally {
        // A newer focus in this project can already own this check.
        // Release a cancelled slot only if no open was sent to VS Code.
        if (slots.get(id) === batch.id) {
          if (checking && (!sourceValid || !present())) slots.delete(id)
          else slots.set(id, null)
        }
      }
    }

    for (const tab of group.tabs) {
      if (pending.length === 8 || performance.now() >= deadline) break
      const uri = tabUri(tab)
      if (!eligible(root, uri) || folder(uri)?.toString() !== key) continue
      const id = uri.toString()
      const owner = slots.get(id)
      if (id === sourceKey || seen.has(id) || owner === null || owner === batch.id) continue
      if (owner === undefined && slots.size >= 8) continue
      slots.set(id, batch.id)
      pending.push(load(tab, uri, id))
    }
    if (pending.length) {
      let timer
      const limit = new Promise(resolve => { timer = setTimeout(resolve, deadline - performance.now()) })
      const loaded = Promise.allSettled([...pending, project.ready])
      project.ready = Promise.race([loaded, limit]).then(() => {
        checking = false
        clearTimeout(timer)
      })
    }
    return project.ready
  }

  context.subscriptions.push(
    workspace.onDidChangeWorkspaceFolders(() => { focus = undefined }),
    window.onDidChangeActiveTextEditor(() => prepare()),
    window.tabGroups.onDidChangeTabGroups(() => prepare()),
    window.tabGroups.onDidChangeTabs(({ opened }) => {
      const refresh = focus && opened.some(tab => {
        const uri = tabUri(tab)
        return focus.group.tabs.includes(tab) && local(uri) && uri.path.endsWith('.jplaw') &&
          folder(uri)?.toString() === focus.key
      })
      prepare(refresh)
    }),
    { dispose() { focus = undefined } }
  )

  // A first F12 can arrive in the same turn as the focus change. Share the
  // pending work and never pull another group's tabs for a background query.
  const reserved = document => Boolean(document?.uri?.path?.toLowerCase().endsWith('.uslaw'))
  async function afterTabs(document, ...args) {
    const next = args.pop()
    const token = args.at(-1)
    if (token?.isCancellationRequested || document.isClosed || reserved(document)) return
    if (window.activeTextEditor?.document === document) await prepare()
    if (token?.isCancellationRequested || document.isClosed || reserved(document)) return
    return next(document, ...args)
  }
  async function workspaceAfterTabs(query, token, next) {
    if (token?.isCancellationRequested) return
    await prepare()
    if (token?.isCancellationRequested) return
    return next(query, token)
  }
  return {
    prepare,
    middleware: {
      provideDefinition: afterTabs,
      provideReferences: afterTabs,
      provideHover: afterTabs,
      provideCompletionItem: afterTabs,
      prepareCallHierarchy: afterTabs,
      provideWorkspaceSymbols: workspaceAfterTabs
    }
  }
}

module.exports = { restoreTabs }
