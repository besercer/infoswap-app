import { NextRequest, NextResponse } from "next/server";

// POST handler for Share Target (multipart/form-data from PWA share)
// Redirects to /share page with params, or processes files directly
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const title = formData.get("title") as string | null;
    const text = formData.get("text") as string | null;
    const url = formData.get("url") as string | null;

    // Build redirect URL with text params
    const params = new URLSearchParams();
    if (title) params.set("title", title);
    if (text) params.set("text", text);
    if (url) params.set("url", url);

    // Redirect to the share page which handles the actual API calls client-side
    return NextResponse.redirect(
      new URL(`/share?${params.toString()}`, request.url),
      303
    );
  } catch {
    return NextResponse.redirect(new URL("/", request.url), 303);
  }
}
