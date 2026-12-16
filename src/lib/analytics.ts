import { analyticsEndpoint, campaign, cleanProperties, EVENT_NAMES, OPT_OUT_KEY, pruneQueue, QUEUE_KEY, referrerHost } from "./analytics-model.mjs";

type AnalyticsEvent = {
  id: string; name: string; at: number; session_id: string; page_id: string;
  path: string; locale: string; language: string; device: string; browser: string; os: string;
  properties: ReturnType<typeof cleanProperties>;
  acquisition?: { referrer_host: string; campaign: Record<string, string> };
};

const SESSION_KEY = "esmail-analytics-session";
let memoryQueue: AnalyticsEvent[] = [];
let receive: ((name: string, properties?: Record<string, unknown>) => void) | undefined;
let memoryOptOut: boolean | undefined;

export function privacySignal() {
  return navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

export function analyticsDisabled() {
  if (privacySignal()) return true;
  if (memoryOptOut !== undefined) return memoryOptOut;
  try { return localStorage.getItem(OPT_OUT_KEY) === "true"; } catch { return false; }
}

export function setAnalyticsDisabled(disabled: boolean) {
  memoryOptOut = disabled;
  try { localStorage.setItem(OPT_OUT_KEY, String(disabled)); } catch { /* In-memory preference below still applies. */ }
  window.dispatchEvent(new CustomEvent("portfolio-analytics-preference", { detail: { disabled } }));
}

export function subscribeAnalyticsPreference(notify: () => void) {
  function storage(event: StorageEvent) {
    if (event.key === OPT_OUT_KEY || event.key === null) { memoryOptOut = undefined; notify(); }
  }
  window.addEventListener("portfolio-analytics-preference", notify);
  window.addEventListener("storage", storage);
  return () => { window.removeEventListener("portfolio-analytics-preference", notify); window.removeEventListener("storage", storage); };
}

/** Explicit event API; form values, free text, and URLs are never accepted. */
export function trackEvent(name: string, properties?: Record<string, unknown>) {
  receive?.(name, properties);
}

function readQueue() {
  try {
    const stored = localStorage.getItem(QUEUE_KEY);
    memoryQueue = pruneQueue(stored ? JSON.parse(stored) : memoryQueue);
  } catch { memoryQueue = pruneQueue(memoryQueue); }
  return memoryQueue;
}

function writeQueue(events: AnalyticsEvent[]) {
  memoryQueue = pruneQueue(events);
  try {
    if (memoryQueue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(memoryQueue));
    else localStorage.removeItem(QUEUE_KEY);
  } catch { /* Storage restrictions must never break navigation or forms. */ }
}

function sessionId() {
  const now = Date.now();
  try {
    const previous = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
    const id = previous && Number.isFinite(previous.at) && previous.at <= now && now - previous.at < 30 * 60 * 1000 && typeof previous.id === "string" && /^[a-f0-9-]{36}$/.test(previous.id) ? previous.id : crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id, at: now }));
    return id as string;
  } catch { return crypto.randomUUID(); }
}

