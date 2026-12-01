import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import * as editor from "../pipeline/lib/editor.ts"
import { feeds, runFeed } from "../pipeline/lib/feeds/index.ts"
import { fetchBody } from "../pipeline/lib/feeds/http.ts"
import { parse as parsePalewire } from "../pipeline/lib/feeds/palewire.ts"
import { publishData, similarIds } from "../pipeline/lib/publish.ts"
import { checkShrink } from "../pipeline/lib/validate.ts"
import {
  makeId,
  parseIgnore,
  parseRejected,
  readJson,
  SiteIndex,
} from "../pipeline/lib/sites.ts"
import type {
  Feed,
  Site,
  Source,
  StoredSite,
  Tag,
  Tier,
  Verdict,
} from "../pipeline/lib/types.ts"
import {
  domainOf,
  homepageOf,
  isWebUrl,
  siteUrl,
  urlKey,
} from "../pipeline/lib/url.ts"
import {
  applySeed,
  checkPublished,
  derivedTags,
  finishSites,
  listSite,
  updateRetirement,
} from "../pipeline/sources.ts"
import { tagColorNames } from "../src/lib/tag-colors.ts"

const tags = readJson<Tag[]>("tags.json")
const tiers = readJson<Tier[]>("tiers.json")
const tagIds = tags.map((tag) => tag.id)
const feed = (id: string) => feeds.find((feed) => feed.id === id)!

const unique = <T>(items: T[], key: (item: T) => unknown = (item) => item) =>
  new Set(items.map(key)).size === items.length

/** A site during a run, with defaults for the fields a test doesn't care about. */
const site = (fields: Partial<Site> = {}): Site => ({
  title: "Site",
  url: "https://example.com/",
  tags: [],
  feeds: [],
  feedTags: [],
  known: false,
  accepted: false,
  ...fields,
})

const verdict = (url: string, fields: Partial<Verdict> = {}): Verdict => ({
  url,
  verdict: "include",
  title: "",
  description: "",
  tier: "B",
  tags: [],
  duplicateOf: null,
  reason: "",
  ...fields,
})

describe("urls", () => {
  it("only accepts http(s) links", () => {
    assert.equal(isWebUrl("http://arstechnica.com"), true)
    for (const url of [
      "javascript:alert(1)",
      "vbscript:x",
      "file:///etc/passwd",
      "ftp://example.com/",
      "not a url",
    ]) {
      assert.equal(isWebUrl(url), false, url)
    }
  })

  it("treats www and trailing slashes as the same site", () => {
    assert.equal(
      urlKey("https://www.bbc.co.uk/news/"),
      urlKey("https://bbc.co.uk/news")
    )
    assert.notEqual(
      urlKey("https://bbc.co.uk/news"),
      urlKey("https://bbc.co.uk/sport")
    )
    assert.equal(
      urlKey("https://www.dailymail.com/ushome/index.html"),
      urlKey("https://dailymail.com/ushome/")
    )
    assert.notEqual(
      urlKey("https://www.dailymail.com/ushome/index.html"),
      urlKey("https://dailymail.com/home/index.html")
    )
  })

  it("cleans feed links into site URLs", () => {
    assert.equal(siteUrl("http://arstechnica.com"), "https://arstechnica.com/")
    assert.equal(
      siteUrl("https://www.bbc.co.uk/news/?ref=x#top"),
      "https://www.bbc.co.uk/news/"
    )
    assert.equal(
      siteUrl("https://current.org/2026/11/some-story/"),
      "https://current.org/"
    )
    assert.equal(
      siteUrl("https://www.dailymail.com/ushome/index.html"),
      "https://www.dailymail.com/ushome/index.html"
    )
    assert.equal(
      homepageOf("http://www.bbc.co.uk/news/world-123"),
      "https://www.bbc.co.uk/"
    )
  })

  it("finds the registrable domain", () => {
    assert.equal(domainOf("https://online.wsj.com/home-page"), "wsj.com")
    assert.equal(domainOf("http://news.bbc.co.uk/default.stm"), "bbc.co.uk")
  })
})

