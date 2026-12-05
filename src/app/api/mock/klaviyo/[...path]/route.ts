import { realDeps } from "@/http/real-deps";
import { handleKlaviyoMock } from "@/vendors/klaviyo/mock";

/**
 * The in-repo Klaviyo mock over HTTP, read-only, for inspection. Adapters reach the full mock in process;
 * writes are not exposed, so nothing a visitor sends lands in the mock state. The handler reads the
 * path itself, so the catch-all params are not used (they are string[], not what nextRoute takes).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = (req: Request): Promise<Response> => handleKlaviyoMock(req, realDeps(), {});
