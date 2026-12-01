import config from "../config.ts"
import { TIERS } from "./editor.ts"
import type { PublishedSource, Source, Tag, Tier } from "./types.ts"

export const iconUrl = (url: string) =>
  `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`

type Similar = Pick<Source, "id" | "tier" | "tags"> & { title?: string }

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

// Sources sharing a topic, by shared topics, then regions, then tier distance.
export function similarIds(source: Similar, sources: Similar[], tags: Tag[]) {
  const ofKind = (kind: string) =>
    new Set(tags.filter((tag) => tag.kind === kind).map((tag) => tag.id))
  const topics = ofKind("topic")
  const regions = ofKind("region")
  const shared = (other: Similar, within: Set<string>) =>
    other.tags.filter((tag) => within.has(tag) && source.tags.includes(tag))
      .length
  const rank = (tier: string) => TIERS.indexOf(tier)

  return sources
    .filter((other) => other.id !== source.id && shared(other, topics) > 0)
    .map((other) => ({
      other,
      score:
        shared(other, topics) * 3 +
        shared(other, regions) * 2 -
        Math.abs(rank(other.tier) - rank(source.tier)),
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        rank(a.other.tier) - rank(b.other.tier) ||
        compare(a.other.title ?? "", b.other.title ?? "")
    )
    .slice(0, config.SIMILAR)
    .map((match) => match.other.id)
}

// The published files: sources with icon and similar, used tags and tiers with their order.
export function publishData(sources: Source[], tags: Tag[], tiers: Tier[]) {
  const used = new Set(sources.flatMap((source) => source.tags))
  return {
    sources: sources.map((source): PublishedSource => ({
      ...source,
      icon: iconUrl(source.url),
      similar: similarIds(source, sources, tags),
    })),
    tags: tags
      .filter((tag) => used.has(tag.id))
      .map(({ id, ...tag }, order) => ({ id, order, ...tag })),
    tiers: tiers.map(({ id, ...tier }, order) => ({ id, order, ...tier })),
  }
}
