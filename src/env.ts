import { z } from "zod";

const Env = z.object({
  DATABASE_URL: z.string().optional(),
  APP_SECRET: z.string().min(16).default("dev-secret-change-me-0123456789abcdef"),
  ADMIN_TOKEN: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  SHOP_ORIGIN: z.string().url().default("http://localhost:3000"),
  CHECKOUT_ORIGIN: z.string().url().optional(),
  REPO_URL: z.string().url().optional(),
  LLM_MODE: z.enum(["fixture", "live"]).default("fixture"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-5-5"),
  META_INSIGHTS_MODE: z.enum(["mock", "live"]).default("mock"),
  /** Graph API version the Insights pull and CAPI speak (and the mock Graph accepts). */
  META_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v26.0"),
  META_CAPI_MODE: z.enum(["mock", "test"]).default("mock"),
  /** Test Events code for META_CAPI_MODE=test. Unset in test mode: the CAPI adapter refuses to construct. */
  META_CAPI_TEST_EVENT_CODE: z.string().optional(),
  KLAVIYO_MODE: z.enum(["mock", "live"]).default("mock"),
  EVENT_STORE: z.enum(["postgres", "clickhouse"]).default("postgres"),
  VERCEL_GIT_COMMIT_SHA: z.string().optional(),
  COMMIT_SHA: z.string().optional(),
});
export type Env = z.infer<typeof Env>;

let cached: Env | undefined;
export function env(): Env {
  return (cached ??= Env.parse(process.env));
}

export const commitSha = () => (env().VERCEL_GIT_COMMIT_SHA ?? env().COMMIT_SHA ?? "dev").slice(0, 7);
