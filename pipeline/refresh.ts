// Re-judges every stored source: tier, description and tags only (ids, titles
// and URLs stay). Run by hand, then review pipeline/out/refresh-report.json and
// the diff of pipeline/data/sources.json before committing.
//
// Usage: pnpm refresh:data   (needs ANTHROPIC_API_KEY)
import { mkdirSync, writeFileSync } from "node:fs"
import * as anthropic from "./lib/anthropic.ts"
import { applyRefresh, evaluate } from "./lib/editor.ts"
import { readJson, writeJson } from "./lib/sites.ts"
import type { StoredSite, Tag } from "./lib/types.ts"
import { gatherSites } from "./sources.ts"

const OUT_DIR = new URL("out/", import.meta.url)
mkdirSync(OUT_DIR, { recursive: true })
const writeOut = (name: string, value: unknown) =>
  writeFileSync(new URL(name, OUT_DIR), JSON.stringify(value, null, 2))

const tags = readJson<Tag[]>("tags.json")
const before = readJson<StoredSite[]>("sources.json")
writeOut("sources-before-refresh.json", before)

// Feeds give the editor listedBy and tag hints.
const problems: string[] = []
const sites = (await gatherSites(problems)).filter((site) => !site.retired)
const stored = sites.filter((site) => site.known)
const result = await evaluate(sites, tags, anthropic.prompt, stored)
problems.push(...result.problems)

const { next, report } = applyRefresh(before, stored, result.verdicts)
report.problems = problems

writeJson("sources.json", next)
writeOut("refresh-report.json", report)
console.log({
  refreshed: next.length - report.unanswered.length - report.wouldReject.length,
  tierChanges: report.tiers.length,
  tagChanges: report.tags.length,
  wouldReject: report.wouldReject.length,
  unanswered: report.unanswered.length,
  problems,
})
