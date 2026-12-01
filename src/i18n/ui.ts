// No "@/" imports: astro.config.mjs loads this file.

export const languages = {
  en: { label: "English", ogLocale: "en_US" },
}

export type Lang = keyof typeof languages

export const defaultLang: Lang = "en"

// {site} is filled with site.title; other {placeholders} come from t()'s vars.
// Plurals are key.one / key.other (Intl.PluralRules categories), read with t.count().
const en = {
  "site.title": "News Shuffle",
  "site.description":
    "Shuffle to a random news site, filtered by topic, region, feed and tier.",
  "page.title": "{title} | {site}",

  "nav.main": "Main",
  "nav.legal": "Legal",
  "nav.home": "Home",
  "nav.sources": "Sources",
  "nav.tags": "Tags",
  "nav.about": "About",
  "nav.privacy": "Privacy",
  "nav.terms": "Terms",

  "theme.label": "Theme",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "theme.system": "System",

  "footer.privacyChoices": "Privacy and cookie settings",
  "footer.moreSites": "More sites",
  "link.newTab": "(opens in a new tab)",

  "kind.topic.one": "Topic",
  "kind.topic.other": "Topics",
  "kind.region.one": "Region",
  "kind.region.other": "Regions",
  "kind.feed.one": "Feed",
  "kind.feed.other": "Feeds",
  "kind.language.one": "Language",
  "kind.language.other": "Languages",
  "kind.sponsor.one": "Sponsor",
  "kind.sponsor.other": "Sponsors",

  "tier.one": "Tier",
  "tier.other": "Tiers",
  "tier.label": "Tier {id}: {title}",
  "tier.hint": "{title}. {description}",

  "count.sources.one": "{count} source",
  "count.sources.other": "{count} sources",
  "count.feeds.one": "{count} feed",
  "count.feeds.other": "{count} feeds",

  "shuffle.button": "Shuffle",
  "shuffle.open": "Open",
  "shuffle.tag": "Shuffle {tag}",
  "shuffle.sentence": "Show me {topic} from {region} ranked {tier}",
  "shuffle.picked": "{label} {items}",
  "shuffle.anyTopic": "everything",
  "shuffle.anyTopicChip": "Everything",
  "shuffle.anyRegion": "anywhere",
  "shuffle.anyRegionChip": "Anywhere",
  "shuffle.allFeeds": "All feeds",
  "shuffle.done": "Done",
  "shuffle.reset": "Reset filters",
  "shuffle.noMatch": "No sources match",
  "shuffle.noMatchHint": "Try more tiers or fewer filters.",
  "shuffle.noscript": "Shuffling needs JavaScript. You can still {link}.",
  "shuffle.noscriptLink": "browse every source",

  "redirect.title": "Redirecting…",
  "redirect.wait": "If you don't wish to wait, {link}",
  "redirect.goNow": "go now",
  "redirect.changeFilters": "Change your filters",
  "redirect.noscript": "Shuffling needs JavaScript. {link}.",
  "redirect.goHome": "Go home",

  "more.heading": "More from {site}",
  "more.sources": "Every one ranked S to F in the tier list.",
  "more.extension.title": "Browser extension",
  "more.extension.description":
    "For Chrome. One click from your toolbar to a random website.",
  "more.bookmark.title": "Bookmark it",
  "more.bookmark.description":
    "Drag Shuffle news to your bookmarks bar for a random source with your filters.",
  "more.bookmark.button": "Shuffle news",
  "more.topics.title": "Shuffle a topic",
  "more.topics.description": "Each one opens a random source on that topic.",
  "more.api.title": "Data API",
  "more.api.description":
    "Every source, tag and tier as public JSON. No key needed.",
  "more.code.title": "Open source",
  "more.code.description": "The site and its data are on GitHub.",

  "share.heading": "Share {title}",
  "share.text": "{title} on {site}",
  "share.on": "Share on {network}",
  "share.email": "Share by email",
  "share.copy": "Copy link",
  "share.copied": "Copied",
  "share.copyFailed": "Couldn't copy",

  "sources.description": "Every source {site} can take you to, by tier.",
  "sources.intro": "All {count} sources, best tier first.",
  "sources.similar": "Similar sources",
  "sources.seeAll": "See all {count} sources",

  "tags.description": "Browse {site} sources by tag.",

  "notFound.title": "Page not found",
  "notFound.description": "Page not found.",
  "notFound.home": "Back to {site}",
}

export type UiKey = keyof typeof en

/** UI strings by language; a missing key falls back to English. */
export const ui: Record<Lang, Partial<Record<UiKey, string>>> = { en }
