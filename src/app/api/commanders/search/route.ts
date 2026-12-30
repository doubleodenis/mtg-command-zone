import type { NextRequest } from "next/server";
import { findCommanders } from "@/lib/scryfall/commanders";

const MAX_QUERY_LENGTH = 100;
const LIMIT = 18;

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, MAX_QUERY_LENGTH);
  const commanders = await findCommanders(query, LIMIT);
  return Response.json(
    { commanders },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } },
  );
}
