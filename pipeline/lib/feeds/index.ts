import type { Feed, Link } from "../types.ts"
import { union } from "../sites.ts"
import brutalist from "./brutalist.ts"
import drudge from "./drudge.ts"
import { fetchBody } from "./http.ts"
import newzit from "./newzit.ts"
import palewire from "./palewire.ts"
import techmeme from "./techmeme.ts"

// enrichOnly links never add sites, so those feeds go last.
export const feeds: Feed[] = [newzit, brutalist, ...techmeme, drudge, palewire]

type FetchPage = (url: string, format: Feed["format"]) => Promise<unknown>

// Every link, with the feed's and page's tags added.
export async function runFeed(
  feed: Pick<Feed, "pages" | "tags" | "parse"> & { format?: Feed["format"] },
  fetchPage: FetchPage = fetchBody
): Promise<Link[]> {
  const links: Link[] = []
  for (const page of feed.pages) {
    const body = await fetchPage(page.url, feed.format ?? "html")
    for (const link of feed.parse(body)) {
      links.push({ ...link, tags: union(feed.tags, page.tags, link.tags) })
    }
  }
  return links
}
