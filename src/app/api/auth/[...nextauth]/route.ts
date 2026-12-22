import { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { checkRateLimit, rateLimitResponse, LOGIN_RATE_LIMIT } from "@/lib/rate-limit";

export const GET = handlers.GET;

export async function POST(request: NextRequest) {
  // Rate limit only credential sign-in attempts
  const url = new URL(request.url);
  if (url.pathname.endsWith("/callback/credentials")) {
    const rateLimit = await checkRateLimit(request, LOGIN_RATE_LIMIT);
    if (!rateLimit.allowed) {
      return rateLimitResponse(rateLimit.resetAt);
    }
  }

  return handlers.POST(request);
}
