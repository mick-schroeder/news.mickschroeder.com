/** Tailwind colour names tags.json may give; global.css maps each to --tag. */
export const tagColorNames = [
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
] as const

export type TagColor = (typeof tagColorNames)[number]

/** Icon in the tag's colour, with data-tag-color on it or around it. */
export const tagInk = "text-(--tag)"
