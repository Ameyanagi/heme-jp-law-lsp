import assert from "node:assert/strict"
import { readFileSync, statSync } from "node:fs"
import test from "node:test"
import { parse } from "parse5"
import { pages } from "../navigation.mjs"
import { search } from "../search.js"
import { base, family, origin, read, root, url } from "../site.mjs"

function* elements(node) {
  if (node.tagName) yield { name: node.tagName, ...Object.fromEntries(node.attrs.map(a => [a.name, a.value])) }
  for (const child of node.childNodes ?? []) yield* elements(child)
}

const index = JSON.parse(read("dist/site/search.json"))
const pagePaths = [...pages.map(p => url(p.slug)), base + "404.html"]
const html = path => read("dist/site/" + path.slice(base.length) + (path.endsWith("/") ? "index.html" : ""))

const targets = new Map(pagePaths.map(path => {
  const errors = []
  const all = [...elements(parse(html(path), { onParseError: error => errors.push(error.code) }))]
  const ids = new Set(all.filter(e => e.id).map(e => e.id))
  return [path, { ids, all, errors }]
}))

test("every document parses cleanly with a unique title heading, addressable sections and accurate lang", () => {
  for (const [path, { ids, all, errors }] of targets) {
    assert.deepEqual(errors, [], path)
    assert.equal(all.filter(e => e.name === "h1").length, 1, path)
    assert.equal(all.filter(e => e.id).length, ids.size, `Duplicate id on ${path}`)
    const rootHtml = all.find(e => e.name === "html")
    assert.equal(rootHtml?.lang, path === url("ja") ? "ja" : "en", path)
  }
})

test("links, navigation, search results and assets resolve under the project path", () => {
  const failures = new Set()
  const check = (path, ref) => {
    const address = new URL(ref, origin + path)
    if (address.origin !== origin || family.some(f => f.docs === ref)) return
    const { pathname, hash } = address
    if (!pathname.startsWith(base)) failures.add(`${path} escapes site: ${ref}`)
    else if (targets.has(pathname)) {
      const id = decodeURIComponent(hash.slice(1))
      if (id && !targets.get(pathname).ids.has(id)) failures.add(`${path}: ${ref}`)
    } else {
      try {
        const asset = statSync(root + "/dist/site/" + pathname.slice(base.length))
        if (!asset.isFile() || asset.size < 1) failures.add(ref)
      } catch {
        failures.add(`${path}: ${ref}`)
      }
    }
  }
  for (const [path, { all, ids }] of targets) {
    for (const element of all) {
      for (const attr of ["href", "src"]) if (attr in element) check(path, element[attr])
      for (const attr of ["aria-controls", "aria-labelledby"]) {
        if (attr in element) assert.ok(ids.has(element[attr]), `Missing ${element[attr]} in ${path}`)
      }
    }
  }
  for (const result of index) check(base, result.href)
  assert.deepEqual([...failures], [])
  const addresses = new Set(index.map(s => s.href))
  for (const p of pages) {
    assert.ok(addresses.has(url(p.slug)), p.slug)
    assert.ok(read("dist/site/sitemap.xml").includes(`<loc>${origin}${url(p.slug)}</loc>`))
  }
})

test("social metadata, canonical addresses and translations agree", () => {
  for (const [path, { all }] of targets) {
    const meta = key => all.find(e => e.property === key)?.content
    const canonical = all.filter(e => e.rel === "canonical").map(e => e.href)
    const expected = path.endsWith("404.html") ? [] : [origin + path]
    assert.deepEqual(canonical, expected, path)
    assert.equal(meta("og:url"), expected[0], path)
    assert.equal(meta("og:locale"), path === url("ja") ? "ja_JP" : "en_US", path)
    assert.ok(all.filter(e => e.name === "img").every(e => e.src), `Image without a source on ${path}`)
    const alternates = all.filter(e => e.rel === "alternate").map(e => [e.hreflang, e.href])
    assert.deepEqual(alternates, path !== base && path !== url("ja") ? [] :
      [["en", origin + base], ["ja", origin + url("ja")], ["x-default", origin + base]], path)
    for (const link of all.filter(e => e.href === url("ja") && !e.rel)) assert.equal(link.lang, "ja", path)
  }
})

