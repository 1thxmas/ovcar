import { pathRoute } from "@/rentgen/http";
import { handleMockPixel } from "@/vendors/meta/mock-capi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;
export const GET = pathRoute(handleMockPixel);
export const POST = pathRoute(handleMockPixel);
