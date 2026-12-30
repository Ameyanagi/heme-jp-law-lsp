// Verify the built VSIX independently of VSCE's file selection rules.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { packages } = require('../editors/vscode/package-lock.json')

const required = [
  '[Content_Types].xml', 'extension.vsixmanifest',
  'extension/package.json', 'extension/readme.md', 'extension/LICENSE.txt',
  'extension/extension.cjs', 'extension/tabs.cjs', 'extension/jplaw-language-configuration.json',
  'extension/package.nls.json', 'extension/package.nls.ja.json',
  'extension/bin/heme-jp-law-lsp', 'extension/examples/chart.jplaw',
  'extension/examples/lantern.jplaw', 'extension/examples/supplements.jplaw'
]
const paths = fs.readFileSync(0, 'utf8').trimEnd().split('\n')
const runtime = 'extension/node_modules/'
assert.equal(new Set(paths).size, paths.length, 'duplicate archive member')
assert.deepEqual(paths.filter(file => !file.startsWith(runtime)).sort(), required.sort())
for (const file of paths.filter(file => file.startsWith(runtime))) {
  const parts = file.split('/')
  assert.ok(!parts.includes('..') && !parts.includes(''), file)
  const end = parts.lastIndexOf('node_modules') + 1
  const base = parts.slice(1, end + (parts[end].startsWith('@') ? 2 : 1)).join('/')
  assert.ok(packages[base] && !packages[base].dev, 'unexpected dependency in ' + file)
  assert.match(file, /(?:\.(?:c?js|mjs|json)|\/(?:LICENSE(?:\.md)?|License\.txt|thirdpartynotices\.txt))$/)
}
for (const [name, entry] of Object.entries(packages)) {
  if (!name || entry.dev) continue
  const root = 'extension/' + name + '/'
  assert.ok(paths.includes(root + 'package.json'), 'missing dependency ' + name)
  assert.ok(paths.some(file => file.startsWith(root) && /\/license(?:\.md|\.txt)?$/i.test(file)),
    'missing third-party license for ' + name)
}
