import { parse as parseCsv } from "csv-parse/sync"
import type { Feed, Link } from "../types.ts"
import { union } from "../sites.ts"

// https://github.com/palewire/news-homepages
// RULES pick sites to import; the rest are enrichOnly.
const SOURCES =
  "https://raw.githubusercontent.com/palewire/news-homepages/main/newshomepages/sources"

export const BUNDLES_URL = `${SOURCES}/bundles.csv`

export type Rule = { bundle?: string; country?: string; tags: string[] }

export const RULES: Rule[] = [
  { bundle: "us-national", tags: ["news", "american"] },
  { country: "IE", tags: ["irish"] },
  { country: "GB", tags: ["british"] },
  { country: "CA", tags: ["canadian"] },
  { country: "AU", tags: ["australian"] },
  { country: "NZ", tags: ["new-zealand"] },
  { bundle: "tech", tags: ["tech"] },
  { bundle: "entertainment", tags: ["culture"] },
  { bundle: "sports", tags: ["sports"] },
  { bundle: "science", tags: ["science"] },
]

const REGIONS: Record<string, string> = {
  US: "american",
  GB: "british",
  IE: "irish",
  CA: "canadian",
  AU: "australian",
  NZ: "new-zealand",
}

type Row = { name: string; url: string; country: string; bundle: string }

function matches(rule: Rule, row: { country: string; bundles: string[] }) {
  return (
    (!rule.bundle || row.bundles.includes(rule.bundle)) &&
    (!rule.country || row.country === rule.country)
  )
}

export function parse(body: unknown, rules = RULES): Link[] {
  const rows: Row[] = parseCsv(body as string, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  })
  return rows.map((row) => {
    const country = row.country.toUpperCase()
    const bundles = row.bundle ? row.bundle.split("|") : []
    const picked = rules.filter((rule) => matches(rule, { country, bundles }))
    const region = REGIONS[country]

    return {
      title: row.name,
      url: row.url,
      tags: union(region ? [region] : [], ...picked.map((rule) => rule.tags)),
      enrichOnly: picked.length === 0,
    }
  })
}

export default {
  id: "palewire",
  trusted: true,
  format: "csv",
  pages: [{ url: `${SOURCES}/sites.csv` }],
  parse,
} satisfies Feed as Feed
