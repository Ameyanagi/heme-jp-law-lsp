import assert from "node:assert/strict"
import test, { after, before } from "node:test"
import { pages } from "../navigation.mjs"
import { launch, openPage, site } from "./browser.mjs"

let browser
before(async () => { browser = await launch() })
after(async () => { await browser?.close() })

async function fixture(t, options) {
  const { page, errors } = await openPage(browser, options)
  page.setDefaultTimeout(6000)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  return page
}

test("desktop search (English & Japanese), theme persistence, code copy and TOC jump", async t => {
  const page = await fixture(t, { colorScheme: "light", permissions: ["clipboard-read", "clipboard-write"] })
  await page.goto(site)
  assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(r => r.name.endsWith("/search.json"))), false)

  // Theme toggle persists across navigation
  await page.getByRole("button", { name: "Use dark theme" }).click()
  await page.keyboard.press("Control+k")
  const field = page.getByRole("searchbox")
  await field.fill("getting-started")
  const first = page.locator("#matches a").first()
  await first.waitFor()
  assert.equal(await first.getAttribute("href"), new URL(site).pathname + "getting-started/")
  await page.keyboard.press("Enter")
  await page.waitForURL(site + "getting-started/")
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark")

  // Code copy copies exact snippet
  await page.locator(".example .copy").first().click()
  const code = await page.locator(".example code").first().textContent()
  assert.ok(code.includes("scripts/package.sh"))
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code)

  // TOC jump scrolls heading below sticky header
  const heading = page.locator("aside nav a").first()
  const hash = await heading.getAttribute("href")
  await heading.click()
  await page.waitForURL(site + "getting-started/" + hash)
  const top = await page.locator(hash).evaluate(el => el.getBoundingClientRect().top)
  assert.ok(top > 67 && top < 125, String(top))

  // Japanese search navigates to a matching Japanese section
  await page.keyboard.press("/")
  await field.fill("附則")
  await page.locator("#matches a").first().waitFor()
  const count = await page.locator("#matches a").count()
  assert.ok(count >= 2, `Expected multiple results for 附則, got ${count}`)
  await page.keyboard.press("ArrowDown")
  assert.equal(await page.locator("#matches a").nth(1).getAttribute("aria-current"), "true")
  await page.keyboard.press("ArrowUp")
  assert.equal(await page.locator("#matches a").first().getAttribute("aria-current"), "true")

  // Confirming an IME conversion must not follow the selected result
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    await field.evaluate((el, init) => el.dispatchEvent(new KeyboardEvent("keydown",
      { key: "Enter", bubbles: true, cancelable: true, ...init })), init)
    assert.equal(await page.locator("#search[open]").count(), 1, JSON.stringify(init))
  }

  // Missing query shows feedback and Escape closes dialog
  await field.fill("doesNotExistInJpLawDocs")
  await page.locator("#feedback").getByText("No results", { exact: false }).waitFor()
  await page.keyboard.press("Escape")
  assert.equal(await page.locator("dialog[open]").count(), 0)
})

test("mobile screenshot lightbox and drawer navigation to Japanese guide", async t => {
  const page = await fixture(t, { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true })
  await page.goto(site)
  const shot = page.locator(".frames .screenshot")
  await shot.locator("img").evaluate(img => img.decode())
  await shot.tap()
  const large = page.locator("#photo[open] img")
  await large.evaluate(img => img.decode())
  assert.match(await large.getAttribute("alt"), /星灯法/)
  await page.getByRole("button", { name: "Close screenshot" }).tap()
  assert.equal(await page.locator("#photo[open]").count(), 0)

  // Open mobile drawer and navigate to 日本語ガイド
  await page.getByRole("button", { name: "Open navigation" }).tap()
  await page.locator("#mobile-nav").getByRole("link", { name: "日本語ガイド", exact: true }).tap()
  await page.waitForURL(site + "ja/")
  assert.equal(await page.locator("#mobile-nav").isVisible(), false)
  assert.equal(await page.locator("html").getAttribute("lang"), "ja")

  // Screenshot lightbox works inside the Japanese guide too
  await page.locator("article .screenshot").tap()
  await large.evaluate(img => img.decode())
  assert.match(await large.getAttribute("alt"), /chart\.jplaw/)
  await page.getByRole("button", { name: "Close screenshot" }).tap()
})

test("every guide fits a 320px phone viewport without horizontal overflow", async t => {
  const page = await fixture(t, { viewport: { width: 320, height: 700 }, colorScheme: "dark" })
  for (const { slug } of pages) {
    await page.goto(site + (slug ? slug + "/" : ""))
    const width = await page.evaluate(async () => {
      await document.fonts.ready
      return document.documentElement.scrollWidth
    })
    assert.equal(width, 320, slug || "home")
  }
})
