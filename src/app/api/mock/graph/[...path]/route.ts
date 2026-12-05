import { pathRoute } from "@/rentgen/http";
import { handleMockGraph } from "@/vendors/meta/mock-graph";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;
export const GET = pathRoute(handleMockGraph);
