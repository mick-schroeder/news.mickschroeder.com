import { getDomain } from "tldts"

export function isWebUrl(url: string) {
  return (
    URL.canParse(url) && ["http:", "https:"].includes(new URL(url).protocol)
  )
}

export function hostOf(url: string) {
  return new URL(url).hostname.replace(/^www\./, "")
}

// Same site: same host (without www) and path; /home/index.html is /home.
export function urlKey(url: string) {
  return (
    hostOf(url) +
    new URL(url).pathname
      .replace(/\/index\.(html?|php)$/i, "")
      .replace(/\/+$/, "")
  )
}

// online.wsj.com -> wsj.com
export function domainOf(url: string) {
  return getDomain(url) || hostOf(url)
}

export function homepageOf(url: string) {
  return `https://${new URL(url).hostname}/`
}

// https, no query or hash; article links become the homepage.
export function siteUrl(url: string) {
  const parsed = new URL(url)
  if (/\/(19|20)\d\d\//.test(parsed.pathname)) {
    return homepageOf(url)
  }
  parsed.protocol = "https:"
  parsed.search = ""
  parsed.hash = ""
  return parsed.href
}
