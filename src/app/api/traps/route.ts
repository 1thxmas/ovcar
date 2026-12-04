import { nextRoute } from "@/http/real-deps";
import { handleTrapLatest } from "@/http/trap-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = nextRoute(handleTrapLatest);
