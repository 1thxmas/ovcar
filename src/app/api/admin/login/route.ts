import { nextRoute } from "@/http/real-deps";
import { handleAdminLogin } from "@/http/admin";

export const runtime = "nodejs";
export const POST = nextRoute(handleAdminLogin);
