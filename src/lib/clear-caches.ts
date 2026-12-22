"use client";

/**
 * Wipes everything the service worker has stored, then signs out.
 *
 * A Cache Storage entry outlives the session cookie: signing out clears the
 * cookie and leaves the cache untouched, so on a shared device the next person
 * could still be served the previous user's shell from the offline fallback.
 * Sign-out has to take the cache with it.
 *
 * Deletes from the page as well as via the worker. The page-side delete is what
 * actually runs when no worker is controlling this tab yet (first visit, or a
 * worker still waiting to activate); the message covers the case where the
 * worker owns caches this origin cannot see under a different name.
 */
export async function clearAppCaches(): Promise<void> {
  if (typeof window === "undefined") return;

  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }

    const worker = navigator.serviceWorker?.controller;
    if (worker) worker.postMessage({ type: "CLEAR_CACHES" });
  } catch (error) {
    // Never block sign-out on this. Failing to clear a cache is bad; failing to
    // sign out because the cache would not clear is worse.
    console.warn("[caches] could not clear on sign-out", error);
  }
}
