import { nextRoute } from "@/http/real-deps";
import { handleRentgenAd } from "@/rentgen/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;
export const GET = nextRoute(handleRentgenAd);
