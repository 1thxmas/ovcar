import { handleCronReset } from "@/http/ops";
import { nextRoute } from "@/http/real-deps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const GET = nextRoute(handleCronReset);
