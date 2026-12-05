import { nextRoute } from "@/http/real-deps";
import { handleTask3Reset } from "@/http/task3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const POST = nextRoute(handleTask3Reset);
