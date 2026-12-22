export async function register() {
  // Only run cleanup in Node.js runtime (not Edge)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { cleanupExpiredItems } = await import("@/lib/cleanup-expired");

    // Run cleanup every 15 minutes
    const CLEANUP_INTERVAL = 15 * 60 * 1000;

    setInterval(async () => {
      try {
        await cleanupExpiredItems();
      } catch (error) {
        console.error("[cleanup] Error:", error);
      }
    }, CLEANUP_INTERVAL);

    // Initial cleanup on startup (after 30s delay to let DB connect)
    setTimeout(async () => {
      try {
        await cleanupExpiredItems();
      } catch (error) {
        console.error("[cleanup] Initial cleanup error:", error);
      }
    }, 30_000);
  }
}
