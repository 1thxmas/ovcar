import { nextRoute } from "@/http/real-deps";
import { handleTask1Latest, handleTask1Start } from "@/http/task1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = nextRoute(handleTask1Latest);
export const POST = nextRoute(handleTask1Start);
