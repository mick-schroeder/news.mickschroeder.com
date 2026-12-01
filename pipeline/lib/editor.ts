import { readFileSync } from "node:fs"
import * as z from "zod"
import config from "../config.ts"
import { readJson, union } from "./sites.ts"
import type {
  Rejection,
  Site,
  StoredSite,
  Tag,
  Tier,
  Verdict,
} from "./types.ts"

// The editor's instructions live in a Markdown file so they're easy to edit
export const PROMPT_PATH = new URL(
  "../prompts/judge-sources.md",
  import.meta.url
)

/** Tier ids, best first, from data/tiers.json. */
export const TIERS = readJson<Tier[]>("tiers.json").map((tier) => tier.id)

const HAND_APPLIED = ["sponsor"]

export type Answer = { sites: Verdict[] }
export type Prompt = (
  system: string,
  content: string,
  schema: z.ZodType<Answer>
) => Promise<Answer | null>

// Feed tags are derived, not chosen.
export function choosableTags(tags: Tag[]) {
  return tags.filter(
    (tag) => tag.kind !== "feed" && !HAND_APPLIED.includes(tag.id)
  )
}

function answerSchema(tagIds: string[]): z.ZodType<Answer> {
  return z.object({
    sites: z.array(
      z.object({
        url: z.string(),
        verdict: z.enum(["include", "reject"]),
        title: z.string(),
        description: z.string(),
        tier: z.enum(TIERS),
        tags: z.array(z.enum(tagIds)),
        duplicateOf: z.string().nullable(),
        reason: z.string(),
      })
    ),
  })
}

function systemPrompt(tags: Tag[]) {
  const policy = readFileSync(PROMPT_PATH, "utf8")
  return [
    policy.trim(),
    "## Tags you may use",
    choosableTags(tags)
      .map((tag) => `- ${tag.id}: ${tag.description}`)
      .join("\n"),
  ].join("\n\n")
}

function userMessage(sites: Site[], batch: object[]) {
  return [
    "## Every site in tonight's list (for spotting duplicates)",
    sites.map((site) => `- ${site.url} ${site.title}`).join("\n"),
    "## Sites to judge",
    JSON.stringify(batch),
  ].join("\n\n")
}

function candidate(site: Site) {
  return {
    url: site.url,
    title: site.title,
    listedBy: site.feeds,
    ...(site.trusted !== undefined && { fromTrustedDirectory: site.trusted }),
    ...(site.seeded && { seeded: true }),
    tags: site.feedTags,
  }
}

function checkAnswer(
  answer: Verdict,
  asked: Set<string>,
  urls: Set<string>
): Verdict | null {
  if (!asked.has(answer.url)) {
    return null
  }
  const duplicateOf =
    answer.duplicateOf !== null &&
    urls.has(answer.duplicateOf) &&
    answer.duplicateOf !== answer.url
      ? answer.duplicateOf
      : null
  return { ...answer, duplicateOf }
}

function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

// candidates: the sites to judge (new, or kept without a tier); the rest are
// context for spotting duplicates.
export async function evaluate(
  sites: Site[],
  tags: Tag[],
  prompt: Prompt,
  candidates = sites.filter((site) => !site.known || !site.tier)
) {
  const problems: string[] = []
  const verdicts = new Map<string, Verdict>()
  if (!candidates.length) {
    return { verdicts, problems }
  }

  const system = systemPrompt(tags)
  const schema = answerSchema(choosableTags(tags).map((tag) => tag.id))
  const urls = new Set(sites.map((site) => site.url))

  for (const batch of chunk(candidates, config.BATCH_SIZE)) {
    const asked = new Set(batch.map((site) => site.url))
    try {
      const answer = await prompt(
        system,
        userMessage(sites, batch.map(candidate)),
        schema
      )
      if (!answer)
        problems.push(`editor: batch of ${batch.length} got no answer`)
      for (const each of answer?.sites ?? []) {
        const checked = checkAnswer(each, asked, urls)
        if (checked) verdicts.set(checked.url, checked)
      }
    } catch (error) {
      problems.push(`editor: batch failed: ${(error as Error).message}`)
    }
  }

  console.log({ editor: { asked: candidates.length, answered: verdicts.size } })
  return { verdicts, problems }
}