describe("sites", () => {
  it("makes readable, unique ids", () => {
    const taken = new Set<string>()
    assert.equal(makeId("https://www.nytimes.com/", taken), "nytimes")
    assert.equal(makeId("https://nytimes.com/", taken), "nytimes-2")
    assert.equal(
      makeId("https://news.ycombinator.com/", taken),
      "news-ycombinator"
    )
    assert.equal(makeId("https://www.bbc.co.uk/news", taken), "bbc")
    assert.equal(makeId("https://www1.folha.uol.com.br/", taken), "folha-uol")
    assert.equal(makeId("https://english.elpais.com/", taken), "elpais")
    assert.equal(
      makeId("https://en.wikipedia.org/wiki/Portal:Current_events", taken),
      "wikipedia"
    )
    assert.equal(
      makeId("https://politics.co.uk/", taken, ["politics"]),
      "politics-co-uk"
    )
  })

  it("matches links by URL, then host, then a domain with one site", () => {
    const sites = new SiteIndex<{ id: string; url: string }>()
    for (const [id, url] of [
      ["bbc", "https://www.bbc.co.uk/news"],
      ["wsj", "https://www.wsj.com/"],
      ["mail-gb", "https://www.dailymail.com/home/index.html"],
      ["mail-us", "https://www.dailymail.com/ushome/index.html"],
    ] as const) {
      sites.add({ id, url })
    }
    const found = (url: string) => sites.find(url)?.id

    assert.equal(found("https://bbc.co.uk/news/"), "bbc")
    assert.equal(found("https://www.bbc.co.uk/"), "bbc")
    assert.equal(found("https://news.bbc.co.uk/default.stm"), "bbc")
    assert.equal(found("https://online.wsj.com/home-page"), "wsj")
    assert.equal(found("https://www.dailymail.com/"), "mail-gb")
    assert.equal(found("https://www.dailymail.com/news/index.html"), undefined)
    assert.equal(found("https://example.com/"), undefined)
  })

  it("doesn't match a feed's link to a site the same feed listed", () => {
    const sites = new SiteIndex<{ id: string; url: string; feeds: string[] }>()
    sites.add({
      id: "yahoo-gb",
      url: "https://uk.news.yahoo.com/",
      feeds: ["newzit"],
    })

    assert.equal(sites.find("https://www.yahoo.com/", "newzit"), undefined)
    assert.equal(sites.find("https://www.yahoo.com/", "drudge")?.id, "yahoo-gb")
  })

  it("ignores schemes, hosts with subdomains, and path prefixes", () => {
    const isIgnored = parseIgnore(
      "# comment\nmailto:\nhttps://facebook.com/\nhttps://bbc.co.uk/sport\n"
    )
    assert.equal(isIgnored("mailto:someone@example.com"), true)
    assert.equal(isIgnored("https://m.facebook.com/page"), true)
    assert.equal(isIgnored("https://www.bbc.co.uk/sport/football"), true)
    assert.equal(isIgnored("https://www.bbc.co.uk/sports"), false)
    assert.equal(isIgnored("https://www.bbc.co.uk/news"), false)
  })

  it("matches rejected sites exactly, without subdomains", () => {
    const isRejected = parseRejected("https://www.yahoo.com/  # a portal\n")
    assert.equal(isRejected("https://yahoo.com"), true)
    assert.equal(isRejected("https://sports.yahoo.com/"), false)
  })
})

