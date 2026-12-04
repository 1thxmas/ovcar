import fs from "node:fs";

/** Minimal .env.local reader for scripts (Next loads it itself for the app). Never overrides real env. */
export function loadEnv(file = ".env.local"): void {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && m[1] && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
