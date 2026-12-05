import { nextRoute } from "@/http/real-deps";
import { handleTask3Latest, handleTask3Start } from "@/http/task3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = nextRoute(handleTask3Latest);
export const POST = nextRoute(handleTask3Start);
