import {
  cleanProfile,
  cleanProperties,
  campaign,
  EVENT_NAMES,
  OPT_OUT_KEY,
  pruneQueue,
  QUEUE_KEY,
  referrerHost,
  resolveAnalyticsEndpoint,
  VISITOR_COOKIE,
  VISITOR_KEY,
} from "./analytics-model.mjs";

type AnalyticsEvent = {
  id: string;
  name: string;
  at: number;
  visitor_id: string;
  session_id: string;
  page_id: string;
  path: string;
  locale: string;
  language: string;
  device: string;
  browser: string;
  os: string;
  properties: ReturnType<typeof cleanProperties>;
  profile?: ReturnType<typeof cleanProfile>;
  acquisition?: { referrer_host: string; campaign: Record<string, string> };
};

type NetworkInfo = {
  effectiveType?: string;
  type?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
};

type UADataBrand = { brand: string; version: string };
type UAData = {
  brands?: UADataBrand[];
  mobile?: boolean;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    architecture?: string;
    bitness?: string;
    model?: string;
    platform?: string;
    platformVersion?: string;
    fullVersionList?: UADataBrand[];
  }>;
};

type BatteryManager = { level: number; charging: boolean };
type ExtendedNavigator = Navigator & {
  globalPrivacyControl?: boolean;
  connection?: NetworkInfo;
  deviceMemory?: number;
  userAgentData?: UAData;
  getBattery?: () => Promise<BatteryManager>;
};

const SESSION_KEY = "esmail-analytics-session";
const IDLE_THRESHOLD_MS = 60_000;
const MAX_GENERIC_CLICKS_PER_PAGE = 80;
let memoryQueue: AnalyticsEvent[] = [];
let queueHydrated = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let receive: ((name: string, properties?: Record<string, unknown>) => void) | undefined;
let updateLocale: ((locale: "en" | "ar") => void) | undefined;
let memoryOptOut: boolean | undefined;

export function privacySignal() {
  return (
    navigator.doNotTrack === "1" ||
    (navigator as ExtendedNavigator).globalPrivacyControl === true
  );
}

export function analyticsDisabled() {
  if (privacySignal()) return true;
  if (memoryOptOut !== undefined) return memoryOptOut;
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "true";
  } catch {
    return false;
  }
}

export function setAnalyticsDisabled(disabled: boolean) {
  memoryOptOut = disabled;
  try {
    localStorage.setItem(OPT_OUT_KEY, String(disabled));
  } catch {
    /* In-memory preference below still applies. */
  }
  if (disabled) clearVisitorIdentity();
  window.dispatchEvent(new CustomEvent("portfolio-analytics-preference", { detail: { disabled } }));
}

export function subscribeAnalyticsPreference(notify: () => void) {
  function storage(event: StorageEvent) {
    if (event.key === OPT_OUT_KEY || event.key === null) {
      memoryOptOut = undefined;
      notify();
    }
  }
  window.addEventListener("portfolio-analytics-preference", notify);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener("portfolio-analytics-preference", notify);
    window.removeEventListener("storage", storage);
  };
}

/** Explicit event API; form values, free text, and arbitrary URLs are never accepted. */
export function trackEvent(name: string, properties?: Record<string, unknown>) {
  receive?.(name, properties);
}

/** Updates active locale/path after an instant client-side language switch. */
export function setAnalyticsLocale(locale: "en" | "ar") {
  updateLocale?.(locale);
}

function setVisitorCookie(id: string) {
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${VISITOR_COOKIE}=${encodeURIComponent(id)}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* Cookie storage is optional. */
  }
}

function clearVisitorCookie() {
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${VISITOR_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* Ignore restricted environments. */
  }
}

function clearVisitorIdentity() {
  clearVisitorCookie();
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(VISITOR_KEY);
  } catch {
    /* Ignore storage errors. */
  }
}

function readQueue() {
  if (!queueHydrated) {
    queueHydrated = true;
    try {
      const stored = localStorage.getItem(QUEUE_KEY);
      memoryQueue = pruneQueue(stored ? JSON.parse(stored) : memoryQueue);
    } catch {
      memoryQueue = pruneQueue(memoryQueue);
    }
  }
  return memoryQueue;
}

