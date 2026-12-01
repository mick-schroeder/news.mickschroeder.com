// The published files (sources.json, tags.json, tiers.json) are read by the
// site through src/content.config.ts; keep the two in step.

/** data/tiers.json, best first. */
export type Tier = { id: string; title: string; description: string }

/** data/tags.json. */
export type Tag = {
  id: string
  title: string
  kind: string
  description: string
  /** Lucide icon name. */
  icon?: string
  /** Tailwind colour name; topics only. */
  color?: string
  /** ISO 3166-1 alpha-2; country regions only. */
  country?: string
  url?: string
  /** Feed tags: the id of the feed whose listings earn the tag. */
  feed?: string
}

/** A site in data/sources.json, data/retired.json or data/seed.json. */
export type StoredSite = {
  id: string
  title: string
  url: string
  description?: string
  tier?: string
  tags?: string[]
  flaggedForRetiringAt?: string
  retiredAt?: string
}

/** A site during a run: stored, or found in a feed tonight. */
export type Site = {
  id?: string | undefined
  title: string
  url: string
  description?: string | undefined
  tier?: string | undefined
  tags: string[]
  flaggedForRetiringAt?: string | undefined
  retiredAt?: string | undefined
  /** Feeds that listed it tonight. */
  feeds: string[]
  /** Tags the feeds suggested, a hint for the editor. */
  feedTags: string[]
  /** In data/ before tonight. */
  known: boolean
  accepted: boolean
  retired?: boolean | undefined
  /** In data/seed.json: never rejected or retired. */
  seeded?: boolean | undefined
  /** A trusted feed picked it. */
  trusted?: boolean | undefined
  /** Feed tags earned tonight; published, never stored. */
  derivedTags?: string[] | undefined
}

/** A source in sources.json, before icon and similar are added. */
export type Source = {
  id: string
  title: string
  url: string
  description: string
  tier: string
  tags: string[]
}

export type PublishedSource = Source & { icon: string; similar: string[] }

/** One link a feed listed. */
export type Link = {
  title: string
  url: string
  tags?: string[]
  /** Adds feeds and tags to a site already found, never a new site. */
  enrichOnly?: boolean
}

export type Feed = {
  id: string
  /** Its picks are titled by it and hinted to the editor as trusted. */
  trusted: boolean
  format: "json" | "xml" | "html" | "csv"
  pages: { url: string; tags?: string[] }[]
  /** Added to every link. */
  tags?: string[]
  parse(body: unknown): Link[]
}

/** The AI editor's answer for one site. */
export type Verdict = {
  url: string
  verdict: "include" | "reject"
  title: string
  description: string
  tier: string
  tags: string[]
  duplicateOf: string | null
  reason?: string
}

export type Rejection = { url: string; reason?: string | undefined }