describe("editor", () => {
  type Judged = { url: string; seeded?: boolean }
  // Batch JSON sits after the site list in the user message.
  const judged = (content: string): Judged[] =>
    JSON.parse(content.split("## Sites to judge\n\n")[1]!)
  const known = site({
    url: "https://abcnews.go.com",
    title: "ABC News",
    tier: "A",
    known: true,
  })
  const newSite = (url: string, title: string, fields: Partial<Site> = {}) =>
    site({ url, title, feeds: ["drudge"], ...fields })

  it("only uses tags the editor may choose", () => {
    const ids = editor.choosableTags(tags).map((tag) => tag.id)
    assert.ok(ids.includes("news"))
    assert.ok(!ids.includes("sponsor"))
    assert.ok(!ids.includes("newzit"))
    assert.ok(ids.includes("british"))
    assert.ok(!ids.includes("popular"))
    assert.ok(ids.includes("international"))
  })

  it("asks only about new sites, and keeps only sensible answers", async () => {
    const sites = [
      known,
      newSite("https://www.bloomberg.com/", "Bloomberg"),
      newSite("https://trends.google.com/", "trends.google.com"),
    ]
    let asked: string[] = []
    const { verdicts, problems } = await editor.evaluate(
      sites,
      tags,
      async (_system, content) => {
        asked = judged(content).map((site) => site.url)
        return {
          sites: [
            verdict("https://www.bloomberg.com/", {
              title: "Bloomberg",
              description: "Business news.",
              tags: ["business"],
            }),
            verdict("https://trends.google.com/", {
              verdict: "reject",
              duplicateOf: "https://not-in-the-list.com/",
              reason: "not a news site",
            }),
            verdict("https://never-asked.com/"),
          ],
        }
      }
    )
    assert.deepEqual(problems, [])
    assert.deepEqual(asked, [
      "https://www.bloomberg.com/",
      "https://trends.google.com/",
    ])
    assert.deepEqual(
      [...verdicts.keys()],
      ["https://www.bloomberg.com/", "https://trends.google.com/"]
    )
    assert.equal(verdicts.get("https://trends.google.com/")!.duplicateOf, null)
  })

  it("asks about the sites it is given, known ones too", async () => {
    let asked: string[] = []
    await editor.evaluate(
      [known, newSite("https://www.bloomberg.com/", "Bloomberg")],
      tags,
      async (_system, content) => {
        asked = judged(content).map((site) => site.url)
        return null
      },
      [known]
    )
    assert.deepEqual(asked, [known.url])
  })

  it("tells the AI which sites are seeded", async () => {
    let asked: Judged[] = []
    const seeded = { ...known, seeded: true }
    const bloomberg = newSite("https://www.bloomberg.com/", "Bloomberg")
    await editor.evaluate(
      [seeded, bloomberg],
      tags,
      async (_system, content) => {
        asked = judged(content)
        return null
      },
      [seeded, bloomberg]
    )
    assert.deepEqual(
      asked.map((site) => site.seeded),
      [true, undefined]
    )
  })

  it("refreshes stored sites, keeping ids and titles", () => {
    const stored: StoredSite = {
      id: "abc",
      title: "ABC News",
      url: "https://abc.com/",
      tier: "B",
      tags: ["news"],
    }
    const fresh = site({
      id: "hn",
      title: "Hacker News",
      url: "https://news.ycombinator.com/",
      seeded: true,
    })
    const picked: StoredSite = {
      id: "me",
      title: "Me",
      url: "https://me.com/",
      tags: ["sponsor"],
    }
    const answer = (url: string, fields: Partial<Verdict> = {}) =>
      [
        url,
        verdict(url, {
          title: "X",
          description: "D",
          tier: "A",
          tags: ["tech"],
          ...fields,
        }),
      ] as const
    const { next, report } = editor.applyRefresh(
      [stored, picked],
      [
        site({ ...stored, known: true }),
        fresh,
        site({ ...picked, seeded: true }),
      ],
      new Map([
        answer(stored.url),
        answer(fresh.url, { tier: "C" }),
        answer(picked.url, { verdict: "reject", reason: "personal site" }),
      ])
    )
    assert.deepEqual(next, [
      {
        id: "abc",
        title: "ABC News",
        url: "https://abc.com/",
        tier: "A",
        description: "D",
        tags: ["tech"],
      },
      picked,
    ])
    assert.deepEqual(report.unanswered, ["me"])
    assert.deepEqual(report.wouldReject, [])
  })

  it("keeps hand-applied tags on refresh", () => {
    const picked: StoredSite = {
      id: "me",
      title: "Me",
      url: "https://me.com/",
      tags: ["sponsor"],
    }
    const { next } = editor.applyRefresh(
      [picked],
      [site(picked)],
      new Map([
        [
          picked.url,
          verdict(picked.url, {
            title: "Me",
            description: "D",
            tier: "D",
            tags: ["news"],
          }),
        ],
      ])
    )
    assert.deepEqual(next[0]!.tags, ["sponsor", "news"])
  })

  it("asks about kept sites without a tier", async () => {
    let asked: string[] = []
    const untiered = site({
      url: "https://news.ycombinator.com/",
      title: "Hacker News",
      known: true,
      seeded: true,
    })
    await editor.evaluate([known, untiered], tags, async (_system, content) => {
      asked = judged(content).map((site) => site.url)
      return null
    })
    assert.deepEqual(asked, [untiered.url])
  })

  it("only fills in a kept site, never rejects it", () => {
    const seeded = () =>
      site({
        url: "https://me.com/",
        title: "Mick",
        tags: ["sponsor"],
        known: true,
        seeded: true,
        accepted: true,
      })
    const answer = (fields: Partial<Verdict>) =>
      new Map([
        [
          "https://me.com/",
          verdict("https://me.com/", {
            title: "Other",
            description: "D",
            tier: "C",
            tags: ["tech"],
            ...fields,
          }),
        ],
      ])

    const rejected = seeded()
    assert.deepEqual(
      editor.applyVerdicts(
        [rejected],
        answer({ verdict: "reject", reason: "personal site" })
      ),
      []
    )
    assert.equal(rejected.accepted, true)

    const filled = seeded()
    editor.applyVerdicts([filled], answer({}))
    const { title, tier, description, tags: filledTags } = filled
    assert.deepEqual(
      { title, tier, description, tags: filledTags },
      { title: "Mick", tier: "C", description: "D", tags: ["sponsor"] }
    )
  })

  it("reports a failed AI call", async () => {
    const sites = [newSite("https://www.bloomberg.com/", "Bloomberg")]
    const { verdicts, problems } = await editor.evaluate(
      sites,
      tags,
      async () => {
        throw new Error("down")
      }
    )
    assert.equal(verdicts.size, 0)
    assert.deepEqual(problems, ["editor: batch failed: down"])
  })

  it("reports a batch with no answer", async () => {
    const sites = [newSite("https://www.bloomberg.com/", "Bloomberg")]
    const { problems } = await editor.evaluate(sites, tags, async () => null)
    assert.deepEqual(problems, ["editor: batch of 1 got no answer"])
  })

  it("keeps the duplicate more feeds list", () => {
    const wsj = newSite("https://www.wsj.com/", "WSJ", {
      feeds: ["newzit", "techmeme", "drudge"],
    })
    const online = newSite("https://online.wsj.com/", "WSJ", {
      feeds: ["drudge"],
    })
    const msnbc = newSite("https://www.msnbc.com/", "MSNBC")
    const msNow = newSite("https://www.ms.now/", "MS NOW")
    const duplicate = (url: string, duplicateOf: string | null) =>
      [url, verdict(url, { duplicateOf })] as const

    const rejections = editor.applyVerdicts(
      [wsj, online, msnbc, msNow],
      new Map([
        duplicate(wsj.url, online.url),
        duplicate(online.url, null),
        duplicate(msnbc.url, msNow.url),
        duplicate(msNow.url, msnbc.url),
      ])
    )
    assert.deepEqual(
      rejections.map((r) => r.url),
      [online.url, msnbc.url]
    )
    assert.equal(wsj.accepted, true)
    assert.equal(msNow.accepted, true)
  })

  it("applies includes, rejections and duplicates", () => {
    const bloomberg = newSite("https://www.bloomberg.com/", "BLOOMBERG")
    const trends = newSite("https://trends.google.com/", "trends.google.com")
    const abc = newSite("https://abcnews.com/", "ABCNEWS", { accepted: true })

    const rejections = editor.applyVerdicts(
      [known, bloomberg, trends, abc],
      new Map([
        [
          bloomberg.url,
          verdict(bloomberg.url, {
            title: "Bloomberg",
            description: "Business news.",
            tier: "A",
            tags: ["business", "american"],
          }),
        ],
        [
          trends.url,
          verdict(trends.url, { verdict: "reject", reason: "not a news site" }),
        ],
        [abc.url, verdict(abc.url, { duplicateOf: known.url })],
      ])
    )

    const { accepted, title, description, tier } = bloomberg
    assert.deepEqual(
      { accepted, title, description, tier, tags: bloomberg.tags },
      {
        accepted: true,
        title: "Bloomberg",
        description: "Business news.",
        tier: "A",
        tags: ["business", "american"],
      }
    )
    assert.equal(trends.accepted, false)
    assert.equal(abc.accepted, false)
    assert.deepEqual(rejections, [
      { url: trends.url, reason: "not a news site" },
      { url: abc.url, reason: `duplicate of ${known.url}` },
    ])
  })
})

