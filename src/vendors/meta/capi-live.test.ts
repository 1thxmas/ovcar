import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { inProcess } from "@/vendors/fetcher";
import { CapiAdapter, MOCK_TEST_EVENT_CODE } from "./capi";
import { capiTestEventCode } from "./capi-send";
import { preflight, VM_NOTE } from "./live-preflight";

const never = inProcess(async () => {
  throw new Error("must not be called");
});
const run = promisify(execFile);

describe("META_CAPI_TEST_EVENT_CODE wiring", () => {
  it("test mode without a code: the adapter refuses to construct", () => {
    for (const code of [undefined, "", "   "]) {
      const testEventCode = capiTestEventCode({ META_CAPI_MODE: "test", META_CAPI_TEST_EVENT_CODE: code });
      expect(testEventCode).toBeUndefined();
      expect(() => new CapiAdapter({ datasetId: "1", testEventCode, graphVersion: "v26.0", fetcher: never })).toThrow(/test_event_code/);
    }
  });

  it("test mode with a code: every request carries it", async () => {
    const testEventCode = capiTestEventCode({ META_CAPI_MODE: "test", META_CAPI_TEST_EVENT_CODE: " TEST12345 " });
    expect(testEventCode).toBe("TEST12345");
    let sent: unknown;
    const f = inProcess(async (req) => {
      sent = await req.json();
      return Response.json({ events_received: 1, messages: [], fbtrace_id: "x" });
    });
    await new CapiAdapter({ datasetId: "1", testEventCode, graphVersion: "v26.0", fetcher: f }).send([]);
    expect(sent).toMatchObject({ test_event_code: "TEST12345" });
  });

  it("mock mode keeps the mock code and ignores the env code", () => {
    expect(capiTestEventCode({ META_CAPI_MODE: "mock", META_CAPI_TEST_EVENT_CODE: "TEST12345" })).toBe(MOCK_TEST_EVENT_CODE);
  });

  it("preflight names every missing key and the VM note", () => {
    const p = preflight("live:x", ["A", "B"], { A: "1", B: " " });
    expect(p).toMatchObject({ ok: false, missing: ["B"] });
    if (!p.ok) expect(p.message).toContain(VM_NOTE);
    expect(preflight("live:x", ["A"], { A: "1" })).toEqual({ ok: true, values: { A: "1" } });
  });

  it.each([
    ["scripts/live-capi-test.ts", /live:capi-test: refusing to run, missing META_CAPI_TEST_EVENT_CODE, META_DATASET_ID, META_ACCESS_TOKEN/],
    ["scripts/live-klaviyo-check.ts", /live:klaviyo-check: refusing to run, missing KLAVIYO_API_KEY/],
  ])("%s exits 2 without keys and says it cannot run from this VM", async (script, msg) => {
    // A bare env and a neutral cwd, so a developer's .env.local cannot turn this into a real send.
    const env = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "" } as unknown as NodeJS.ProcessEnv;
    const root = process.cwd();
    const tsx = path.join(root, "node_modules/.bin/tsx");
    const err = (await run(tsx, ["--tsconfig", path.join(root, "tsconfig.json"), path.join(root, script)], { env, cwd: os.tmpdir() }).then(
      () => null,
      (e: { code: number; stderr: string }) => e,
    )) as { code: number; stderr: string } | null;
    expect(err?.code).toBe(2);
    expect(err?.stderr).toMatch(msg);
    expect(err?.stderr).toContain("cannot run from the build VM");
  }, 30_000);
});
