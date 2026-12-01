import config from "../config.ts"

// Throws if tonight's list has lost too many of last night's sources, so a
// broken feed or schema change can't empty the site. Nothing is written when
// this fails.
export function checkShrink(
  tonight: number,
  lastNight: number,
  maxShrink: number = config.MAX_SHRINK
) {
  const floor = Math.ceil(lastNight * (1 - maxShrink))
  if (tonight < floor) {
    throw new Error(
      `sources.json would shrink from ${lastNight} to ${tonight} sources (the floor is ${floor})`
    )
  }
}
