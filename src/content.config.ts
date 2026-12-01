import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { defineCollection, reference } from "astro:content"
import { z } from "astro/zod"
import { tagColorNames } from "@/lib/tag-colors"
import { tagKinds } from "@/lib/tag-kinds"

// `pnpm build:data` writes tonight's files to public/. Without them (local dev,
// CI) the build uses the live files instead.
// TODO: switch to SITE_URL from @/consts once news.mickschroeder.com serves
// sources.json (after the first publish), before data.news is deleted.
const LIVE_DATA_URL = "https://data.news.mickschroeder.com"
const loadJson = async (file: string) => {
  try {
    return JSON.parse(
      await readFile(join(process.cwd(), "public", file), "utf8")
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
  const response = await fetch(`${LIVE_DATA_URL}/${file}`)
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`)
  return response.json()
}

const tiers = defineCollection({
  loader: () => loadJson("tiers.json"),
  schema: z.object({
    order: z.number(),
    title: z.string(),
    description: z.string(),
  }),
})

const tags = defineCollection({
  loader: () => loadJson("tags.json"),
  schema: z.object({
    order: z.number(),
    title: z.string(),
    kind: z.enum(tagKinds),
    description: z.string(),
    /** Lucide icon name. */
    icon: z.string().optional(),
    color: z.enum(tagColorNames).optional(),
    /** ISO 3166-1 alpha-2, shown as a flag. */
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    url: z.url().optional(),
  }),
})

const sources = defineCollection({
  loader: () => loadJson("sources.json"),
  schema: z.object({
    title: z.string(),
    url: z.url(),
    description: z.string(),
    tier: reference("tiers"),
    tags: z.array(reference("tags")),
    icon: z.url(),
    similar: z.array(reference("sources")),
  }),
})

export const collections = { tiers, tags, sources }
