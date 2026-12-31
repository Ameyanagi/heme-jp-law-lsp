// Slugs double as stable page URLs. The build checks this list against docs/.
export const groups = [
  ["Guide", {
    "": "Overview",
    "getting-started": "Getting started",
    "recognized-forms": "Recognized forms",
    "features": "Editor features",
    "protocol": "Protocol & architecture",
  }],
  ["日本語", {
    "ja": "日本語ガイド",
  }],
]

export const pages = groups.flatMap(([group, links]) =>
  Object.entries(links).map(([slug, label]) => ({
    slug, label, group,
    lang: slug === "ja" ? "ja" : "en",
    source: slug ? `docs/${slug}.md` : "README.md",
  })),
)
