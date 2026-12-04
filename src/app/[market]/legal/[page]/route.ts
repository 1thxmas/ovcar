import { nextRoute } from "@/http/real-deps";
import { handleLegal } from "@/http/lander";

export const runtime = "nodejs";
export const GET = nextRoute(handleLegal);
