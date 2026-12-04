import { nextRoute } from "@/http/real-deps";
import { handleLander } from "@/http/lander";

export const runtime = "nodejs";
export const GET = nextRoute(handleLander);
