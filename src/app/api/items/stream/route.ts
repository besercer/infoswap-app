import { NextRequest, NextResponse } from "next/server";
import { requireAuth, errorResponse, AuthError } from "@/lib/auth-utils";
import { clipboardEvents, SSEEvent } from "@/lib/sse-events";

export const dynamic = "force-dynamic";

/** How often to send a comment frame so proxies keep the connection open. */
const HEARTBEAT_INTERVAL_MS = 30_000;

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();

    const encoder = new TextEncoder();

    // Declared out here on purpose. These used to live inside start(), which put
    // cleanup() out of reach of cancel() — so when a client went away, cancel()
    // only flipped a flag while the event-bus listener and the 30s interval
    // stayed alive for the lifetime of the process. Every page load, refresh and
    // closed tab leaked one of each; reproduced by opening and abandoning 210
    // streams, which produced "MaxListenersExceededWarning: 201 listeners added".
    let closed = false;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let listener: ((event: SSEEvent) => void) | undefined;

    function cleanup(): void {
      if (closed) return;
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      if (listener) clipboardEvents.unsubscribe(user.id, listener);
      request.signal.removeEventListener("abort", cleanup);
    }

    // Belt and braces: cancel() covers a consumer that stops reading, the abort
    // signal covers the request being torn down underneath us. Whichever fires
    // first wins; cleanup is idempotent.
    request.signal.addEventListener("abort", cleanup);

    const stream = new ReadableStream({
      start(controller) {
        // The client may already be gone by the time we get here.
        if (request.signal.aborted) {
          cleanup();
          controller.close();
          return;
        }

        controller.enqueue(encoder.encode(`event: connected\ndata: {"status":"ok"}\n\n`));

        listener = (event: SSEEvent) => {
          if (closed) return;
          try {
            controller.enqueue(
              encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`)
            );
          } catch {
            // Client disconnected mid-write.
            cleanup();
          }
        };

        heartbeat = setInterval(() => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
          } catch {
            cleanup();
          }
        }, HEARTBEAT_INTERVAL_MS);

        clipboardEvents.subscribe(user.id, listener);
      },
      cancel() {
        cleanup();
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no", // nginx: disable buffering for SSE
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return errorResponse(error);
  }
}
