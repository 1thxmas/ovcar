import { nextRoute } from "@/http/real-deps";
import { handleTrapRun } from "@/http/trap-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = nextRoute(handleTrapRun);
