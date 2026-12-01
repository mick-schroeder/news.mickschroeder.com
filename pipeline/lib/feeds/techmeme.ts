import * as cheerio from "cheerio"
import type { Feed, Link } from "../types.ts"

// Leaderboard OPML: who gets cited, so no topic tags.
function parse(xml: unknown) {
  const $ = cheerio.load(xml as string, { xml: true })

  return $("outline")
    .toArray()
    .flatMap((outline): Link[] => {
      const title = (
        $(outline).attr("text") ||
        $(outline).attr("title") ||
        ""
      ).trim()
      const url = $(outline).attr("htmlUrl") || $(outline).attr("url")
      return title && url ? [{ title, url }] : []
    })
}

const leaderboard = (id: string, url: string): Feed => ({
  id,
  trusted: false,
  format: "xml",
  pages: [{ url }],
  parse,
})

export default [
  leaderboard("techmeme", "https://www.techmeme.com/lb.opml"),
  leaderboard("memeorandum", "https://www.memeorandum.com/lb.opml"),
  leaderboard("mediagazer", "https://mediagazer.com/lb.opml"),
]
