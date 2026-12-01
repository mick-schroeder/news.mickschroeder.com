// Tonight's sources: gather every feed, match links to stored sites, retire
// sites no feed lists, have the AI editor judge new ones, then save.
import { isDeepStrictEqual } from "node:util"
import * as z from "zod"
import config from "./config.ts"
import * as anthropic from "./lib/anthropic.ts"
import { applyVerdicts, evaluate, TIERS, type Prompt } from "./lib/editor.ts"
import { feeds, runFeed } from "./lib/feeds/index.ts"
import {
  addRejected,
  loadIgnore,
  loadRejected,
  makeId,
  pickDefined,
  readJson,
  SiteIndex,
  union,
  writeJson,
} from "./lib/sites.ts"
import type {
  Feed,
  Link,
  Rejection,
  Site,
  Source,
  StoredSite,
  Tag,
} from "./lib/types.ts"
import { isWebUrl, siteUrl, urlKey } from "./lib/url.ts"

const FIELDS = ["id", "title", "url", "description", "tier", "tags"] as const
// Stored in data/, never published.
const STORED = [...FIELDS, "flaggedForRetiringAt", "retiredAt"] as const
const DAY = 24 * 60 * 60 * 1000

type SeededSite = StoredSite & { retired?: boolean; seeded?: boolean }

/** A site's fields to store in data/. */
function storedFields(site: Site): StoredSite {
  return pickDefined(site, STORED) as StoredSite
}

// Feed tags are only hints for the editor; they're never published.
function sourceFields(site: Site): Source {
  return pickDefined(
    { ...site, tags: union(site.tags, site.derivedTags) },
    FIELDS
  ) as Source
}

// Same rules as the site's content collection (src/content.config.ts).
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
function publishedSchema(tags: Tag[]) {
  return z.object({
    id: slug,
    title: z.string().trim().min(1),
    url: z.url({ protocol: /^https$/ }),
    description: z.string().trim().min(1),
    tier: z.enum(TIERS),
    tags: z.array(z.enum(tags.map((tag) => tag.id))).min(1),
  })
}

// Drops sites that would fail the site's build.
export function checkPublished(sites: Source[], tags: Tag[]) {
  const schema = publishedSchema(tags)
  const valid = sites.filter((site) => schema.safeParse(site).success)
  const problems = sites
    .filter((site) => !valid.includes(site))
    .map((site) => `published: dropped invalid site ${site.id || site.url}`)
  return { valid, problems }
}

// Feed tags from the feeds that listed the site.
export function derivedTags(site: Pick<Site, "feeds">, tags: Tag[]) {
  return tags
    .filter((tag) => tag.feed && site.feeds.includes(tag.feed))
    .map((tag) => tag.id)
}

function fromStored(site: SeededSite): Site {
  return {
    ...pickDefined(site, STORED),
    tags: site.tags ?? [],
    feeds: [],
    feedTags: [],
    known: true,
    accepted: true,
    retired: Boolean(site.retired),
    seeded: Boolean(site.seeded),
  }
}

// seed.json overrides stored and retired sites, matched by id then URL.
export function applySeed(
  stored: SeededSite[],
  seed: StoredSite[]
): SeededSite[] {
  const sites = stored.map((site) => ({ ...site }))

  for (const entry of seed) {
    const fields = { ...pickDefined(entry, FIELDS), seeded: true }
    const match =
      sites.find((site) => site.id === entry.id) ??
      sites.find((site) => urlKey(site.url) === urlKey(entry.url))

    if (match) {
      Object.assign(match, fields)
    } else {
      sites.push(fields)
    }
  }
  return sites
}

// Only the editor accepts new sites; trusted feeds are a hint.
export function listSite(
  site: Site,
  feed: Pick<Feed, "id" | "trusted">,
  link: Pick<Link, "title" | "tags" | "enrichOnly">
) {
  const picks = feed.trusted && !link.enrichOnly
  // Prefer the first trusted feed's title.
  if (!site.known && picks && !site.trusted) {
    site.title = link.title
  }
  site.feeds = union(site.feeds, [feed.id])
  site.feedTags = union(site.feedTags, link.tags)
  site.trusted = Boolean(site.trusted) || picks
}

export type Retirement = {
  flagged: string[]
  cleared: string[]
  retired: string[]
  restored: string[]
  held: string[]
}

