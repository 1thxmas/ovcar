import { execSync } from "node:child_process";
import type { NextConfig } from "next";

// The footer's commit: Vercel sets VERCEL_GIT_COMMIT_SHA; a local build or `next start` reads git once here.
if (!process.env.VERCEL_GIT_COMMIT_SHA && !process.env.COMMIT_SHA) {
  try {
    process.env.COMMIT_SHA = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    // no git: the footer says "dev"
  }
}

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/**": ["./config/**", "./fixtures/**", "./prompts/**", "./content/**"],
    "/how": ["./docs/**", "./memory/**", "./.claude/skills/*/SKILL.md", "./content/**", "./PLAN.md", "./CLAUDE.md"] },
};

export default nextConfig;
