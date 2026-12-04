import { nextRoute } from "@/http/real-deps";
import { handleShortlink } from "@/http/shortlink";

export const runtime = "nodejs";
export const GET = nextRoute(handleShortlink);
