const assert = require('node:assert/strict')
const { test } = require('node:test')
const { setImmediate: tick } = require('node:timers/promises')
const { restoreTabs } = require('../editors/vscode/tabs.cjs')

const uri = (path, properties) => ({
  scheme: 'file', path, fsPath: path, toString: () => path, ...properties
})
const draft = name => uri('/work/' + name + '.jplaw')
const stat = (file, size = 100) => ({
  isDirectory: () => !file.endsWith('.jplaw'), isFile: () => file.endsWith('.jplaw'), size
})
const link = { isDirectory: () => false, isFile: () => false }
class TabInputText {
  constructor(uri) { this.uri = uri }
}
const tab = uri => ({ input: new TabInputText(uri) })

function editor(candidates = [draft('target')], inspect = stat) {
  const context = { subscriptions: [] }
  const source = { languageId: 'jplaw', uri: draft('start') }
  const opened = []
  const inspected = []
  const activeTab = tab(source.uri)
  const group = { activeTab, tabs: [activeTab, ...candidates.map(tab)] }
  const events = {}
  const listen = event => handler => {
    events[event] = handler
    return { dispose() { delete events[event] } }
  }
  const window = {
    activeTextEditor: { document: source },
    onDidChangeActiveTextEditor: listen('focus'),
    tabGroups: {
      activeTabGroup: group,
      onDidChangeTabs: listen('tabs'),
      onDidChangeTabGroups: listen('groups')
    }
  }
  const workspace = {
    textDocuments: [source],
    onDidChangeWorkspaceFolders: listen('folders'),
    getWorkspaceFolder: () => ({ uri: uri('/work') }),
    openTextDocument: async (...args) => opened.push(args)
  }
  const tabs = restoreTabs(context, { window, workspace, TabInputText }, file => {
    inspected.push(file)
    return inspect(file)
  })
  return { ...tabs, source, group, window, workspace, opened, inspected, events, context }
}

