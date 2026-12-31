import { base, escape, family, hemeDocs, icon, origin, read, repository, url } from "./site.mjs"
import { groups, pages } from "./navigation.mjs"

const version = JSON.parse(read("editors/vscode/package.json")).version
const manifest = read("package.blood")
const blood = manifest.match(/toolchain: "([^"]+)"/)[1]
const hemeRev = manifest.match(/rev: "([0-9a-f]{8})[0-9a-f]*"/)[1]
const brand = `<a href="${base}" class="brand" aria-label="Heme JP Law home">
  <img src="${base}mark.svg" width="35" height="35" alt="">Heme JP Law</a>`

// Interface text that sits inside the guide follows the language of the guide.
// The shared header, navigation and dialogs stay in English and say so.
const words = {
  en: { docs: "Docs", toc: "On this page", source: "View source", more: "More guides", prev: "Previous", next: "Next" },
  ja: { docs: "ドキュメント", toc: "このページの内容", source: "ソースを見る", more: "前後のガイド", prev: "前へ", next: "次へ" },
}
const japanese = slug => slug === "ja" ? ' lang="ja" hreflang="ja"' : ""

function header({ slug }) {
  const active = slug === "ja" ? "ja" : slug === "features" ? "features" : ""
  const link = (to, text) => `<a href="${url(to)}"${japanese(to)}${active === to ? ' class="active"' : ""}>${text}</a>`
  return `<header class="site-header" lang="en"><div class="bar">
    <button class="menu-toggle" aria-label="Open navigation" aria-haspopup="dialog">${icon("menu")}</button>
    ${brand}
    <nav aria-label="Main">${link("", "Documentation")}${link("features", "Features")}${link("ja", "日本語")}</nav>
    <button class="search-button" aria-keyshortcuts="Control+k Meta+k /" aria-haspopup="dialog">
      ${icon("search")}<span>Search docs</span><kbd>Ctrl K</kbd>
    </button>
    <a class="source" href="${repository}">GitHub ${icon("external")}</a>
    <button class="theme" aria-label="Switch color theme">${icon("moon")}${icon("sun")}</button>
  </div></header>`
}