describe("data", () => {
  it("has valid tags", () => {
    assert.ok(unique(tagIds))
    for (const tag of tags) {
      assert.match(tag.id, /^[a-z0-9]+(-[a-z0-9]+)*$/)
      assert.equal(typeof tag.title, "string")
      assert.equal(typeof tag.kind, "string")
      if (tag.feed !== undefined) {
        assert.ok(
          feeds.some((feed) => feed.id === tag.feed),
          tag.id
        )
      }
      if (tag.url !== undefined) assert.match(tag.url, /^https:\/\/[^\s]+$/)
      // The site maps these Tailwind colour names to tile fills.
      if (tag.color !== undefined || tag.kind === "topic") {
        assert.ok(
          (tagColorNames as readonly string[]).includes(tag.color ?? ""),
          tag.id
        )
      }
      // ISO 3166-1 alpha-2, for the site's flag icons.
      if (tag.country !== undefined) assert.match(tag.country, /^[A-Z]{2}$/)
    }
  })

  it("has valid tiers", () => {
    // The site's Tier type and colours expect exactly these, best first.
    assert.deepEqual(
      tiers.map((tier) => tier.id),
      ["S", "A", "B", "C", "D", "E", "F"]
    )
    for (const tier of tiers) {
      assert.equal(typeof tier.title, "string")
      assert.equal(typeof tier.description, "string")
    }
  })

  it("briefs the editor on every tier", () => {
    const prompt = readFileSync(editor.PROMPT_PATH, "utf8")
    for (const id of editor.TIERS) {
      assert.match(prompt, new RegExp(`^\\s*- ${id}: `, "m"))
    }
  })

  it("has no site both listed and retired", () => {
    const sources = readJson<StoredSite[]>("sources.json")
    const retired = readJson<StoredSite[]>("retired.json")
    const overlap = (key: (site: StoredSite) => string) => {
      const listed = new Set(sources.map(key))
      return retired.map(key).filter((value) => listed.has(value))
    }
    assert.deepEqual(
      overlap((site) => site.id),
      []
    )
    assert.deepEqual(
      overlap((site) => urlKey(site.url)),
      []
    )
  })

  it("gives every listed site a topic tag", () => {
    const ofKind = (kind: string) =>
      tags.filter((tag) => tag.kind === kind).map((tag) => tag.id)
    const topics = ofKind("topic")
    const sponsors = ofKind("sponsor")
    const missing = readJson<StoredSite[]>("sources.json").filter(
      (site) =>
        !site.tags?.some((tag) => sponsors.includes(tag)) &&
        !site.tags?.some((tag) => topics.includes(tag))
    )
    assert.deepEqual(
      missing.map((site) => site.id),
      []
    )
  })

  for (const name of ["sources.json", "seed.json", "retired.json"]) {
    it(`has valid sites in ${name}`, () => {
      const sites = readJson<StoredSite[]>(name)
      assert.ok(
        unique(sites, (site) => site.id),
        "unique ids"
      )
      assert.ok(
        unique(sites, (site) => urlKey(site.url)),
        "unique urls"
      )
      for (const site of sites) {
        assert.match(site.id, /^[a-z0-9]+(-[a-z0-9]+)*$/)
        assert.equal(typeof site.title, "string")
        assert.ok(isWebUrl(site.url), site.url)
        if (site.tier !== undefined) assert.ok(editor.TIERS.includes(site.tier))
        for (const tag of site.tags ?? []) assert.ok(tagIds.includes(tag), tag)
      }
    })
  }
})

