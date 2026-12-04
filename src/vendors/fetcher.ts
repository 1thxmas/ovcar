/**
 * How a vendor adapter reaches its vendor. Production passes global fetch; mock mode and tests pass
 * `inProcess(handler)`, which calls the /api/mock/* handler directly, so no serverless function fetches
 * itself (PLAN D4). Adapters speak the vendor's wire format either way.
 */
export type Fetcher = (req: Request) => Promise<Response>;

export const networkFetcher: Fetcher = (req) => fetch(req);

export const inProcess =
  (handler: (req: Request) => Promise<Response>): Fetcher =>
  (req) =>
    handler(req);