function navigation(page) {
  return `<nav id="guides" lang="en" aria-label="Documentation">
    ${groups.map(([group, entries]) => `<details open>
      <summary${"ja" in entries ? ' lang="ja"' : ""}>${group}${icon("chevron")}</summary>
      ${Object.entries(entries).map(([slug, label]) =>
        `<a href="${url(slug)}"${japanese(slug)}${page.slug === slug ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
    </details>`).join("")}
    <a class="nav-repo" href="${hemeDocs}">Heme docs ${icon("external")}</a>
    <a class="nav-repo nav-secondary" href="${repository}">GitHub repository ${icon("external")}</a>
  </nav>`
}

const dialogs = `<dialog id="mobile-nav" lang="en" aria-label="Guide navigation">
  <div class="dialog-bar">${brand}<button data-close aria-label="Close navigation">${icon("close")}</button></div>
</dialog>
<dialog id="search" lang="en" aria-label="Search documentation">
  <div class="dialog-bar">${icon("search")}
    <input type="search" placeholder="Search guides (English / 日本語)…" aria-label="Search guides in English or Japanese"
      aria-controls="matches" autocomplete="off" spellcheck="false" autofocus>
    <button data-close aria-label="Close search">${icon("close")}</button></div>
  <p role="status" id="feedback"></p>
  <div id="matches"></div>
  <div class="keys"><kbd>↑</kbd> <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Open <kbd>Esc</kbd> Close</div>
</dialog>
<dialog id="photo" aria-label="VS Code screenshot">
  <button lang="en" data-close aria-label="Close screenshot">${icon("close")}</button>
  <figure tabindex="0"><figcaption></figcaption></figure>
</dialog>`

export function layout(page, content, kind) {
  const lang = page.lang || "en"
  const title = escape(page.title + " · Heme JP Law")
  const description = escape((page.description || page.label).replace(/\s+/g, " ").slice(0, 230))
  const canonical = kind === "missing" ? '<meta name="robots" content="noindex">' :
    `<link rel="canonical" href="${origin}${url(page.slug)}">
  <meta property="og:url" content="${origin}${url(page.slug)}">`
  // The Japanese guide covers the whole site on one page, like the overview.
  const translations = page.slug !== "" && page.slug !== "ja" ? "" : `
  <link rel="alternate" hreflang="en" href="${origin}${base}">
  <link rel="alternate" hreflang="ja" href="${origin}${url("ja")}">
  <link rel="alternate" hreflang="x-default" href="${origin}${base}">`
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  ${canonical}${translations}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Heme JP Law">
  <meta property="og:locale" content="${lang === "ja" ? "ja_JP" : "en_US"}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${origin}${base}screenshots/jp-law-hover.png">
  <meta property="og:image:alt" content="VS Code previewing an article from another open Japanese statute draft">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${base}mark.svg">
  <link rel="preload" href="${base}geist.woff2" as="font" type="font/woff2" crossorigin>
  <script>
    const site = document.documentElement
    site.classList.add("js")
    try { site.dataset.theme = localStorage.getItem("heme-theme") || "" } catch {}
  </script>
  <link rel="stylesheet" href="${base}style.css">
  <script type="module" src="${base}client.js"></script>
</head>
<body class="${kind}">
  <a href="#content" class="skip" lang="en">Skip to content</a>
  ${header(page)}
  <div class="layout">
    <div id="sidebar">${navigation(page)}</div>
    ${content}
  </div>
  <footer lang="en"><div><span>Heme JP Law ${version} · Blood ${blood} · Heme ${hemeRev}</span>
    <a href="${url("ja")}"${japanese("ja")}>日本語ガイド</a>
    <a href="${hemeDocs}">Heme docs ${icon("external")}</a>
    <a href="${url("protocol")}#provenance-and-licensing">License</a>
    <a href="${repository}">GitHub ${icon("external")}</a></div></footer>
  ${dialogs}
</body>
</html>`
}

export const overview = {
  ...pages[0],
  title: "Japanese statute navigation in VS Code",
  description: "Follow article references across open Japanese statute drafts in VS Code. Built in Blood on Heme with offline [.Stdio] execution, cross-statute call hierarchy, and incremental indexing.",
}