describe("listing", () => {
  const newSite = (fields: Partial<Site> = {}) =>
    site({ title: "Old", ...fields })

  it("doesn't accept a new site from a trusted feed without the editor", () => {
    const listed = newSite()
    listSite(
      listed,
      { id: "newzit", trusted: true },
      { title: "Newzit Title", tags: ["news"] }
    )
    assert.equal(listed.accepted, false)
    assert.equal(listed.trusted, true)
  })

  it("doesn't give a rejected site's id away", () => {
    const rejected = newSite({ url: "https://foo.com/" })
    const accepted = newSite({
      url: "https://www.foo.com/news",
      accepted: true,
    })
    finishSites([rejected, accepted], tags)
    assert.equal(accepted.id, "foo")
    assert.equal(rejected.id, undefined)
  })

  it("derives feed tags", () => {
    assert.deepEqual(derivedTags({ feeds: ["newzit"] }, tags), ["newzit"])
    assert.deepEqual(derivedTags({ feeds: [] }, tags), [])
    assert.deepEqual(derivedTags({ feeds: ["palewire"] }, tags), [
      "news-homepages",
    ])
  })

  it("keeps the first trusted feed's title", () => {
    const listed = newSite()
    listSite(
      listed,
      { id: "drudge", trusted: false },
      { title: "Drudge Title" }
    )
    listSite(listed, { id: "newzit", trusted: true }, { title: "Newzit Title" })
    listSite(
      listed,
      { id: "brutalist", trusted: true },
      { title: "Brutalist Title" }
    )
    assert.equal(listed.title, "Newzit Title")
    assert.deepEqual(listed.feeds, ["drudge", "newzit", "brutalist"])
  })
})

