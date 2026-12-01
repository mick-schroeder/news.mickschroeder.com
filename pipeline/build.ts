// Writes tonight's data into ./public, where `astro build` publishes it:
//   sources.json   every source, with icon and similar sources
//   tags.json      the tags some source uses, in display order
//   tiers.json     the tiers, best first
//
// and saves the pipeline's own data in pipeline/data/ (sources.json,
// retired.json, rejected-urls.txt), which the publish workflow commits.
//
// A failed feed or AI batch doesn't stop the build: tonight's list is still
// written, and the problems are reported at the end (and to GitHub Actions as
// the `problems` output, so the workflow fails and emails once it has published).
// But if tonight's list has lost more than MAX_SHRINK of last night's
// (pipeline/data/sources.json), nothing is written or saved, and the live site
// keeps last night's files.
//
// Usage: pnpm build:data   (needs ANTHROPIC_API_KEY)
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs"
import { publishData } from "./lib/publish.ts"
import { readJson } from "./lib/sites.ts"
import type { StoredSite, Tier } from "./lib/types.ts"
import { checkShrink } from "./lib/validate.ts"
import { judgeNight, publishedSources, saveSources } from "./sources.ts"

const OUTPUT_DIR = new URL("../public/", import.meta.url)

const night = await judgeNight()
const { sources, tags, tiers } = publishData(
  publishedSources(night),
  night.tags,
  readJson<Tier[]>("tiers.json")
)
if (!sources.length) throw new Error("No sources to publish")
checkShrink(sources.length, readJson<StoredSite[]>("sources.json").length)

// Save verdicts before writing, so they're kept even if publishing fails.
const added = saveSources(night)

const write = (name: string, value: unknown) =>
  writeFileSync(new URL(name, OUTPUT_DIR), JSON.stringify(value))

mkdirSync(OUTPUT_DIR, { recursive: true })
write("tiers.json", tiers)
write("tags.json", tags)
write("sources.json", sources)

const listedBy: Record<string, number> = {}
for (const site of night.sites.filter((s) => s.accepted && !s.retired)) {
  for (const feed of site.feeds) listedBy[feed] = (listedBy[feed] ?? 0) + 1
}
console.log({
  sources: sources.length,
  added: added.map((site) => site.id),
  rejected: night.rejections.length,
  retirement: night.retirement,
  listedBy,
})

if (night.problems.length) {
  console.error({ problems: night.problems })
}
if (process.env["GITHUB_OUTPUT"]) {
  appendFileSync(
    process.env["GITHUB_OUTPUT"],
    `problems=${night.problems.length}\n`
  )
}