function persistQueueNow() {
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  memoryQueue = pruneQueue(memoryQueue);
  try {
    if (memoryQueue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(memoryQueue));
    else localStorage.removeItem(QUEUE_KEY);
  } catch {
    /* Storage restrictions must never break navigation or forms. */
  }
}

function writeQueue(events: AnalyticsEvent[], immediate = false) {
  memoryQueue = pruneQueue(events);
  if (immediate || memoryQueue.length === 0) {
    persistQueueNow();
    return;
  }
  if (persistTimer === null) {
    persistTimer = setTimeout(persistQueueNow, 1000);
  }
}

function visitorIdentity() {
  try {
    const raw = localStorage.getItem(VISITOR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { id?: string; visits?: number; last_at?: number };
      if (typeof parsed.id === "string" && /^[a-f0-9-]{36}$/.test(parsed.id)) {
        const now = Date.now();
        const newVisit = !Number.isFinite(parsed.last_at) || now - Number(parsed.last_at) > 30 * 60 * 1000;
        const visits = Math.max(1, Number(parsed.visits) || 1) + (newVisit ? 1 : 0);
        localStorage.setItem(VISITOR_KEY, JSON.stringify({ id: parsed.id, visits, last_at: now }));
        setVisitorCookie(parsed.id);
        return { id: parsed.id, returning: visits > 1, visit_count: visits };
      }
    }
    const id = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, JSON.stringify({ id, visits: 1, last_at: Date.now() }));
    setVisitorCookie(id);
    return { id, returning: false, visit_count: 1 };
  } catch {
    return { id: crypto.randomUUID(), returning: false, visit_count: 1 };
  }
}

function sessionId() {
  const now = Date.now();
  try {
    const previous = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
    const valid =
      previous &&
      Number.isFinite(previous.at) &&
      previous.at <= now &&
      now - previous.at < 30 * 60 * 1000 &&
      typeof previous.id === "string" &&
      /^[a-f0-9-]{36}$/.test(previous.id);
    const id = valid ? previous.id : crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id, at: now }));
    return id as string;
  } catch {
    return crypto.randomUUID();
  }
}

function detectBrowser(ua: string) {
  const matchers: Array<[string, RegExp, string]> = [
    ["Edge", /Edg\/([\d.]+)/, "Blink"],
    ["Opera", /OPR\/([\d.]+)/, "Blink"],
    ["Firefox", /Firefox\/([\d.]+)/, "Gecko"],
    ["Chrome", /Chrome\/([\d.]+)/, "Blink"],
    ["Safari", /Version\/([\d.]+).*Safari/, "WebKit"],
  ];
  for (const [name, pattern, engine] of matchers) {
    const match = ua.match(pattern);
    if (match) return { name, version: match[1], engine };
  }
  return { name: "Other", version: "", engine: /Gecko\//.test(ua) ? "Gecko" : /AppleWebKit/.test(ua) ? "WebKit" : "Other" };
}

function detectOS(ua: string) {
  if (/Android\s?([\d.]*)/.test(ua)) return { name: "Android", version: ua.match(/Android\s?([\d.]+)/)?.[1] ?? "" };
  if (/iPhone|iPad|iPod/.test(ua)) return { name: "iOS", version: (ua.match(/OS\s([\d_]+)/)?.[1] ?? "").replace(/_/g, ".") };
  if (/Windows NT\s?([\d.]*)/.test(ua)) return { name: "Windows", version: ua.match(/Windows NT\s?([\d.]+)/)?.[1] ?? "" };
  if (/Mac OS X\s?([\d_.]*)/.test(ua)) return { name: "macOS", version: (ua.match(/Mac OS X\s?([\d_.]+)/)?.[1] ?? "").replace(/_/g, ".") };
  if (/Linux/.test(ua)) return { name: "Linux", version: "" };
  return { name: "Other", version: "" };
}

function detectDeviceType(ua: string) {
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (innerWidth >= 672 && innerWidth < 992 && navigator.maxTouchPoints > 1)) return "tablet";
  if (/Mobi|Android|iPhone|iPod/i.test(ua) || innerWidth < 672) return "mobile";
  return "desktop";
}

