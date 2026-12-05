import { NextResponse, type NextRequest } from "next/server";

// Unknown task ids answer 404. The root loading boundary streams before a page's notFound() can set
// the status, so the check runs here, before rendering: the request is rewritten to an unmatched path,
// which Next answers with the not-found page and a real 404 (PLAN D81).
export const config = { matcher: "/kanal/:task" };

export function proxy(request: NextRequest) {
  const task = request.nextUrl.pathname.split("/")[2] ?? "";
  if (/^[1-3]$/.test(task)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/__ni-te-strani", request.url));
}
