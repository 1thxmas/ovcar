import { nextRoute } from "@/http/real-deps";
import { handleTask1Step } from "@/http/task1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const POST = nextRoute(handleTask1Step);
