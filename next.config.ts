import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/**": ["./config/**", "./fixtures/**", "./prompts/**", "./content/**"],
    "/how": ["./docs/**", "./memory/**", "./.claude/skills/*/SKILL.md", "./content/**", "./PLAN.md", "./CLAUDE.md"] },
};

export default nextConfig;
