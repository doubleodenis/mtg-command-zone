import type { NextRequest } from "next/server";
import { COMMANDER_IMAGE_SIZES } from "@/lib/scryfall/api";
import { commanderImageLocation } from "@/lib/scryfall/commanders";

/** Sends the browser to a commander's picture on Scryfall's image host. */
export function GET(request: NextRequest) {
  const name = request.nextUrl.searchParams.get("name")?.slice(0, 200);
  const size = COMMANDER_IMAGE_SIZES.find((s) => s === request.nextUrl.searchParams.get("size"));
  if (!name || !size) return new Response(null, { status: 400 });

  return new Response(null, {
    status: 302,
    headers: {
      Location: commanderImageLocation(name, size),
      "Cache-Control": "public, max-age=86400",
    },
  });
}