// Keep the stored site, else the one more feeds list.
function duplicateLoser(site: Site, original: Site) {
  if (original.known) return site
  return site.feeds.length > original.feeds.length ? original : site
}

// Kept sites are never rejected; they only get missing fields filled in.
export function applyVerdicts(
  sites: Site[],
  verdicts: Map<string, Verdict>
): Rejection[] {
  const byUrl = new Map(sites.map((site) => [site.url, site]))
  const reasons = new Map<string, string | undefined>()

  for (const [url, verdict] of verdicts) {
    if (verdict.verdict === "reject" && !byUrl.get(url)?.known) {
      reasons.set(url, verdict.reason)
    }
  }

  for (const [url, verdict] of verdicts) {
    const site = byUrl.get(url)
    const original =
      verdict.duplicateOf === null ? undefined : byUrl.get(verdict.duplicateOf)
    if (
      !site ||
      site.known ||
      !original ||
      reasons.has(url) ||
      reasons.has(original.url)
    ) {
      continue
    }
    if (!original.known && verdicts.get(original.url)?.verdict !== "include") {
      continue
    }

    const loser = duplicateLoser(site, original)
    const winner = loser === site ? original : site
    reasons.set(loser.url, `duplicate of ${winner.url}`)
  }

  const rejections: Rejection[] = []
  for (const site of sites) {
    const verdict = verdicts.get(site.url)
    if (!verdict) continue

    if (reasons.has(site.url)) {
      site.accepted = false
      rejections.push({ url: site.url, reason: reasons.get(site.url) })
      continue
    }

    if (site.known) {
      site.tier ??= verdict.tier
      site.description ??= verdict.description
      if (!site.tags.length) site.tags = verdict.tags
      continue
    }

    Object.assign(site, {
      accepted: true,
      title: verdict.title,
      description: verdict.description,
      tier: verdict.tier,
      tags: verdict.tags,
    })
  }
  return rejections
}

function tagChange(before: string[], after: string[]) {
  const added = after.filter((tag) => !before.includes(tag))
  const removed = before.filter((tag) => !after.includes(tag))
  return added.length || removed.length ? { added, removed } : null
}

export type RefreshReport = {
  tiers: { id: string; from: string | undefined; to: string }[]
  tags: { id: string; added: string[]; removed: string[] }[]
  wouldReject: { id: string; reason: string | undefined }[]
  unanswered: string[]
  problems?: string[]
}

// Refresh: new tier, description and tags; id, title and url stay.
// before: data/sources.json. sites: stored sites from gatherSites.
export function applyRefresh(
  before: StoredSite[],
  sites: Site[],
  verdicts: Map<string, Verdict>
) {
  const byId = new Map(sites.map((site) => [site.id, site]))
  const report: RefreshReport = {
    tiers: [],
    tags: [],
    wouldReject: [],
    unanswered: [],
  }

  const next = before.map((site): StoredSite => {
    const stored = byId.get(site.id)
    const verdict = stored && verdicts.get(stored.url)
    // Seeded sites are never rejected; keep them as they are.
    if (!verdict || (verdict.verdict === "reject" && stored.seeded)) {
      report.unanswered.push(site.id)
      return site
    }
    if (verdict.verdict === "reject") {
      report.wouldReject.push({ id: site.id, reason: verdict.reason })
      return site
    }
    if (verdict.tier !== site.tier) {
      report.tiers.push({ id: site.id, from: site.tier, to: verdict.tier })
    }
    // Hand-applied tags like sponsor aren't the editor's to drop.
    const tags = union(
      (site.tags ?? []).filter((tag) => HAND_APPLIED.includes(tag)),
      verdict.tags
    )
    const change = tagChange(site.tags ?? [], tags)
    if (change) report.tags.push({ id: site.id, ...change })
    return {
      ...site,
      tier: verdict.tier,
      description: verdict.description,
      tags,
    }
  })
  return { next, report }
}
