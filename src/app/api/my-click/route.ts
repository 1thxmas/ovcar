import { handleMyClick } from "@/http/my-click";
import { nextRoute } from "@/http/real-deps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = nextRoute(handleMyClick);