export function home(walkthrough) {
  const shot = walkthrough.screenshots[0]
  if (!shot) throw new Error("Missing VS Code screenshot in docs/getting-started.md")
  const cards = [
    ["book", "getting-started", "Getting started", "Install in VS Code, try the linked examples, and restore companion tabs."],
    ["code", "recognized-forms", "Recognized forms", "Act headers, kanji & full-width numerals, wrapped lists, and 附則 blocks."],
    ["layers", "features", "Editor features", "LocationLink jumps, Call Hierarchy, Ctrl+T search, highlights, folding, and hover."],
    ["check", "protocol", "Protocol & architecture", "Standalone stdio server, [.Stdio] offline model, push diagnostics, and verification."],
  ]
  return layout(overview, `<main id="content">
    <section class="hero">
      <div>
        <div class="eyebrow"><span class="dot"></span> Heme JP Law ${version} <span class="muted">/</span> Blood ${blood} <span class="muted">/</span> Offline [.Stdio]</div>
        <h1>Navigate Japanese<br>statutes in <em>VS&nbsp;Code.</em></h1>
        <p>Follow article references between open Japanese statute drafts. Built in Blood on Heme with incremental indexing, cross-statute call hierarchy, and zero filesystem or network access.</p>
        <div class="actions"><a class="primary" href="${url("getting-started")}">Get started ${icon("next")}</a>
          <a class="secondary" href="${url("ja")}"${japanese("ja")}>日本語ガイド</a></div>
      </div>
      <div class="model"><img src="${base}cell.svg" alt="" width="510" height="350"></div>
    </section>
    <section class="tour" aria-labelledby="tour-heading">
      <div class="tour-text">
        <div class="eyebrow">VS Code in Restricted Mode</div>
        <h2 id="tour-heading">Cross-draft hover &amp; navigation</h2>
        <p>Open <code>lantern.jplaw</code> and <code>chart.jplaw</code> side by side. Hover over <code>「星灯法」第二条</code> to preview the caption in the companion draft, press <strong>F12</strong> to jump, or <strong>Shift+Alt+H</strong> to trace citations across statutes.</p>
        <ul class="tour-points">
          <li><strong>F12 / Shift+F12</strong> — Full article <code>LocationLink</code> peeks and cross-draft references</li>
          <li><strong>Shift+Alt+H</strong> — Cross-statute Call Hierarchy including paragraph-only <code>附則</code> callers</li>
          <li><strong>Ctrl+T</strong> — Multi-word kanji, full-width, and ASCII heading search</li>
        </ul>
        <div class="tour-links">
          <a href="${url("getting-started")}" class="more">Open the walkthrough ${icon("next")}</a>
          <a href="${url("ja")}"${japanese("ja")} class="more">日本語ガイド ${icon("next")}</a>
        </div>
      </div>
      <div class="frames">
        <figure>
          ${shot.html}
          <figcaption>Hovering over <code>「星灯法」第二条</code> in <code>chart.jplaw</code> previews <code>星灯法 第二条（灯火）</code> from <code>lantern.jplaw</code> in Restricted Mode.</figcaption>
        </figure>
      </div>
    </section>
    <section class="explore">
      <h2>Explore the guides</h2><div>
      ${cards.map(([symbol, slug, title, subtitle]) => `<a href="${url(slug)}">
        ${icon(symbol)}<strong>${title}</strong><span>${subtitle}</span>${icon("next")}</a>`).join("")}
      </div>
    </section>
    <section class="ecosystem" aria-labelledby="ecosystem-heading">
      <h2 id="ecosystem-heading">Heme ecosystem</h2>
      <div class="siblings">
        ${family.map(({ name, docs, source, note }) => `<div><strong>${name}</strong><span>${note}</span>
          <p><a href="${docs}" aria-label="${name} docs">Docs</a> <a href="${source}" aria-label="${name} on GitHub">GitHub ${icon("external")}</a></p></div>`).join("")}
      </div>
    </section>
  </main>`, "home")
}

export function article(page) {
  const text = words[page.lang]
  const i = pages.findIndex(p => p.slug === page.slug)
  const adjacent = (p, prev) => p ? `<a href="${url(p.slug)}" rel="${prev ? "prev" : "next"}">
    <small>${prev ? icon("back") + " " + text.prev : text.next + " " + icon("next")}</small><span lang="${p.lang}">${p.label}</span></a>` : ""
  const sections = page.headings.slice(1)
  const list = sections.map(h =>
    `<a href="#${escape(h.id)}"${h.level > 2 ? ' class="subsection"' : ""}>${escape(h.title)}</a>`).join("")
  const source = `<a class="source" href="${repository}/blob/main/${page.source}">${text.source} ${icon("external")}</a>`
  return layout(page, `<main id="content">
    <div class="crumb"><a href="${base}">${text.docs}</a> ${icon("chevron")} ${page.group}</div>
    ${sections.length ? `<details class="compact-toc"><summary>${text.toc}</summary>${list}</details>` : ""}
    <article>${page.html}</article>
    <div class="article-end">${source}</div>
    <nav class="adjacent" aria-label="${text.more}">${adjacent(pages[i - 1], true)}${adjacent(pages[i + 1], false)}</nav>
  </main>
  <aside>${sections.length ? `<nav aria-label="${text.toc}"><strong>${text.toc}</strong>${list}</nav>` : ""}${source}</aside>`, "reader")
}

export function missing() {
  return layout({ title: "Page not found", description: "Find a guide in the Heme JP Law documentation." },
    `<main id="content"><div class="eyebrow">404</div><h1>Page not found</h1>
    <p>Search the guides or return to the Heme JP Law documentation.</p><a class="primary" href="${base}">Heme JP Law documentation ${icon("next")}</a></main>`, "missing")
}