test("sibling projects link to both their guides and their source", () => {
  for (const path of [base, url("protocol"), url("ja")]) {
    const links = new Set(targets.get(path).all.map(e => e.href))
    for (const { name, docs, source } of family) {
      assert.ok(links.has(docs) && links.has(source), `${name} on ${path}`)
    }
  }
})

test("guides match the example line and the pinned toolchain and Heme revision", () => {
  assert.match(read("examples/chart.jplaw").split("\n")[8], /「星灯法」第二条/)
  const manifest = read("package.blood")
  const blood = manifest.match(/toolchain: "([^"]+)"/)[1]
  const revision = manifest.match(/rev: "([0-9a-f]{8})/)[1]
  for (const guide of ["getting-started", "ja"]) {
    assert.deepEqual(new Set(read(`docs/${guide}.md`).match(/Blood \d+\.\d+\.\d+/g)), new Set(["Blood " + blood]), guide)
  }
  assert.ok(read("docs/protocol.md").includes("`" + revision + "`"))
})

test("VS Code screenshot is an original PNG with accurate dimensions and descriptive alt text", () => {
  for (const path of [base, url("getting-started"), url("ja")]) {
    const images = targets.get(path).all.filter(e => e.name === "img" && e.src?.endsWith(".png"))
    assert.equal(images.length, 1, path)
    for (const { src, alt, width, height } of images) {
      const name = src.slice(base.length)
      const file = readFileSync(root + "/dist/site/" + name)
      assert.ok(file.equals(readFileSync(root + "/docs/" + name)))
      assert.equal(file.toString("ascii", 1, 4), "PNG")
      assert.equal(file.readUInt32BE(16), Number(width))
      assert.equal(file.readUInt32BE(20), Number(height))
      assert.ok(alt.length > 30, src)
    }
  }
})

test("self-hosted Geist fonts and OFL licenses are bundled", () => {
  for (const file of ["geist.woff2", "geist-LICENSE.txt", "geist-mono.woff2", "geist-mono-LICENSE.txt"]) {
    assert.ok(statSync(root + "/dist/site/" + file).size > 0, file)
  }
})

test("search supports both English and Japanese queries accurately", () => {
  for (const [query, expectedPrefix] of [
    ["getting-started", url("getting-started")],
    ["workspace", url("features") + "#workspace-symbols-ctrlt"],
    ["locationlink", url("features") + "#navigation-and-locationlink"],
    ["call hierarchy", url("features") + "#cross-statute-call-hierarchy"],
    ["jplaw", url("getting-started")],
    ["stdio", url("protocol")],
    ["日本語ガイド", url("ja")],
    ["日本語", url("ja")],
  ]) {
    const top = search(index, query)[0]?.href
    assert.ok(top?.startsWith(expectedPrefix), `${query} -> ${top} (expected ${expectedPrefix})`)
  }

  // Japanese substring queries across guides (kanji, act names, NFKC numerals, feature names)
  for (const query of ["附則", "星灯法", "星舟法", "第12条", "第１２条", "コール階層", "重複"]) {
    const results = search(index, query)
    assert.ok(results.length > 0, `Expected search hits for Japanese query: ${query}`)
  }
  assert.ok(search(index, "jplaw").some(r => r.href.startsWith(url("getting-started"))))
  assert.ok(search(index, "jplaw").some(r => r.href.startsWith(url("protocol"))))
  assert.ok(search(index, "jplaw").some(r => r.href.startsWith(url("ja"))))
  assert.ok(search(index, "附則").some(r => r.href.startsWith(url("recognized-forms"))))
  assert.ok(search(index, "附則").some(r => r.href.startsWith(url("ja"))))
  assert.ok(search(index, "星灯法").some(r => r.href.startsWith(url("getting-started"))))
  assert.ok(search(index, "星灯法").some(r => r.href.startsWith(url("ja"))))

  // Empty query returns suggested top-level guides
  assert.ok(search(index, "").length >= 5)
  for (const query of ["doesNotExistInJpLawDocs", "?", "「」"]) assert.deepEqual(search(index, query), [], query)
})
