import { nextRoute } from "@/http/real-deps";
import { handleGo } from "@/http/go";

export const runtime = "nodejs";
export const GET = nextRoute(handleGo);