function detectVendor(ua: string) {
  if (/iPhone|iPad|Macintosh/.test(ua)) return "Apple";
  if (/Samsung|SM-|GT-/.test(ua)) return "Samsung";
  if (/Pixel/.test(ua)) return "Google";
  if (/Huawei|HUAWEI/.test(ua)) return "Huawei";
  if (/Xiaomi|Redmi|POCO|Mi\s/.test(ua)) return "Xiaomi";
  return undefined;
}

function safeMatchMedia(query: string) {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

function testStorage(storage: Storage | undefined) {
  try {
    if (!storage) return false;
    const key = "__esmail_probe__";
    storage.setItem(key, "1");
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function collectFastProfile(
  browserInfo: { name: string; version: string; engine: string },
  osInfo: { name: string; version: string },
  deviceType: string,
  visitor: { returning: boolean; visit_count: number },
  ua: string
) {
  const nav = navigator as ExtendedNavigator;
  const conn = nav.connection;
  const orientation =
    screen.orientation?.type?.replace(/-primary|-secondary/, "") ||
    (innerWidth >= innerHeight ? "landscape" : "portrait");
  const zoomRaw =
    window.visualViewport?.scale && window.visualViewport.scale !== 1
      ? window.visualViewport.scale
      : outerWidth > 0 && innerWidth > 0
        ? outerWidth / innerWidth
        : 1;
  const zoomApprox = Number.isFinite(zoomRaw) && zoomRaw > 0.25 && zoomRaw < 5 ? Math.round(zoomRaw * 100) / 100 : 1;

  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }

  return cleanProfile({
    // Network (browser instant properties)
    effective_type: conn?.effectiveType,
    connection_type: conn?.type,
    downlink_mbps: conn?.downlink,
    rtt_ms: conn?.rtt,
    save_data: typeof conn?.saveData === "boolean" ? conn.saveData : undefined,

    // Device & Hardware (instant getters only, 0ms)
    device_type: deviceType,
    os_name: osInfo.name,
    os_version: osInfo.version || undefined,
    device_vendor: detectVendor(ua),
    cpu_cores: nav.hardwareConcurrency,
    ram_gb: nav.deviceMemory,
    touch_support: "ontouchstart" in window || (nav.maxTouchPoints ?? 0) > 0,
    max_touch_points: nav.maxTouchPoints ?? 0,

    // Browser & Privacy (instant getters & API presence only — NO WebGL context creation)
    browser_name: browserInfo.name,
    browser_version: browserInfo.version || undefined,
    browser_engine: browserInfo.engine,
    languages: Array.isArray(nav.languages) && nav.languages.length ? [...nav.languages] : [nav.language],
    timezone,
    utc_offset_min: -new Date().getTimezoneOffset(),
    js_enabled: true,
    cookies_enabled: Boolean(nav.cookieEnabled),
    do_not_track: nav.doNotTrack ?? "unspecified",
    global_privacy_control: Boolean(nav.globalPrivacyControl),
    webdriver: Boolean(nav.webdriver),
    features: {
      wasm: typeof WebAssembly === "object",
      webrtc: "RTCPeerConnection" in window,
      webgl: "WebGLRenderingContext" in window,
      webgl2: "WebGL2RenderingContext" in window,
      webgpu: "gpu" in nav,
      service_worker: "serviceWorker" in nav,
    },

    // Screen & Display (Section 4 green items — all instant)
    screen_w: screen.width,
    screen_h: screen.height,
    avail_w: screen.availWidth,
    avail_h: screen.availHeight,
    viewport_w: innerWidth,
    viewport_h: innerHeight,
    dpr: window.devicePixelRatio || 1,
    color_depth: screen.colorDepth,
    pixel_depth: screen.pixelDepth,
    orientation,
    zoom_approx: zoomApprox,
    color_scheme: safeMatchMedia("(prefers-color-scheme: dark)") ? "dark" : "light",
    contrast_pref: safeMatchMedia("(prefers-contrast: more)")
      ? "more"
      : safeMatchMedia("(prefers-contrast: less)")
        ? "less"
        : "no-preference",
    reduced_motion: safeMatchMedia("(prefers-reduced-motion: reduce)"),
    hdr: safeMatchMedia("(dynamic-range: high)"),
    color_gamut: safeMatchMedia("(color-gamut: rec2020)")
      ? "rec2020"
      : safeMatchMedia("(color-gamut: p3)")
        ? "p3"
        : "srgb",

    // Visitor / Storage recognition
    returning: visitor.returning,
    visit_count: visitor.visit_count,
    storage: {
      local_storage: testStorage(window.localStorage),
      session_storage: testStorage(window.sessionStorage),
      cookies: Boolean(nav.cookieEnabled),
    },
  });
}

function scheduleIdle(task: () => void) {
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
    .requestIdleCallback;
  if (typeof ric === "function") {
    const id = ric(task, { timeout: 2000 });
    return () => {
      const cancelRic = (window as Window & { cancelIdleCallback?: (handle: number) => void }).cancelIdleCallback;
      cancelRic?.(id);
    };
  }
  const timer = setTimeout(task, 600);
  return () => clearTimeout(timer);
}

function nearestSection(node: EventTarget | Node | null): string | undefined {
  const el = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
  return el?.closest<HTMLElement>("section[id], header, footer")?.id || undefined;
}

export function startAnalytics(locale: "en" | "ar", endpointValue?: string, basePath = "") {
  if (typeof window.crypto?.randomUUID !== "function") return () => {};

  const endpoint = resolveAnalyticsEndpoint(endpointValue, location.origin, basePath);
  const sameOriginEndpoint = Boolean(endpoint && new URL(endpoint).origin === location.origin);
  const pageId = crypto.randomUUID();
  const ua = navigator.userAgent;
  const browserInfo = detectBrowser(ua);
  const osInfo = detectOS(ua);
  const deviceType = detectDeviceType(ua);

  let enabled = !analyticsDisabled();
  let visitor: { id: string; returning: boolean; visit_count: number } | null = enabled ? visitorIdentity() : null;
  let session = "";
  let transportUnavailable = false;
  let inFlight: AbortController | null = null;
  let scrollFrame = 0;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  let selectionTimer: ReturnType<typeof setTimeout> | null = null;
  let cancelIdleProfile: (() => void) | null = null;

  let activeSince: number | null = document.visibilityState === "visible" ? performance.now() : null;
  let totalForegroundMs = 0;
  let lastActivityAt = Date.now();
  let totalClicks = 0;
  let genericClicks = 0;
  let maxScrollPercent = 0;
  let stopped = false;

  const seenSections = new Set<string>();
  const depths = new Set<number>();
  const sections = new Set(["home", "projects", "about", "skills", "experience", "certificates", "faq", "contact"]);

  const context = {
    page_id: pageId,
    path: locale === "ar" ? "/ar/" : "/",
    locale,
    language: navigator.language.split("-")[0].slice(0, 8),
    device: deviceType,
    browser: browserInfo.name,
    os: osInfo.name,
  };

  function record(
    name: string,
    properties: Record<string, unknown> = {},
    extra?: { profile?: ReturnType<typeof cleanProfile>; immediate?: boolean; virtual?: boolean }
  ) {
    if (!enabled || !visitor || stopped || !EVENT_NAMES.has(name)) return;
    session = sessionId();
    const event: AnalyticsEvent = {
      id: crypto.randomUUID(),
      name,
      at: Date.now(),
      visitor_id: visitor.id,
      session_id: session,
      ...context,
      properties: cleanProperties(properties),
    };
    if (name === "page_view" && !extra?.virtual) {
      event.acquisition = {
        referrer_host: referrerHost(document.referrer, location.hostname),
        campaign: campaign(location.search),
      };
    }
    if (extra?.profile && Object.keys(extra.profile).length) {
      event.profile = extra.profile;
    }
    writeQueue([...readQueue(), event], extra?.immediate);
  }

  function noteActivity() {
    const now = Date.now();
    const gap = now - lastActivityAt;
    lastActivityAt = now;
    if (gap >= IDLE_THRESHOLD_MS && document.visibilityState === "visible") {
      record("idle", { duration_ms: gap });
    }
  }

  async function flush(useBeacon = false) {
    if (!endpoint || transportUnavailable || !enabled || !navigator.onLine) return;
    const events = readQueue().slice(0, 20);
    if (!events.length) return;

    const payload = JSON.stringify({ schema_version: 2, events });

    // On page unload/hide, sendBeacon guarantees zero delay to navigation.
    if (useBeacon && typeof navigator.sendBeacon === "function") {
      try {
        const blob = new Blob([payload], { type: "application/json" });
        if (navigator.sendBeacon(endpoint, blob)) {
          const delivered = new Set(events.map(event => event.id));
          writeQueue(
            readQueue().filter(event => !delivered.has(event.id)),
            true
          );
          return;
        }
      } catch {
        /* Fall through to keepalive fetch. */
      }
    }

    if (inFlight) return;
    const controller = new AbortController();
    inFlight = controller;
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        credentials: sameOriginEndpoint ? "same-origin" : "omit",
        referrerPolicy: sameOriginEndpoint ? "strict-origin-when-cross-origin" : "no-referrer",
        keepalive: true,
        signal: controller.signal,
      });
      if (response.ok && enabled) {
        const delivered = new Set(events.map(event => event.id));
        writeQueue(
          readQueue().filter(event => !delivered.has(event.id)),
          true
        );
      } else if (response.status === 404 || response.status === 405) {
        // Static-only host without backend endpoint: stop retrying during this session.
        transportUnavailable = true;
      }
    } catch {
      /* Retry on the next flush; retain bounded events until acknowledged. */
    } finally {
      clearTimeout(timeout);
      if (inFlight === controller) inFlight = null;
    }
  }

  function engagement(immediate = false) {
    if (activeSince === null) return;
    const now = performance.now();
    const duration = Math.round(now - activeSince);
    activeSince = document.visibilityState === "visible" ? now : null;
    if (duration > 0) {
      totalForegroundMs += duration;
      record("engagement", { duration_ms: duration }, { immediate });
    }
  }

  function collectAsyncProfile() {
    const nav = navigator as ExtendedNavigator;
    const tasks: Promise<Record<string, unknown>>[] = [];

    if (typeof nav.userAgentData?.getHighEntropyValues === "function") {
      tasks.push(
        nav.userAgentData
          .getHighEntropyValues([
            "architecture",
            "bitness",
            "model",
            "platform",
            "platformVersion",
            "fullVersionList",
          ])
          .then(hints => {
            const matchedBrand = hints.fullVersionList?.find(
              b => !/Not.?A.?Brand|Chromium/i.test(b.brand)
            );
            return {
              os_name: hints.platform || undefined,
              os_version: hints.platformVersion || undefined,
              device_model: hints.model || undefined,
              cpu_arch: hints.architecture || undefined,
              cpu_bitness: hints.bitness || undefined,
              browser_name: matchedBrand?.brand || undefined,
              browser_version: matchedBrand?.version || undefined,
            };
          })
          .catch(() => ({}))
      );
    }

    if (typeof nav.getBattery === "function") {
      tasks.push(
        nav
          .getBattery()
          .then(battery => ({
            battery_level: Math.round(battery.level * 100),
            battery_charging: Boolean(battery.charging),
          }))
          .catch(() => ({}))
      );
    }

    if (!tasks.length) return;
    void Promise.all(tasks).then(parts => {
      if (stopped || !enabled) return;
      const merged = cleanProfile(Object.assign({}, ...parts));
      if (Object.keys(merged).length) {
        record("device_profile", {}, { profile: merged });
      }
    });
  }

  function scrollDepth() {
    scrollFrame = 0;
    if (!enabled) return;
    const scrollHeight = Math.max(1, document.documentElement.scrollHeight);
    const percent = Math.min(100, Math.round(((scrollY + innerHeight) / scrollHeight) * 100));
    if (percent > maxScrollPercent) maxScrollPercent = percent;
    for (const depth of [25, 50, 75, 100]) {
      if (percent >= depth && !depths.has(depth)) {
        depths.add(depth);
        record("scroll_depth", { percent: depth });
      }
    }
  }

  function onScroll() {
    if (!enabled) return;
    noteActivity();
    if (!scrollFrame) scrollFrame = requestAnimationFrame(scrollDepth);
  }

  const observer =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(
          entries => {
            if (!enabled) return;
            for (const entry of entries) {
              if (entry.isIntersecting && sections.has(entry.target.id) && !seenSections.has(entry.target.id)) {
                seenSections.add(entry.target.id);
                record("section_view", { target: entry.target.id });
              }
            }
          },
          { threshold: 0.15 }
        )
      : null;

  function observeSections() {
    document.querySelectorAll("main section[id]").forEach(section => observer?.observe(section));
  }
  if (enabled) observeSections();

  function clickCoords(event: MouseEvent) {
    const x_pct = innerWidth > 0 ? Math.min(100, Math.max(0, Math.round((event.clientX / innerWidth) * 1000) / 10)) : 0;
    const y_pct = innerHeight > 0 ? Math.min(100, Math.max(0, Math.round((event.clientY / innerHeight) * 1000) / 10)) : 0;
    return { x_pct, y_pct };
  }

  function click(event: MouseEvent) {
    if (!enabled || !(event.target instanceof Element)) return;
    noteActivity();
    totalClicks += 1;
    const coords = clickCoords(event);
    const section = nearestSection(event.target);

    const explicit = event.target.closest<HTMLElement>("[data-analytics-event]");
    if (explicit) {
      record(explicit.dataset.analyticsEvent ?? "", { target: explicit.dataset.analyticsTarget, section, ...coords });
      return;
    }
    if (event.target.closest(".theme-toggle")) {
      record("theme_toggle", { ...coords });
      return;
    }
    const link = event.target.closest<HTMLAnchorElement>("a[href]");
    if (link) {
      if (link.classList.contains("language-switch")) {
        // Navbar emits language_switch before flipping hrefLang on client-side switches.
        if (event.defaultPrevented) return;
        const targetLang = link.getAttribute("hreflang") === "ar" ? "ar" : "en";
        record("language_switch", { target: targetLang, ...coords });
        return;
      }
      if (link.hash && link.origin === location.origin && sections.has(link.hash.slice(1))) {
        record("navigation", { target: link.hash.slice(1), ...coords });
        return;
      }
      if (link.protocol === "mailto:" || link.protocol === "tel:") {
        record("contact_link", { target: link.protocol === "mailto:" ? "email" : "phone", section, ...coords });
        return;
      }
      if (link.origin !== location.origin && /^https?:$/.test(link.protocol)) {
        const known: Record<string, string> = {
          "github.com": "github",
          "www.linkedin.com": "linkedin",
          "apps.apple.com": "app-store",
          "play.google.com": "google-play",
          "pub.dev": "pub-dev",
          "wa.me": "whatsapp",
          "www.facebook.com": "facebook",
          "www.instagram.com": "instagram",
          "www.nexumind.com": "nexumind",
          "alwahbani.com": "alwahbani",
          "englishapexintl.com": "englishapex",
          "www.englishapexintl.com": "englishapex",
        };
        record(link.closest(".project-card, .project-dialog") ? "project_link" : "external_link", {
          target: known[link.hostname] ?? "external",
          section,
          ...coords,
        });
        return;
      }
    }

    // Record general clicks (bounded) to capture click counts and click heatmap positions without flooding.
    if (genericClicks < MAX_GENERIC_CLICKS_PER_PAGE) {
      genericClicks += 1;
      const tag = event.target.tagName.toLowerCase();
      record("click", { tag, section, count: totalClicks, ...coords });
    }
  }

  function submit(event: SubmitEvent) {
    if (event.target instanceof HTMLFormElement && event.target.classList.contains("contact-form")) {
      noteActivity();
      record("contact_submit", { section: "contact" });
    }
  }

  function onResize() {
    if (!enabled) return;
    if (resizeTimer !== null) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      const orientation = innerWidth >= innerHeight ? "landscape" : "portrait";
      record("viewport_resize", { width: innerWidth, height: innerHeight, orientation });
    }, 500);
  }

  function onSelectionChange() {
    if (!enabled) return;
    if (selectionTimer !== null) clearTimeout(selectionTimer);
    selectionTimer = setTimeout(() => {
      selectionTimer = null;
      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? "";
      if (text.length >= 3) {
        record("text_select", {
          section: nearestSection(selection?.anchorNode ?? null),
          length: Math.min(text.length, 5000),
        });
      }
    }, 700);
  }

  function onCopy(event: ClipboardEvent) {
    if (!enabled) return;
    noteActivity();
    const len = window.getSelection()?.toString().length ?? 0;
    record("copy", { section: nearestSection(event.target), length: Math.min(len, 5000) });
  }

  function onPaste(event: ClipboardEvent) {
    if (!enabled) return;
    noteActivity();
    const len = event.clipboardData?.getData("text/plain")?.length ?? 0;
    record("paste", { section: nearestSection(event.target), length: Math.min(len, 5000) });
  }

  function onKeyActivity() {
    if (enabled) noteActivity();
  }

  function visibility() {
    if (document.visibilityState === "hidden") {
      engagement(true);
      record("tab_hidden", { duration_ms: totalForegroundMs }, { immediate: true });
      void flush(true);
    } else {
      activeSince = performance.now();
      lastActivityAt = Date.now();
      record("tab_visible");
    }
  }

  function leave() {
    engagement(true);
    activeSince = null;
    record(
      "page_exit",
      { duration_ms: totalForegroundMs, count: totalClicks, percent: maxScrollPercent },
      { immediate: true }
    );
    void flush(true);
  }

  function restore(event: PageTransitionEvent) {
    if (event.persisted) {
      activeSince = performance.now();
      lastActivityAt = Date.now();
      void flush();
    }
  }

  function preference() {
    enabled = !analyticsDisabled();
    observer?.disconnect();
    if (!enabled) {
      inFlight?.abort();
      visitor = null;
      writeQueue([], true);
      clearVisitorIdentity();
    } else {
      visitor = visitorIdentity();
      seenSections.clear();
      depths.clear();
      activeSince = document.visibilityState === "visible" ? performance.now() : null;
      const fastProfile = collectFastProfile(browserInfo, osInfo, deviceType, visitor, ua);
      record("page_view", {}, { profile: fastProfile });
      scrollDepth();
      observeSections();
      cancelIdleProfile = scheduleIdle(collectAsyncProfile);
    }
  }

  receive = (name, props) => record(name, props);
  updateLocale = (nextLocale) => {
    if (stopped || context.locale === nextLocale) return;
    if (enabled && document.visibilityState === "visible") engagement();
    context.locale = nextLocale;
    context.path = nextLocale === "ar" ? "/ar/" : "/";
    if (enabled) {
      visitor = visitor ?? visitorIdentity();
      seenSections.clear();
      depths.clear();
      record("page_view", {}, { virtual: true });
      scrollDepth();
      observeSections();
    }
  };

  if (enabled && visitor) {
    const fastProfile = collectFastProfile(browserInfo, osInfo, deviceType, visitor, ua);
    record("page_view", {}, { profile: fastProfile });
    scrollDepth();
    cancelIdleProfile = scheduleIdle(() => {
      collectAsyncProfile();
      void flush();
    });
  } else {
    writeQueue([], true);
    clearVisitorIdentity();
  }

  const timer = setInterval(() => {
    if (document.visibilityState === "visible") engagement();
    void flush();
  }, 30_000);

  function onOnline() {
    void flush();
  }

  document.addEventListener("click", click, { passive: true });
  document.addEventListener("submit", submit);
  document.addEventListener("visibilitychange", visibility);
  document.addEventListener("selectionchange", onSelectionChange);
  document.addEventListener("copy", onCopy);
  document.addEventListener("paste", onPaste);
  document.addEventListener("keydown", onKeyActivity, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("pagehide", leave);
  window.addEventListener("pageshow", restore);
  window.addEventListener("online", onOnline);

  const unsubscribePreference = subscribeAnalyticsPreference(preference);

  return () => {
    engagement(true);
    void flush(true);
    stopped = true;
    if (receive) receive = undefined;
    if (updateLocale) updateLocale = undefined;
    observer?.disconnect();
    clearInterval(timer);
    if (resizeTimer !== null) clearTimeout(resizeTimer);
    if (selectionTimer !== null) clearTimeout(selectionTimer);
    cancelIdleProfile?.();
    cancelAnimationFrame(scrollFrame);
    document.removeEventListener("click", click);
    document.removeEventListener("submit", submit);
    document.removeEventListener("visibilitychange", visibility);
    document.removeEventListener("selectionchange", onSelectionChange);
    document.removeEventListener("copy", onCopy);
    document.removeEventListener("paste", onPaste);
    document.removeEventListener("keydown", onKeyActivity);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pagehide", leave);
    window.removeEventListener("pageshow", restore);
    window.removeEventListener("online", onOnline);
    unsubscribePreference();
  };
}
