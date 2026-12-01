import * as cheerio from "cheerio"
import type { Feed, Link } from "../types.ts"
import { homepageOf, isWebUrl } from "../url.ts"

const TOPICS = [
  "news",
  "tech",
  "business",
  "science",
  "gaming",
  "culture",
  "politics",
  "sports",
]

// Skip blocks without a dominant host (aggregators, redirects).
const MIN_SHARE = 0.6

export default {
  id: "brutalist",
  trusted: true,
  format: "html",
  pages: TOPICS.map((topic) => ({
    url: `https://brutalist.report/topic/${topic}`,
    tags: [topic],
  })),
  parse(html) {
    const $ = cheerio.load(html as string)

    return $('h3 a[href^="/source/"]')
      .toArray()
      .flatMap((heading): Link[] => {
        const homepages = $(heading)
          .closest("h3")
          .next("ul")
          .find("li > a")
          .toArray()
          .map((link) => $(link).attr("href") ?? "")
          .filter(isWebUrl)
          .map(homepageOf)

        const counts = new Map<string, number>()
        for (const homepage of homepages) {
          counts.set(homepage, (counts.get(homepage) ?? 0) + 1)
        }
        let top: string | undefined
        for (const [homepage, count] of counts) {
          if (!top || count > counts.get(top)!) top = homepage
        }

        if (!top || counts.get(top)! < MIN_SHARE * homepages.length) {
          return []
        }
        return [{ title: $(heading).text().trim(), url: top }]
      })
  },
} satisfies Feed as Feed
