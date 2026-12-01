import * as cheerio from "cheerio"
import type { Feed } from "../types.ts"
import { homepageOf, hostOf, isWebUrl } from "../url.ts"

// Every outbound link counts; outlet-list names ("NY TIMES") win over hosts.
const DRUDGE_HOSTS = /(^|\.)drudgereport(archives)?\.com$/

function looksLikeOutletName(text: string, url: string) {
  return (
    text.length > 0 &&
    text.length <= 40 &&
    text === text.toUpperCase() &&
    /[A-Z]/.test(text) &&
    !/[!?:]|\.\.\./.test(text) &&
    !/\/(19|20)\d\d\//.test(new URL(url).pathname)
  )
}

export default {
  id: "drudge",
  trusted: false,
  format: "html",
  pages: [{ url: "https://www.drudgereport.com/" }],
  parse(html) {
    const $ = cheerio.load(html as string)
    const sites = new Map<
      string,
      { title: string; url: string; tags: string[]; named: boolean }
    >()

    for (const link of $("a[href]").toArray()) {
      const url = $(link).attr("href") ?? ""
      if (!isWebUrl(url) || DRUDGE_HOSTS.test(hostOf(url))) {
        continue
      }

      const host = hostOf(url)
      const text = $(link).text().replace(/\s+/g, " ").trim()
      const named = looksLikeOutletName(text, url)
      const site = sites.get(host)

      if (!site || (named && !site.named)) {
        sites.set(host, {
          title: named ? text.replace(/\[[^\]]*\]/g, "").trim() : host,
          url: homepageOf(url),
          tags: named && /\[UK\]/i.test(text) ? ["british"] : [],
          named,
        })
      }
    }

    return [...sites.values()].map(({ title, url, tags }) => ({
      title,
      url,
      tags,
    }))
  },
} satisfies Feed as Feed