describe("publishing", () => {
  const good: Source = {
    id: "foo",
    title: "Foo",
    url: "https://foo.com/",
    description: "Foo news.",
    tier: "B",
    tags: ["news"],
  }
  const storedSources = () =>
    readJson<StoredSite[]>("sources.json").map(
      ({ id, title, url, description, tier, tags }) =>
        ({ id, title, url, description, tier, tags }) as Source
    )

  it("drops sites the site build would reject", () => {
    const sites = [
      good,
      { ...good, id: "blank", title: " " },
      { ...good, id: "http", url: "http://foo.com/" },
      { ...good, id: "untagged", tags: [] },
      { ...good, id: "odd", tags: ["nope"] },
    ]
    const { valid, problems } = checkPublished(sites, tags)
    assert.deepEqual(valid, [good])
    assert.equal(problems.length, 4)
  })

  it("passes every stored site", () => {
    assert.deepEqual(checkPublished(storedSources(), tags).problems, [])
  })

  it("adds icons, similar sources and order", () => {
    const sites = [
      {
        ...good,
        id: "a",
        url: "https://www.a.com/",
        tags: ["news", "american"],
      },
      { ...good, id: "b", url: "https://b.com/", tags: ["news", "american"] },
      { ...good, id: "c", url: "https://c.com/", tags: ["news"], tier: "F" },
      { ...good, id: "d", url: "https://d.com/", tags: ["sports"] },
    ]
    const published = publishData(sites, tags, tiers)
    assert.equal(
      published.sources[0]!.icon,
      "https://www.google.com/s2/favicons?domain=www.a.com&sz=64"
    )
    assert.deepEqual(
      published.sources.map((site) => site.similar),
      [["b", "c"], ["a", "c"], ["a", "b"], []]
    )
    assert.deepEqual(
      published.tags.map((tag) => tag.id),
      tagIds.filter((id) => ["news", "american", "sports"].includes(id))
    )
    assert.deepEqual(
      published.tags.map((tag) => tag.order),
      [0, 1, 2]
    )
    assert.deepEqual(
      published.tiers.map((tier) => [tier.id, tier.order]),
      tiers.map((tier, order) => [tier.id, order])
    )
  })

  it("publishes a consistent contract from the stored data", () => {
    const { sources, tags: used } = publishData(storedSources(), tags, tiers)
    const ids = sources.map((site) => site.id)
    const usedIds = used.map((tag) => tag.id)
    assert.ok(unique(ids))
    assert.ok(unique(sources, (site) => urlKey(site.url)))
    for (const site of sources) {
      assert.ok(site.tags.every((tag) => usedIds.includes(tag)))
      assert.ok(site.similar.length <= 6)
      assert.ok(!site.similar.includes(site.id))
      assert.ok(site.similar.every((id) => ids.includes(id)))
    }
    assert.ok(
      usedIds.every((id) => sources.some((site) => site.tags.includes(id)))
    )
  })

  it("ranks similar sources by shared topics first", () => {
    const source = { id: "x", tier: "B", tags: ["news", "politics"] }
    const sites = [
      source,
      { id: "one", title: "One", tier: "B", tags: ["news"] },
      { id: "two", title: "Two", tier: "C", tags: ["news", "politics"] },
    ]
    assert.deepEqual(similarIds(source, sites, tags), ["two", "one"])
  })
})

describe("shrink guard", () => {
  it("allows small drops and any growth", () => {
    checkShrink(300, 330, 0.1)
    checkShrink(297, 330, 0.1)
    checkShrink(400, 330, 0.1)
  })

  it("refuses to lose more than the allowed share", () => {
    assert.throws(() => checkShrink(296, 330, 0.1), /from 330 to 296/)
    assert.throws(() => checkShrink(0, 330, 0.1))
  })
})