test('first requests share one pending open and pass their arguments through exactly once', async () => {
  const e = editor()
  const wait = Promise.withResolvers()
  e.workspace.openTextDocument = (...args) => {
    e.opened.push(args)
    return wait.promise
  }
  const names = ['provideDefinition', 'provideHover', 'provideReferences', 'provideCompletionItem', 'prepareCallHierarchy']
  const called = []
  const requests = names.map((name, i) => {
    const args = [e.source, { line: i }]
    if (i === 2 || i === 3) args.push({ context: i })
    args.push({ isCancellationRequested: false })
    return e.middleware[name](...args, (...actual) => {
      assert.deepEqual(actual, args)
      called.push(name)
      return i
    })
  })
  const wsArgs = ['第', { isCancellationRequested: false }]
  requests.push(e.middleware.provideWorkspaceSymbols(...wsArgs, (...actual) => {
    assert.deepEqual(actual, wsArgs)
    called.push('provideWorkspaceSymbols')
    return 5
  }))
  await tick()
  assert.deepEqual(called, [])
  assert.deepEqual(e.opened, [[e.group.tabs[1].input.uri]])
  wait.resolve()
  assert.deepEqual(await Promise.all(requests), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(called.sort(), [...names, 'provideWorkspaceSymbols'].sort())
  const count = e.inspected.length
  await e.prepare()
  assert.equal(e.inspected.length, count)
})

test('requests for background, reserved .uslaw and cancelled queries do no work', async () => {
  const e = editor()
  const request = e.middleware.provideDefinition
  const background = { ...e.source }
  assert.equal(await request(background, {}, {}, () => 42), 42)
  assert.equal(await request(e.source, {}, { isCancellationRequested: true }, () => assert.fail('cancelled')), undefined)
  assert.equal(
    await e.middleware.provideWorkspaceSymbols('第', { isCancellationRequested: true }, () => assert.fail('cancelled')),
    undefined
  )
  for (const suffix of ['.uslaw', '.USLAW']) {
    const usDoc = { languageId: 'jplaw', uri: uri('/work/other' + suffix) }
    e.window.activeTextEditor = { document: usDoc }
    for (const name of ['provideDefinition', 'provideReferences', 'provideHover', 'provideCompletionItem', 'prepareCallHierarchy']) {
      assert.equal(
        await e.middleware[name](usDoc, {}, { isCancellationRequested: false }, () => assert.fail('reserved ' + name)),
        undefined
      )
    }
  }
  assert.deepEqual(e.inspected, [])
})

test('a reopened tab remains eligible when focus moves between drafts during inspection', async () => {
  const file = '/work/target.jplaw'
  const wait = Promise.withResolvers()
  const e = editor(undefined, path => path === file ? wait.promise : stat(path))
  const peer = { ...e.source, uri: draft('peer') }
  e.workspace.textDocuments.push(peer)
  const peerTab = tab(peer.uri)
  const interrupted = e.prepare()
  const target = e.group.tabs.pop()
  await interrupted
  assert.deepEqual(e.opened, [])

  e.group.tabs.push(peerTab, target)
  e.events.tabs({ opened: [target] })
  await tick()
  assert.ok(e.inspected.includes(file), 'reopened companion should be checked')
  e.window.activeTextEditor = { document: peer }
  e.group.activeTab = peerTab
  e.events.focus()
  const requests = Object.entries(e.middleware).map(([name, provide]) =>
    name === 'provideWorkspaceSymbols'
      ? provide('', {}, () => e.opened.slice())
      : provide(peer, {}, {}, () => e.opened.slice()))
  const token = { isCancellationRequested: false }
  const cancelled = e.middleware.provideHover(peer, {}, token, () => assert.fail('cancelled while waiting'))
  const wsCancelled = e.middleware.provideWorkspaceSymbols('第', token, () => assert.fail('ws cancelled while waiting'))
  token.isCancellationRequested = true
  wait.resolve(stat(file))
  for (const result of await Promise.all(requests)) assert.deepEqual(result, [[target.input.uri]])
  assert.equal(await cancelled, undefined)
  assert.equal(await wsCancelled, undefined)
  assert.equal(e.opened.length, 1)
})

test('a folder change re-evaluates a companion that belonged to a nested project', async () => {
  const target = draft('nested/target')
  const e = editor([target])
  let separate = true
  e.workspace.getWorkspaceFolder = doc => ({ uri: uri(separate && doc === target ? '/work/nested' : '/work') })
  await e.prepare()
  assert.deepEqual(e.inspected, [])
  separate = false
  e.events.folders()
  await e.middleware.provideDefinition(e.source, {}, {}, () => assert.deepEqual(e.opened, [[target]]))
})

test('an ineligible source cannot spend the next valid draft’s budget', async () => {
  const e = editor(undefined, path => path === '/work/start.jplaw' ? link : stat(path))
  await e.prepare()
  assert.deepEqual(e.opened, [])
  const peer = { ...e.source, uri: draft('peer') }
  e.workspace.textDocuments.push(peer)
  e.group.activeTab = tab(peer.uri)
  e.group.tabs.push(e.group.activeTab)
  e.window.activeTextEditor = { document: peer }
  e.events.focus()
  await e.prepare()
  assert.deepEqual(e.opened, [[e.group.tabs[1].input.uri]])
})

test('a fresh focus joins any document open already issued for the same project and group', async () => {
  const e = editor()
  const wait = Promise.withResolvers()
  e.workspace.openTextDocument = () => wait.promise
  const ready = e.prepare()
  await tick()
  e.window.activeTextEditor = { document: { ...e.source } }
  e.events.focus()
  let sent = false
  const request = e.middleware.provideHover(e.window.activeTextEditor.document, {}, {}, () => { sent = true })
  await tick()
  const early = sent
  wait.resolve()
  await Promise.all([request, ready])
  assert.equal(early, false)
  assert.equal(sent, true)
})

test('a slow check does not block a request or authorize an open after the deadline', { timeout: 2000 }, async () => {
  const wait = Promise.withResolvers()
  const e = editor(undefined, file => file === '/work/target.jplaw' ? wait.promise : stat(file))
  const start = performance.now()
  assert.equal(await e.middleware.provideReferences(e.source, {}, {}, {}, () => 42), 42)
  assert.ok(performance.now() - start >= 275)
  wait.resolve(stat('/work/target.jplaw'))
  await tick()
  assert.deepEqual(e.opened, [])
})

test('recheck focus, tab identity, project and loaded documents after inspection', async () => {
  const changes = {
    editor: e => { e.window.activeTextEditor = { document: e.source } },
    document: e => { e.window.activeTextEditor.document = { ...e.source } },
    group: e => { e.window.tabGroups.activeTabGroup = { ...e.group } },
    activeTab: e => { e.group.activeTab = e.group.tabs[1] },
    source: e => { e.source.uri = draft('moved') },
    language: e => { e.source.languageId = 'plaintext' },
    closed: e => { e.source.isClosed = true },
    removed: e => { e.group.tabs.pop() },
    renamed: e => { e.group.tabs[1].input = new TabInputText(draft('new')) },
    folder: e => { e.workspace.getWorkspaceFolder = () => undefined },
    nestedFolder: e => { e.workspace.getWorkspaceFolder = u => ({ uri: uri(u === e.source.uri ? '/work' : '/other') }) },
    loaded: e => { e.workspace.textDocuments.push({ uri: draft('target') }) },
    disposed: e => { e.context.subscriptions.forEach(item => item.dispose()) }
  }
  for (const [label, change] of Object.entries(changes)) {
    const wait = Promise.withResolvers()
    const file = '/work/target.jplaw'
    const e = editor(undefined, path => path === file ? wait.promise : stat(path))
    const ready = e.prepare()
    await tick()
    assert.ok(e.inspected.includes(file), label)
    change(e)
    wait.resolve(stat(file))
    await ready
    assert.deepEqual(e.opened, [], label)
  }
})

test('late tabs share a budget of eight distinct eligible paths across refocuses', async () => {
  const first = draft('first')
  const e = editor([first, first, draft('loaded')])
  e.workspace.textDocuments.push({ uri: draft('loaded') })
  await e.prepare()
  assert.deepEqual(e.opened, [[first]])
  const more = Array.from({ length: 10 }, (_, i) => tab(draft(i)))
  e.group.tabs.push(...more)
  e.events.tabs({ opened: more })
  await e.prepare()
  e.window.activeTextEditor = undefined
  e.events.focus()
  e.window.activeTextEditor = { document: e.source }
  e.events.focus()
  await e.prepare()
  assert.deepEqual(e.opened, [[first], ...more.slice(0, 7).map(t => [t.input.uri])])
})

test('only visible local paths in the project reach the filesystem', async () => {
  const e = editor([
    draft('.hidden'), draft('.private/name'), draft('visible\\.hidden'), draft('a\\b'), draft('safe/../outside'),
    uri('/outside.jplaw'), uri('/work/other.uslaw'), uri('/work/plain.txt'),
    uri('/work/x.jplaw', { scheme: 'vscode-remote' }), uri('/work/y.jplaw', { authority: 'host' }),
    uri('/work/z.jplaw', { query: 'q' }), uri('/work/q.jplaw', { fragment: 'a' })
  ])
  e.group.tabs.push({ input: { uri: draft('diff') } })
  await e.prepare()
  assert.deepEqual(e.inspected, [])
  assert.deepEqual(e.opened, [])
})

test('reject a symlink above the workspace before looking inside that folder', async () => {
  const e = editor([draft('project/target')], file => file === '/work' ? link : stat(file))
  e.source.uri = draft('project/start')
  e.group.activeTab.input = new TabInputText(e.source.uri)
  e.workspace.getWorkspaceFolder = () => ({ uri: uri('/work/project') })
  await e.prepare()
  assert.deepEqual(e.opened, [])
  assert.ok(e.inspected.includes('/work'))
  assert.ok(!e.inspected.includes('/work/project'))
})

test('reject links and non-files, tolerate errors and allow exactly 1 MiB', async () => {
  const names = ['safe/draft', 'large', 'symlink', 'links/alias/hidden', 'missing'].map(draft)
  const e = editor(names, file => {
    if (file === '/work/links/alias' || file === '/work/symlink.jplaw') return link
    if (file.endsWith('/missing.jplaw')) throw new Error('missing')
    return stat(file, 1024 * 1024 + Number(file.endsWith('/large.jplaw')))
  })
  await e.prepare()
  assert.deepEqual(e.opened, [[names[0]]])
  assert.ok(e.inspected.includes('/work/links/alias'))
  assert.ok(!e.inspected.includes('/work/links/alias/hidden.jplaw'))
  for (const blocked of ['/work', '/work/start.jplaw']) {
    const other = editor(undefined, file => file === blocked ? link : stat(file))
    await other.prepare()
    assert.ok(!other.inspected.includes('/work/target.jplaw'))
    assert.deepEqual(other.opened, [])
  }
})
