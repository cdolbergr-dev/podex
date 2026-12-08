/**
 * Umami Cloud analytics (cookieless). Page views are reported by UmamiAnalytics on route changes;
 * custom events go through trackEvent. Calls made before the script loads are queued.
 */

/** Umami Cloud website ID for podexcards.com. Empty disables analytics entirely. */
export const UMAMI_WEBSITE_ID = "bada4a12-4127-41c9-bde6-67d6bae32743";
export const UMAMI_SCRIPT_URL = "https://cloud.umami.is/script.js";
/** Umami only records hits from these hosts, so local development never counts. */
export const UMAMI_DOMAINS = "podexcards.com";

type EventData = Record<string, string | number | boolean>;

type UmamiTracker = {
  track: {
    (): void;
    (name: string, data?: EventData): void;
    (props: (base: Record<string, unknown>) => Record<string, unknown>): void;
  };
};

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

const queue: ((umami: UmamiTracker) => void)[] = [];

function withUmami(call: (umami: UmamiTracker) => void) {
  if (!UMAMI_WEBSITE_ID || typeof window === "undefined") return;
  if (window.umami) call(window.umami);
  else if (queue.length < 50) queue.push(call);
}

/** Runs calls made before the script finished loading. */
export function flushAnalyticsQueue() {
  const umami = typeof window !== "undefined" ? window.umami : undefined;
  if (!umami) return;
  for (const call of queue.splice(0)) call(umami);
}

/** How long a page must be visible before a visit counts without any interaction. */
const ENGAGED_AFTER_MS = 2000;
const ENGAGEMENT_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

let engaged = false;

/**
 * Runs `callback` once the visitor has shown they are a person: the page has been visible for
 * two seconds, or they scrolled, clicked, tapped or typed. Scraper networks load one page and
 * leave within a second (from 2026-12-06 they made ~25k "visits" a day with 0 s duration), so
 * they are never counted. Browsers that report automation (navigator.webdriver) never count.
 * Once a visitor is engaged, later page views count at once. Returns a cleanup function.
 */
export function whenEngaged(callback: () => void): () => void {
  if (typeof window === "undefined" || navigator.webdriver) return () => {};
  if (engaged) {
    callback();
    return () => {};
  }

  let timer: number | undefined;
  const engage = () => {
    cleanup();
    engaged = true;
    callback();
  };
  // The two seconds only run while the tab is visible (prerendered or background tabs wait).
  const onVisibility = () => {
    window.clearTimeout(timer);
    if (document.visibilityState === "visible") timer = window.setTimeout(engage, ENGAGED_AFTER_MS);
  };
  function cleanup() {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibility);
    for (const type of ENGAGEMENT_EVENTS) window.removeEventListener(type, engage, { capture: true });
  }

  document.addEventListener("visibilitychange", onVisibility);
  for (const type of ENGAGEMENT_EVENTS) window.addEventListener(type, engage, { capture: true, passive: true });
  onVisibility();
  return cleanup;
}

/** A page view for `url` (path plus the query parameters worth reporting). */
export function trackPageview(url: string) {
  withUmami((umami) => umami.track((base) => ({ ...base, url })));
}

/** A named event, e.g. "app-installed". Shown under Events in the Umami dashboard. */
export function trackEvent(name: string, data?: EventData) {
  withUmami((umami) => umami.track(name, data));
}