export function startAnalytics(locale: "en" | "ar", endpointValue?: string) {
  if (typeof window.crypto?.randomUUID !== "function") return () => {};
  const endpoint = analyticsEndpoint(endpointValue, location.origin);
  const pageId = crypto.randomUUID();
  let session = "";
  let enabled = !analyticsDisabled();
  let inFlight: AbortController | null = null;
  let scrollFrame = 0;
  let activeSince = document.visibilityState === "visible" ? performance.now() : null;
  let stopped = false;
  const seenSections = new Set<string>();
  const depths = new Set<number>();
  const sections = new Set(["home", "projects", "about", "skills", "experience", "certificates", "contact"]);
  const ua = navigator.userAgent;
  const context = {
    page_id: pageId, path: locale === "ar" ? "/ar/" : "/", locale, language: navigator.language.split("-")[0].slice(0, 8),
    device: innerWidth < 672 ? "mobile" : innerWidth < 992 ? "tablet" : "desktop",
    browser: /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other",
    os: /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Other",
  };

  function record(name: string, properties: Record<string, unknown> = {}) {
    if (!enabled || stopped || !EVENT_NAMES.has(name)) return;
    session = sessionId();
    const event: AnalyticsEvent = { id: crypto.randomUUID(), name, at: Date.now(), session_id: session, ...context, properties: cleanProperties(properties) };
    if (name === "page_view") event.acquisition = { referrer_host: referrerHost(document.referrer), campaign: campaign(location.search) };
    writeQueue([...readQueue(), event]);
  }

  async function flush() {
    if (!endpoint || !enabled || stopped || inFlight || !navigator.onLine) return;
    const events = readQueue().slice(0, 20);
    if (!events.length) return;
    const controller = new AbortController();
    inFlight = controller;
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schema_version: 1, events }), credentials: "omit", referrerPolicy: "no-referrer", keepalive: true, signal: controller.signal,
      });
      if (response.ok && enabled) {
        const delivered = new Set(events.map(event => event.id));
        writeQueue(readQueue().filter(event => !delivered.has(event.id)));
      }
    } catch { /* Retry on the next flush; retain bounded events until acknowledged. */ }
    finally { clearTimeout(timeout); if (inFlight === controller) inFlight = null; }
  }

  function engagement() {
    if (activeSince === null) return;
    const now = performance.now();
    const duration = Math.round(now - activeSince);
    activeSince = document.visibilityState === "visible" ? now : null;
    if (duration > 0) record("engagement", { duration_ms: duration });
  }

  function scrollDepth() {
    scrollFrame = 0;
    if (!enabled) return;
    const percent = Math.min(100, Math.round(((scrollY + innerHeight) / document.documentElement.scrollHeight) * 100));
    for (const depth of [25, 50, 75, 100]) if (percent >= depth && !depths.has(depth)) { depths.add(depth); record("scroll_depth", { percent: depth }); }
  }
  function onScroll() { if (enabled && !scrollFrame) scrollFrame = requestAnimationFrame(scrollDepth); }

  const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
    if (!enabled) return;
    for (const entry of entries) if (entry.isIntersecting && sections.has(entry.target.id) && !seenSections.has(entry.target.id)) {
      seenSections.add(entry.target.id); record("section_view", { target: entry.target.id });
    }
  }, { threshold: 0.15 }) : null;
  function observeSections() { document.querySelectorAll("main section[id]").forEach(section => observer?.observe(section)); }
  if (enabled) observeSections();

  function click(event: MouseEvent) {
    if (!enabled || !(event.target instanceof Element)) return;
    const explicit = event.target.closest<HTMLElement>("[data-analytics-event]");
    if (explicit) { record(explicit.dataset.analyticsEvent ?? "", { target: explicit.dataset.analyticsTarget }); return; }
    if (event.target.closest(".theme-toggle")) { record("theme_toggle"); return; }
    const link = event.target.closest<HTMLAnchorElement>("a[href]");
    if (!link) return;
    if (link.classList.contains("language-switch")) { record("language_switch", { target: locale === "ar" ? "en" : "ar" }); return; }
    if (link.hash && link.origin === location.origin && sections.has(link.hash.slice(1))) { record("navigation", { target: link.hash.slice(1) }); return; }
    if (link.protocol === "mailto:" || link.protocol === "tel:") { record("contact_link", { target: link.protocol === "mailto:" ? "email" : "phone" }); return; }
    if (link.origin !== location.origin && /^https?:$/.test(link.protocol)) {
      const known: Record<string, string> = { "github.com": "github", "www.linkedin.com": "linkedin", "apps.apple.com": "app-store", "play.google.com": "google-play", "pub.dev": "pub-dev", "wa.me": "whatsapp", "www.facebook.com": "facebook", "www.instagram.com": "instagram", "www.nexumind.com": "nexumind", "alwahbani.com": "alwahbani" };
      record(link.closest(".project-card, .project-dialog") ? "project_link" : "external_link", { target: known[link.hostname] ?? "external" });
    }
  }

  function submit(event: SubmitEvent) { if (event.target instanceof HTMLFormElement && event.target.classList.contains("contact-form")) record("contact_submit"); }
  function visibility() { if (document.visibilityState === "hidden") { engagement(); void flush(); } else activeSince = performance.now(); }
  function leave() { engagement(); activeSince = null; void flush(); }
  function restore(event: PageTransitionEvent) { if (event.persisted) { activeSince = performance.now(); void flush(); } }
  function preference() {
    enabled = !analyticsDisabled();
    observer?.disconnect();
    if (!enabled) { inFlight?.abort(); writeQueue([]); try { sessionStorage.removeItem(SESSION_KEY); } catch {} }
    else { seenSections.clear(); depths.clear(); activeSince = document.visibilityState === "visible" ? performance.now() : null; record("page_view"); scrollDepth(); observeSections(); }
  }

  receive = record;
  if (enabled) { record("page_view"); scrollDepth(); void flush(); } else writeQueue([]);
  const timer = setInterval(() => { if (document.visibilityState === "visible") engagement(); void flush(); }, 30000);
  document.addEventListener("click", click);
  document.addEventListener("submit", submit);
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pagehide", leave);
  window.addEventListener("pageshow", restore);
  window.addEventListener("online", flush);
  const unsubscribePreference = subscribeAnalyticsPreference(preference);
  return () => {
    engagement(); void flush(); stopped = true;
    if (receive === record) receive = undefined;
    observer?.disconnect(); clearInterval(timer); cancelAnimationFrame(scrollFrame);
    document.removeEventListener("click", click); document.removeEventListener("submit", submit); document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("scroll", onScroll); window.removeEventListener("pagehide", leave); window.removeEventListener("pageshow", restore); window.removeEventListener("online", flush);
    unsubscribePreference();
  };
}
