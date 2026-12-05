import { nextRoute } from "@/http/real-deps";
import { handleTask3Step } from "@/http/task3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const POST = nextRoute(handleTask3Step);
