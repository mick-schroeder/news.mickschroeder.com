import { OWNER } from "@/consts"
import type { getTranslations } from "@/i18n/utils"
import type { Source } from "@/lib/shuffle"

type Node = Record<string, unknown>

const id = (site: URL, name: string) => `${site.href}#${name}`

export const website = (
  site: URL,
  t: ReturnType<typeof getTranslations>
): Node => ({
  "@type": "WebSite",
  "@id": id(site, "website"),
  name: t("site.title"),
  description: t("site.description"),
  url: site.href,
  inLanguage: t.lang,
  publisher: { "@id": id(site, "publisher") },
})

export const publisher = (site: URL): Node => ({
  "@type": "Organization",
  "@id": id(site, "publisher"),
  name: OWNER.name,
  url: OWNER.url,
  logo: new URL("/icons/icon-512.png", site).href,
})

export const breadcrumbs = (items: { name: string; url: URL }[]): Node => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: item.url.href,
  })),
})

export const itemList = (items: { name: string; url: URL }[]): Node => ({
  "@type": "ItemList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    url: item.url.href,
  })),
})

/** A source's page, about the outlet itself. */
export const sourcePage = (
  site: URL,
  url: URL,
  source: Pick<Source, "title" | "url" | "description" | "icon">
): Node => ({
  "@type": "ItemPage",
  "@id": url.href,
  url: url.href,
  name: source.title,
  description: source.description,
  isPartOf: { "@id": id(site, "website") },
  about: {
    "@type": "NewsMediaOrganization",
    name: source.title,
    url: source.url,
    logo: source.icon,
    description: source.description,
  },
})

/** Escapes "<", so no outlet's text can close the script tag it's put in. */
export const toJsonLd = (nodes: Node[]) =>
  JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }).replace(
    /</g,
    "\\u003c"
  )
