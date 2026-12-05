import { pathRoute } from "@/rentgen/http";
import { handleMockCapi, handleSinkList } from "@/vendors/meta/mock-capi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;
export const GET = pathRoute(handleSinkList);
export const POST = pathRoute(handleMockCapi);
