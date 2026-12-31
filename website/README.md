# Heme JP Law documentation site

[Read the published guides](https://ameyanagi.github.io/heme-jp-law-lsp/) or open the [日本語ガイド](https://ameyanagi.github.io/heme-jp-law-lsp/ja/).

## Edit a guide

Keep Markdown guides in [docs](../docs/) and use repository-relative links. Add new files to [navigation.mjs](navigation.mjs). A file named `docs/features.md` becomes `/heme-jp-law-lsp/features/`. The build checks for missing guides, duplicate page slugs, and missing linked repository files.

Store VS Code screenshots in `docs/screenshots/` as PNGs and describe the visible result in Markdown alt text.

## Build and check

Use Node.js 24 or newer and npm. The browser tests use an installed Google Chrome. Run from the repository root:

```sh
npm ci --prefix website --ignore-scripts
npm test --prefix website
```

`npm test --prefix website` rebuilds `dist/site/`, validates generated HTML, links, anchors, bilingual search entries, and screenshot dimensions, and exercises the site in headless Chrome under the real GitHub Pages subpath (`/heme-jp-law-lsp/`). For a build alone, run `npm run build --prefix website`.

## Publish

The [Documentation workflow](../.github/workflows/pages.yml) validates pull requests. On `main`, changes to `docs/`, `website/`, `examples/`, `README.md`, `README.ja.md`, `package.blood`, `editors/vscode/package.json`, or the workflow publish `dist/site/` to GitHub Pages.

The site serves self-hosted CSS, JavaScript, and Geist / Geist Mono fonts (alongside their SIL Open Font License files). Search loads `search.json` lazily on open and runs locally in English and Japanese.
