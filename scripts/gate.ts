/**
 * The ship gate: typecheck, lint, test, build, then smoke and check:mobile against `next start` on its own
 * port, with shop and checkout on two origins. Stops at the first failing step. Needs Postgres up and the
 * dev database seeded (pnpm db:migrate && pnpm db:seed).
 */
import { spawn, spawnSync } from "node:child_process";

const PORT = process.env.GATE_PORT ?? "3100";
const BASE = `http://localhost:${PORT}`;
const serverEnv = { ...process.env, SHOP_ORIGIN: BASE, CHECKOUT_ORIGIN: `http://127.0.0.1:${PORT}` };

const run = (name: string, args: string[], env: NodeJS.ProcessEnv = process.env) => {
  const t = Date.now();
  console.log(`\n▶ ${name}`);
  const r = spawnSync("pnpm", ["-s", ...args], { stdio: "inherit", env });
  const s = ((Date.now() - t) / 1000).toFixed(0);
  if (r.status !== 0) {
    console.log(`\ngate: FAIL at ${name} (${s}s)`);
    process.exit(1);
  }
  console.log(`✔ ${name} (${s}s)`);
};

run("typecheck", ["typecheck"]);
run("lint", ["lint"]);
run("test", ["test"]);
run("build", ["build"]);

const server = spawn("pnpm", ["-s", "start", "-p", PORT], { env: serverEnv, stdio: "ignore", detached: true });
const stop = () => {
  try {
    process.kill(-server.pid!, "SIGTERM");
  } catch {}
};
process.on("exit", stop);
const until = Date.now() + 60_000;
while (!(await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false))) {
  if (Date.now() > until) {
    console.log("gate: FAIL, server did not report healthy within 60 s (seeded? pnpm db:seed)");
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 500));
}
run("smoke", ["smoke"], { ...serverEnv, BASE_URL: BASE });
run("check:mobile", ["check:mobile"], { ...serverEnv, BASE_URL: BASE });
console.log("\ngate: PASS");
process.exit(0);
