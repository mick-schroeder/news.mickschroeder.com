/** Tag kinds tags.json may give, in display order. */
// Labels are kind.{id} in src/i18n/ui.ts.
export const tagKinds = [
  "topic",
  "region",
  "feed",
  "language",
  "sponsor",
] as const

export type TagKind = (typeof tagKinds)[number]
