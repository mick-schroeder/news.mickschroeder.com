// Fetches every live feed once. Skipped unless TEST_LIVE_FEEDS is set, so
// `pnpm check` and CI never depend on other sites being up:
//   TEST_LIVE_FEEDS=1 node --test test/feeds.test.ts
import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parse as parseCsv } from "csv-parse/sync"
import { feeds, runFeed } from "../pipeline/lib/feeds/index.ts"
import { fetchBody } from "../pipeline/lib/feeds/http.ts"
import { BUNDLES_URL, RULES } from "../pipeline/lib/feeds/palewire.ts"
import { readJson } from "../pipeline/lib/sites.ts"
import type { Tag } from "../pipeline/lib/types.ts"
import { isWebUrl } from "../pipeline/lib/url.ts"

const tagIds = readJson<Tag[]>("tags.json").map((tag) => tag.id)

describe("live feeds", { skip: !process.env["TEST_LIVE_FEEDS"] }, () => {
  for (const feed of feeds) {
    it(`gets news sites from ${feed.id}`, { timeout: 60_000 }, async () => {
      const links = await runFeed(feed)
      assert.ok(links.length > 20, `${links.length} links`)
      for (const link of links) {
        assert.equal(typeof link.title, "string")
        assert.ok(isWebUrl(link.url), link.url)
        for (const tag of link.tags ?? []) assert.ok(tagIds.includes(tag), tag)
      }
    })
  }

  it("only uses palewire bundles that exist", { timeout: 60_000 }, async () => {
    const rows: { slug: string }[] = parseCsv(
      (await fetchBody(BUNDLES_URL, "csv")) as string,
      { columns: true }
    )
    const slugs = rows.map((row) => row.slug)
    for (const rule of RULES) {
      if (rule.bundle) assert.ok(slugs.includes(rule.bundle), rule.bundle)
      for (const tag of rule.tags) assert.ok(tagIds.includes(tag), tag)
    }
  })
})