describe("retirement", () => {
  const now = new Date("2026-11-12T06:00:00.000Z")
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString()
  const stored = (fields: Partial<Site> = {}) =>
    site({ id: "a", known: true, ...fields })

  it("flags an unlisted site with the run time", () => {
    const sites = [stored()]
    assert.deepEqual(updateRetirement(sites, { now }).flagged, ["a"])
    assert.equal(sites[0]!.flaggedForRetiringAt, now.toISOString())
  })

  it("keeps the first flag time", () => {
    const sites = [stored({ flaggedForRetiringAt: daysAgo(10) })]
    updateRetirement(sites, { now })
    assert.equal(sites[0]!.flaggedForRetiringAt, daysAgo(10))
  })

  it("clears the flag when a feed lists the site", () => {
    const sites = [
      stored({ feeds: ["newzit"], flaggedForRetiringAt: daysAgo(10) }),
    ]
    assert.deepEqual(updateRetirement(sites, { now }).cleared, ["a"])
    assert.equal(sites[0]!.flaggedForRetiringAt, undefined)
  })

  it("retires after 90 days flagged", () => {
    const sites = [
      stored({ id: "old", flaggedForRetiringAt: daysAgo(90) }),
      stored({ id: "new", flaggedForRetiringAt: daysAgo(89) }),
    ]
    assert.deepEqual(updateRetirement(sites, { now, days: 90 }).retired, [
      "old",
    ])
    assert.equal(sites[0]!.retired, true)
    assert.equal(sites[0]!.retiredAt, now.toISOString())
    assert.ok(!sites[1]!.retired)
  })

  it("retires at most perRun a run, oldest flag first", () => {
    const sites = [
      stored({ id: "b", flaggedForRetiringAt: daysAgo(95) }),
      stored({ id: "a", flaggedForRetiringAt: daysAgo(99) }),
      stored({ id: "c", flaggedForRetiringAt: daysAgo(91) }),
    ]
    const changes = updateRetirement(sites, { now, days: 90, perRun: 2 })
    assert.deepEqual(changes.retired, ["a", "b"])
    assert.deepEqual(changes.held, ["c"])
    assert.ok(!sites[2]!.retired)
  })

  it("restores a retired site a feed lists again", () => {
    const sites = [
      stored({
        feeds: ["drudge"],
        retired: true,
        flaggedForRetiringAt: daysAgo(200),
        retiredAt: daysAgo(110),
      }),
    ]
    assert.deepEqual(updateRetirement(sites, { now }).restored, ["a"])
    assert.equal(sites[0]!.retired, false)
    assert.equal(sites[0]!.flaggedForRetiringAt, undefined)
    assert.equal(sites[0]!.retiredAt, undefined)
  })

  it("never flags a seeded site, and restores a retired one", () => {
    const sites = [
      stored({ id: "seeded", seeded: true }),
      stored({
        id: "back",
        seeded: true,
        retired: true,
        retiredAt: daysAgo(5),
      }),
    ]
    const changes = updateRetirement(sites, { now })
    assert.deepEqual(changes.flagged, [])
    assert.deepEqual(changes.restored, ["back"])
  })

  it("doesn't flag new sites on a night a feed failed", () => {
    const sites = [
      stored({ id: "quiet" }),
      stored({
        id: "back",
        feeds: ["newzit"],
        flaggedForRetiringAt: daysAgo(3),
      }),
    ]
    const changes = updateRetirement(sites, { now, feedFailed: true })
    assert.deepEqual(changes.flagged, [])
    assert.deepEqual(changes.cleared, ["back"])
  })

  it("leaves sites found tonight alone", () => {
    const sites = [stored({ known: false })]
    assert.deepEqual(updateRetirement(sites, { now }).flagged, [])
  })

  it("lets seed.json match and mark a retired site", () => {
    const [match] = applySeed(
      [
        {
          id: "gone",
          title: "Gone",
          url: "https://gone.example/",
          retired: true,
        },
      ],
      [{ id: "gone", title: "Gone", url: "https://gone.example/" }]
    )
    assert.equal(match!.retired, true)
    assert.equal(match!.seeded, true)
  })
})

