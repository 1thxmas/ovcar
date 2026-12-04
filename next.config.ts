import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  outputFileTracingIncludes: { "/how": ["./docs/**", "./memory/**", "./.claude/skills/*/SKILL.md", "./content/**", "./PLAN.md", "./CLAUDE.md"] },
};

export default nextConfig;
