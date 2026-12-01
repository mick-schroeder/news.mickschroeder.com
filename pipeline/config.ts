// Set from the environment (.env locally, secrets/variables in GitHub Actions).
// Empty values (e.g. an unset GitHub Actions variable) fall back to the defaults.
const env = (name: string, fallback = "") => process.env[name] || fallback

export default {
  ANTHROPIC_API_KEY: env("ANTHROPIC_API_KEY"),
  ANTHROPIC_MODEL: env("ANTHROPIC_MODEL", "claude-sonnet-5-5"),
  ANTHROPIC_EFFORT: "medium",

  // Sites the AI editor judges per request
  BATCH_SIZE: 50,
  // A source no feed lists is flagged, then retired after this many days...
  RETIRE_AFTER_DAYS: 90,
  // ...at most this many a night, so a long feed outage can't empty the list
  RETIRE_PER_RUN: 20,
  // A feed returning fewer links than this is reported as broken
  MIN_FEED_LINKS: 20,
  // sources.json: up to this many similar sources per source
  SIMILAR: 6,
  // Refuse to publish if tonight's sources.json has lost more than this share
  // of last night's (retirement alone removes at most RETIRE_PER_RUN a night)
  MAX_SHRINK: 0.1,
} as const
