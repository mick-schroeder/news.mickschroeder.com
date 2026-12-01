import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import slugify from "slugify"
import { parse } from "tldts"
import type { Rejection } from "./types.ts"
import { domainOf, hostOf, urlKey } from "./url.ts"

// The pipeline's own data, kept in git: hand-edited lists, plus the sources
// the nightly build adds, retires and rejects (committed by the publish workflow).
const DATA_DIR = new URL("../data/", import.meta.url)
const dataPath = (name: string) => new URL(name, DATA_DIR)

export function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(dataPath(name), "utf8")) as T
}

export function writeJson(name: string, data: unknown) {
  writeFileSync(dataPath(name), JSON.stringify(data, null, 2) + "\n")
}

/** Unique values, first seen first. */
export function union(...lists: (readonly string[] | undefined)[]) {
  return [...new Set(lists.flatMap((list) => list ?? []))]
}

/** The given keys, skipping null and undefined values. */
export function pickDefined<T extends object, K extends keyof T>(
  object: T,
  keys: readonly K[]
): Pick<T, K> {
  return Object.fromEntries(
    keys.filter((key) => object[key] != null).map((key) => [key, object[key]])
  ) as Pick<T, K>
}

const slug = (text: string) => slugify(text, { lower: true, strict: true })

// Stable once stored: www.nytimes.com -> nytimes, news.ycombinator.com -> news-ycombinator.
// Keeps the suffix when the name is a tag id: politics.co.uk -> politics-co-uk.
export function makeId(
  url: string,
  taken: Set<string>,
  reserved: readonly string[] = []
) {
  const { subdomain, domainWithoutSuffix, publicSuffix } = parse(url)
  const sub = subdomain?.replace(/^(www\d*|en|english)(\.|$)/, "")
  const join = (parts: (string | null | undefined)[]) =>
    slug(parts.filter(Boolean).join(" "))
  let base = join([sub, domainWithoutSuffix]) || slug(hostOf(url)) || "site"
  if (reserved.includes(base)) {
    base = join([sub, domainWithoutSuffix, publicSuffix?.replaceAll(".", " ")])
  }
  let id = base
  for (let n = 2; taken.has(id); n++) {
    id = `${base}-${n}`
  }
  taken.add(id)
  return id
}

// ignore-urls.txt: one rule per line.
//   mailto:                     drops a scheme
//   https://facebook.com/       drops that host and its subdomains
//   https://bbc.co.uk/sport     drops that path and everything under it
export function parseIgnore(text: string) {
  const rules = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))

  const schemes = rules.filter((rule) => /^[a-z][a-z0-9+.-]*:$/i.test(rule))
  const urlRules = rules.filter((rule) => !schemes.includes(rule)).map(urlKey)
  const hosts = urlRules.filter((rule) => !rule.includes("/"))
  const paths = urlRules.filter((rule) => rule.includes("/"))

  return function (url: string) {
    if (schemes.some((scheme) => url.toLowerCase().startsWith(scheme))) {
      return true
    }
    const host = hostOf(url)
    const key = urlKey(url)
    return (
      hosts.some(
        (ignored) => host === ignored || host.endsWith(`.${ignored}`)
      ) ||
      paths.some((ignored) => key === ignored || key.startsWith(`${ignored}/`))
    )
  }
}

export function loadIgnore() {
  return parseIgnore(readFileSync(dataPath("ignore-urls.txt"), "utf8"))
}

// Exact URLs only, no subdomains. Delete a line to have a site judged again.
const REJECTED = "rejected-urls.txt"

export function parseRejected(text: string) {
  const keys = new Set(
    text
      .split("\n")
      .map((line) => line.split("#")[0]!.trim())
      .filter(Boolean)
      .map(urlKey)
  )
  return (url: string) => keys.has(urlKey(url))
}

export function loadRejected() {
  const file = dataPath(REJECTED)
  return parseRejected(existsSync(file) ? readFileSync(file, "utf8") : "")
}

export function addRejected(rejections: Rejection[]) {
  if (!rejections.length) return
  const lines = rejections.map(({ url, reason }) =>
    reason ? `${url}  # ${reason.replace(/\s+/g, " ")}` : url
  )
  appendFileSync(dataPath(REJECTED), lines.join("\n") + "\n")
}

type Indexed = { url: string; feeds?: string[] }

// Match by URL, then host (homepage links), then the only site on the
// domain unless this feed already listed it.
export class SiteIndex<T extends Indexed> {
  #byKey = new Map<string, T>()
  #byHost = new Map<string, T>()
  #byDomain = new Map<string, T[]>()

  add(site: T) {
    const key = urlKey(site.url)
    const host = key.split("/")[0]!
    const domain = domainOf(site.url)
    this.#byKey.set(key, site)
    if (!this.#byHost.has(host)) {
      this.#byHost.set(host, site)
    }
    this.#byDomain.set(domain, [...(this.#byDomain.get(domain) ?? []), site])
  }

  find(url: string, feedId?: string): T | undefined {
    const key = urlKey(url)
    const isHomepage = !key.includes("/")
    const onDomain = this.#byDomain.get(domainOf(url)) ?? []
    const only = onDomain.length === 1 ? onDomain[0] : undefined
    const domainMatch =
      only && !(feedId && only.feeds?.includes(feedId)) ? only : undefined
    return (
      this.#byKey.get(key) ??
      (isHomepage ? this.#byHost.get(key) : undefined) ??
      domainMatch
    )
  }

  values() {
    return [...this.#byKey.values()]
  }
}