// Unlisted sites are flagged, then retired after RETIRE_AFTER_DAYS,
// at most RETIRE_PER_RUN a run, oldest flag first; the rest are held.
// Listed or seeded sites are cleared and restored.
export function updateRetirement(
  sites: Site[],
  {
    now,
    feedFailed = false,
    days = config.RETIRE_AFTER_DAYS,
    perRun = config.RETIRE_PER_RUN,
  }: { now: Date; feedFailed?: boolean; days?: number; perRun?: number }
): Retirement {
  const changes: Retirement = {
    flagged: [],
    cleared: [],
    retired: [],
    restored: [],
    held: [],
  }
  const stamp = now.toISOString()
  const due: Site[] = []

  for (const site of sites.filter((site) => site.known)) {
    const id = site.id ?? site.url
    if (site.feeds.length || site.seeded) {
      if (site.retired) {
        changes.restored.push(id)
      } else if (site.flaggedForRetiringAt) {
        changes.cleared.push(id)
      }
      Object.assign(site, {
        retired: false,
        flaggedForRetiringAt: undefined,
        retiredAt: undefined,
      })
    } else if (site.retired) {
      continue
    } else if (!site.flaggedForRetiringAt) {
      if (feedFailed) continue
      site.flaggedForRetiringAt = stamp
      changes.flagged.push(id)
    } else if (
      now.getTime() - new Date(site.flaggedForRetiringAt).getTime() >=
      days * DAY
    ) {
      due.push(site)
    }
  }

  const flagged = (site: Site) => site.flaggedForRetiringAt!
  const oldest = due.sort((a, b) =>
    flagged(a) < flagged(b) ? -1 : flagged(a) > flagged(b) ? 1 : 0
  )
  for (const site of oldest.slice(0, perRun)) {
    Object.assign(site, { retired: true, retiredAt: stamp })
    changes.retired.push(site.id ?? site.url)
  }
  changes.held = oldest.slice(perRun).map((site) => site.id ?? site.url)
  return changes
}

export async function gatherSites(problems: string[]) {
  const isIgnored = loadIgnore()
  const isRejected = loadRejected()
  const sites = new SiteIndex<Site>()

  const stored: SeededSite[] = [
    ...readJson<StoredSite[]>("sources.json"),
    ...readJson<StoredSite[]>("retired.json").map((site) => ({
      ...site,
      retired: true,
    })),
  ]
  for (const site of applySeed(stored, readJson("seed.json"))) {
    sites.add(fromStored(site))
  }

  for (const feed of feeds) {
    let links: Link[] = []
    try {
      links = await runFeed(feed)
      if (links.length < config.MIN_FEED_LINKS) {
        problems.push(
          `${feed.id}: ${links.length} sites, expected ${config.MIN_FEED_LINKS}+`
        )
      }
    } catch (error) {
      problems.push(`${feed.id}: ${(error as Error).message}`)
    }
    console.log({ feed: feed.id, count: links.length })

    for (const link of links) {
      if (!isWebUrl(link.url)) {
        continue
      }

      const url = siteUrl(link.url)
      if (isIgnored(url) || isRejected(url)) {
        continue
      }

      let site = sites.find(url, feed.id)
      if (!site) {
        if (link.enrichOnly) {
          continue
        }
        site = {
          title: link.title,
          url,
          tags: [],
          feeds: [],
          feedTags: [],
          known: false,
          accepted: false,
        }
        sites.add(site)
      }

      listSite(site, feed, link)
    }
  }

  return sites.values()
}

// Only kept sites get ids, so a rejected site can't take one.
export function finishSites(sites: Site[], tags: Tag[]) {
  const taken = new Set(sites.flatMap((site) => (site.id ? [site.id] : [])))
  const tagIds = tags.map((tag) => tag.id)

  for (const site of sites) {
    site.id ||= site.accepted ? makeId(site.url, taken, tagIds) : undefined
    site.derivedTags = derivedTags(site, tags)
  }
  return sites
}

export type Night = {
  sites: Site[]
  tags: Tag[]
  rejections: Rejection[]
  retirement: Retirement
  /** Feeds, AI batches or sources that failed tonight. */
  problems: string[]
}

// Gathers, retires and judges tonight's sites. Nothing is written yet.
export async function judgeNight(
  prompt: Prompt = anthropic.prompt,
  now = new Date()
): Promise<Night> {
  const problems: string[] = []
  const tags = readJson<Tag[]>("tags.json")
  const sites = await gatherSites(problems)
  const retirement = updateRetirement(sites, {
    now,
    feedFailed: problems.length > 0,
  })
  if (retirement.held.length) {
    problems.push(
      `retirement: ${retirement.held.length} sites held, over ${config.RETIRE_PER_RUN} a run`
    )
  }
  // Retired sites can't be duplicates of new ones.
  const listed = sites.filter((site) => !site.retired)
  const result = await evaluate(listed, tags, prompt)
  const rejections = applyVerdicts(listed, result.verdicts)
  problems.push(...result.problems)
  finishSites(sites, tags)
  return { sites, tags, rejections, retirement, problems }
}

// Tonight's sources.json, before icons and similar are added.
export function publishedSources(night: Night) {
  const sources = night.sites
    .filter((site) => site.accepted && !site.retired)
    .map(sourceFields)
  const { valid, problems } = checkPublished(sources, night.tags)
  night.problems.push(...problems)
  return valid
}

// Writes data/sources.json and data/retired.json, and appends tonight's
// rejections to data/rejected-urls.txt, so new sites are judged once.
// Returns the sites added tonight.
export function saveSources(night: Night) {
  const byId = (a: StoredSite, b: StoredSite) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  const stored = night.sites
    .filter((site) => site.known && !site.retired)
    .map(storedFields)
  const added = night.sites
    .filter((site) => site.accepted && !site.known)
    .map(storedFields)
    .sort(byId)
  const retired = night.sites
    .filter((site) => site.retired)
    .map(storedFields)
    .sort(byId)

  const next = [...stored, ...added]
  if (!isDeepStrictEqual(next, readJson("sources.json"))) {
    writeJson("sources.json", next)
  }
  if (!isDeepStrictEqual(retired, readJson("retired.json"))) {
    writeJson("retired.json", retired)
  }
  addRejected(night.rejections)
  return added
}