describe("feeds", () => {
  it("retries a timeout or 5xx once, but not a 4xx", async () => {
    const realFetch = globalThis.fetch
    const answers: (Error | number)[] = []
    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      const answer = answers.shift()!
      if (answer instanceof Error) throw answer
      return new Response("ok", { status: answer })
    }) as typeof fetch
    const get = () =>
      fetchBody("https://example.com/", "html", { retryDelay: 0 })
    try {
      answers.push(new Error("The operation was aborted due to timeout"), 200)
      assert.equal(await get(), "ok")
      assert.equal(calls, 2)

      calls = 0
      answers.push(503, 503)
      await assert.rejects(get(), /503/)
      assert.equal(calls, 2)

      calls = 0
      answers.push(404)
      await assert.rejects(get(), /404/)
      assert.equal(calls, 1)
    } finally {
      globalThis.fetch = realFetch
    }
  })

  it("defines every feed the same way", () => {
    assert.ok(unique(feeds, (feed) => feed.id))
    for (const feed of feeds) {
      assert.equal(typeof feed.trusted, "boolean")
      assert.ok(["json", "xml", "html", "csv"].includes(feed.format))
      assert.ok(feed.pages.length > 0)
      for (const tag of [feed, ...feed.pages].flatMap(
        (each) => each.tags ?? []
      )) {
        assert.ok(tagIds.includes(tag), tag)
      }
    }
  })

  it("adds feed and page tags to every link", async () => {
    const test: Pick<Feed, "tags" | "pages" | "parse"> = {
      tags: ["news"],
      pages: [{ url: "a", tags: ["tech"] }, { url: "b" }],
      parse: (body) => [
        { title: String(body), url: `https://${body}.com/`, tags: ["sports"] },
      ],
    }
    const links = await runFeed(test, async (url) => url)
    assert.deepEqual(
      links.map((link) => link.tags),
      [
        ["news", "tech", "sports"],
        ["news", "sports"],
      ]
    )
  })

  it("reads Newzit editions as region tags", () => {
    assert.deepEqual(
      feed("newzit").parse([
        { name: "BBC", url: "https://www.bbc.co.uk/news", geo: "gb" },
        { name: "CNN", url: "https://www.cnn.com/us", geo: "us" },
      ]),
      [
        { title: "BBC", url: "https://www.bbc.co.uk/news", tags: ["british"] },
        { title: "CNN", url: "https://www.cnn.com/us", tags: ["american"] },
      ]
    )
  })

  it("reads one site per Brutalist source block", () => {
    const block = (name: string, urls: string[]) =>
      `<div><h3><a href="/source/x">${name}</a></h3><ul>` +
      urls
        .map((url) => `<li><a href="${url}">Headline</a> [1h]</li>`)
        .join("") +
      "</ul></div>"
    const html =
      block("BBC", ["https://www.bbc.co.uk/a", "https://www.bbc.co.uk/b"]) +
      block("Hacker News", [
        "https://github.com/a",
        "https://example.com/b",
        "https://nytimes.com/c",
      ])

    assert.deepEqual(feed("brutalist").parse(html), [
      { title: "BBC", url: "https://www.bbc.co.uk/" },
    ])
  })

  it("reads a Techmeme leaderboard", () => {
    const xml = `<?xml version="1.0" encoding="ISO-8859-1"?><opml><body>
      <outline text="Bloomberg" type="rss" htmlUrl="https://www.bloomberg.com/" xmlUrl="https://x/rss"/>
      <outline text="Tom&apos;s Hardware" type="link" url="https://www.tomshardware.com/"/>
    </body></opml>`

    assert.deepEqual(feed("techmeme").parse(xml), [
      { title: "Bloomberg", url: "https://www.bloomberg.com/" },
      { title: "Tom's Hardware", url: "https://www.tomshardware.com/" },
    ])
  })

  it("reads every outbound Drudge link as a site", () => {
    const html = `
      <A HREF="https://www.nytimes.com/2026/11/12/us/story.html">Big story about things...</A><HR>
      <A HREF="https://qz.com/texas-grid-story-111126">Texas Grid Boss Wants Data Centers...</A><HR>
      <A HREF="http://www.nytimes.com">NY TIMES</a> <A HREF="https://www.nytimes.com/search?q=">WIRE</A><BR>
      <A HREF="http://www.dailymail.co.uk/home/index.html">[UK] DAILY MAIL</A><BR>
      <A HREF="http://www.drudgereportArchives.com/">ARCHIVES</A><BR>
      <A HREF="/quake.htm">DRUDGE QUAKE SHEET</A>
      <a href="mailto:drudge@drudgereport.com">EMAIL</a>`

    assert.deepEqual(feed("drudge").parse(html), [
      { title: "NY TIMES", url: "https://www.nytimes.com/", tags: [] },
      { title: "qz.com", url: "https://qz.com/", tags: [] },
      {
        title: "DAILY MAIL",
        url: "https://www.dailymail.co.uk/",
        tags: ["british"],
      },
    ])
  })

  it("imports palewire sites picked by rules, and marks the rest enrichOnly", () => {
    const body =
      "twitter,url,name,location,timezone,country,language,bundle,wait,no_adguard\n" +
      "rtenews,https://www.rte.ie/,RTE,Dublin,Europe/Dublin,IE,en,,,\n" +
      "cnn,https://www.cnn.com,CNN,Atlanta,America/New_York,US,en,us-national|us-left-wing,,\n" +
      "localpaper,https://example.com,Local Paper,Town,America/Chicago,US,en,gannett,,\n" +
      "guardian,https://www.theguardian.com/,The Guardian,London,Europe/London,GB,en,,,\n"
    const rules = [
      { country: "IE", tags: ["news"] },
      { bundle: "us-national", tags: ["news"] },
      { bundle: "us-left-wing", tags: ["politics"] },
    ]

    assert.deepEqual(parsePalewire(body, rules), [
      {
        title: "RTE",
        url: "https://www.rte.ie/",
        tags: ["irish", "news"],
        enrichOnly: false,
      },
      {
        title: "CNN",
        url: "https://www.cnn.com",
        tags: ["american", "news", "politics"],
        enrichOnly: false,
      },
      {
        title: "Local Paper",
        url: "https://example.com",
        tags: ["american"],
        enrichOnly: true,
      },
      {
        title: "The Guardian",
        url: "https://www.theguardian.com/",
        tags: ["british"],
        enrichOnly: true,
      },
    ])
  })
})
