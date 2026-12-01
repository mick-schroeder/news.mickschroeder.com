import Anthropic from "@anthropic-ai/sdk"
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod"
import type * as z from "zod"
import config from "../config.ts"

// Asks the model for an answer matching schema. Returns null on a refusal or
// a truncated reply.
export async function prompt<T>(
  system: string,
  content: string,
  schema: z.ZodType<T>
): Promise<T | null> {
  const client = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY })
  const response = await client.beta.messages.parse({
    model: config.ANTHROPIC_MODEL,
    max_tokens: 16000,
    output_config: {
      effort: config.ANTHROPIC_EFFORT,
      format: betaZodOutputFormat(schema),
    },
    // On a safety decline, the API retries on a fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [
      { type: "text", text: system, cache_control: { type: "ephemeral" } },
    ],
    messages: [{ role: "user", content }],
  })

  console.log({
    model: response.model,
    stop_reason: response.stop_reason,
    input_tokens: response.usage.input_tokens,
    cached_tokens: response.usage.cache_read_input_tokens,
    output_tokens: response.usage.output_tokens,
  })

  if (response.stop_reason !== "end_turn") {
    console.warn(`[anthropic] no answer: stop_reason ${response.stop_reason}`)
    return null
  }
  return response.parsed_output ?? null
}
