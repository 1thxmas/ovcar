import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { CopyProvider } from "./copy-provider";

/**
 * The live copy provider (LLM_MODE=live). Only an admin request can start a job that uses it
 * (src/http/task1.ts), so no anonymous visitor reaches an LLM call (brief §2). The output schema here
 * is the plain shape; BreedCopy.parse() in generateCopy still enforces word limits, and the claims and
 * price-literal lint run on it like on fixture copy.
 */
const Out = z.object({
  headline: z.string(),
  lede: z.string(),
  breed_body: z.string(),
  benefit_1: z.string(),
  benefit_2: z.string(),
  benefit_3: z.string(),
  cta: z.string(),
});

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export function anthropicCopyProvider(opts: { apiKey?: string; model?: string } = {}): CopyProvider {
  const model = opts.model ?? DEFAULT_MODEL;
  // One retry and a short timeout: a job step has 8 s, and the step itself is retried by the runner.
  const client = new Anthropic({ apiKey: opts.apiKey, maxRetries: 1, timeout: 7_000 });
  return {
    name: "anthropic",
    version: () => model,
    async generate(prompt) {
      const res = await client.messages.parse({
        model,
        max_tokens: 2_000,
        output_config: { effort: "low", format: zodOutputFormat(Out) },
        messages: [{ role: "user", content: prompt }],
      });
      if (res.stop_reason === "refusal") throw new Error(`copy declined (${res.stop_details?.category ?? "no category"})`);
      if (res.stop_reason === "max_tokens") throw new Error("copy cut off at max_tokens");
      return res.parsed_output;
    },
  };
}
