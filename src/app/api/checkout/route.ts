import { nextRoute } from "@/http/real-deps";
import { handleOrder } from "@/http/checkout";

export const runtime = "nodejs";
export const POST = nextRoute(handleOrder);
