import { useSyncExternalStore } from "react";

/** How long a page must be visible before a visitor counts as engaged without any interaction. */
const ENGAGED_AFTER_MS = 2000;
const ENGAGEMENT_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

let engaged = false;
let listening = false;
const waiting = new Set<() => void>();

function engage() {
  if (engaged) return;
  engaged = true;
  stopListening();
  const callbacks = [...waiting];
  waiting.clear();
  for (const callback of callbacks) callback();
}

let timer: number | undefined;

// The two seconds only run while the tab is visible (prerendered or background tabs wait).
function onVisibility() {
  window.clearTimeout(timer);
  if (document.visibilityState === "visible") timer = window.setTimeout(engage, ENGAGED_AFTER_MS);
}

function startListening() {
  if (listening) return;
  listening = true;
  document.addEventListener("visibilitychange", onVisibility);
  for (const type of ENGAGEMENT_EVENTS) window.addEventListener(type, engage, { capture: true, passive: true });
  onVisibility();
}

function stopListening() {
  window.clearTimeout(timer);
  document.removeEventListener("visibilitychange", onVisibility);
  for (const type of ENGAGEMENT_EVENTS) window.removeEventListener(type, engage, { capture: true });
}

/**
 * Runs `callback` once the visitor has shown they are a person: the page has been visible for
 * two seconds, or they scrolled, clicked, tapped or typed. From 2026-12-06 a scraper network
 * running real browsers through residential proxies made ~25k visits a day that leave within a
 * second; anything gated here (analytics, server checks, link prefetching) never runs for them.
 * Browsers that report automation (navigator.webdriver) never engage. Once engaged, callbacks
 * run at once for the rest of the visit. Returns a function that cancels a pending callback.
 */
export function whenEngaged(callback: () => void): () => void {
  if (typeof window === "undefined" || navigator.webdriver) return () => {};
  if (engaged) {
    callback();
    return () => {};
  }
  waiting.add(callback);
  startListening();
  return () => {
    waiting.delete(callback);
  };
}

/** True once the visitor is engaged (see whenEngaged); always false during server rendering. */
export function useEngaged(): boolean {
  return useSyncExternalStore(
    whenEngaged,
    () => engaged,
    () => false,
  );
}
