import path from "node:path";

/**
 * A path inside the deployed repo (config/, fixtures/, prompts/). The ignore hint stops the bundler from
 * tracing the whole project; next.config.ts lists those folders in outputFileTracingIncludes instead.
 */
export const repoPath = (...parts: string[]) => path.join(/* turbopackIgnore: true */ process.cwd(), ...parts);
