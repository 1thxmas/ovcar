import { nextRoute } from "@/http/real-deps";
import { handleTask2Reset } from "@/http/task2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = nextRoute(handleTask2Reset);
