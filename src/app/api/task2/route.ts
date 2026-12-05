import { nextRoute } from "@/http/real-deps";
import { handleTask2Overview, handleTask2Run } from "@/http/task2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const GET = nextRoute(handleTask2Overview);
export const POST = nextRoute(handleTask2Run);
