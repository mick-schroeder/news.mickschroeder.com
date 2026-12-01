import type { Feed } from "../types.ts"

const EDITIONS: Record<string, string> = {
  gb: "british",
  us: "american",
}

type Record_ = { name: string; url: string; geo: string }

export default {
  id: "newzit",
  trusted: true,
  format: "json",
  pages: [{ url: "https://www.newzit.com/api/domainThumbs" }],
  parse(records) {
    return (records as Record_[]).map((record) => {
      const region = EDITIONS[record.geo]
      return {
        title: record.name,
        url: record.url,
        tags: region ? [region] : [],
      }
    })
  },
} satisfies Feed as Feed
