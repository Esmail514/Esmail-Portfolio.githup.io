import { realpathSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

function increment(map, key, by = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + by);
}

function topEntries(map, limit = 10) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, count]) => ({ key, count }));
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

async function readNdjsonFiles(dataDir, prefix, days = 30) {
  let files = [];
  try {
    files = await readdir(dataDir);
  } catch {
    return [];
  }
  const cutoff = new Date(Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const matching = files
    .filter(name => name.startsWith(`${prefix}-`) && name.endsWith('.ndjson'))
    .filter(name => name.slice(prefix.length + 1, prefix.length + 11) >= cutoff)
    .sort();

  const records = [];
  for (const file of matching) {
    const text = await readFile(join(dataDir, file), 'utf8').catch(() => '');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        records.push(JSON.parse(line));
      } catch {
        /* Skip malformed lines. */
      }
    }
  }
  return records;
}

/**
 * Generates an offline/server-side analytics & behavioral inference report (0ms browser cost).
 */
export async function buildAnalyticsReport({
  dataDir = process.env.ANALYTICS_DATA_DIR || resolve(process.cwd(), 'data', 'analytics'),
  days = 30,
} = {}) {
  const [eventRows, requestRows, contactRows] = await Promise.all([
    readNdjsonFiles(dataDir, 'events', days),
    readNdjsonFiles(dataDir, 'requests', days),
    readNdjsonFiles(dataDir, 'contacts', days),
  ]);

  const visitors = new Set();
  const sessions = new Map();
  const returningVisitors = new Set();

  const countries = new Map();
  const cities = new Map();
  const regions = new Map();
  const isps = new Map();
  const asns = new Map();
  const ipVersions = new Map();
  const connectionTypes = new Map();

  const devices = new Map();
  const osMap = new Map();
  const browsers = new Map();
  const locales = new Map();
  const timezones = new Map();
  const colorSchemes = new Map();
  const screens = new Map();

  const sections = new Map();
  const projects = new Map();
  const certificates = new Map();
  const outbound = new Map();
  const referrers = new Map();
  const activeHoursUtc = new Map();

  const webVitals = { FCP: [], LCP: [], CLS: [], INP: [], TTFB: [] };
  const downlinks = [];
  const rtts = [];
  const cpuCores = [];
  const ramValues = [];

  let pageViews = 0;
  let totalClicks = 0;
  let copyEvents = 0;
  let pasteEvents = 0;
  let selectEvents = 0;
  let idleEvents = 0;
  let vpnOrProxyEvents = 0;
  let torEvents = 0;
  let hostingEvents = 0;
  let webdriverEvents = 0;

  for (const row of eventRows) {
    const ev = row.event;
    const srv = row.server || {};
    const geo = srv.geo || {};
    if (!ev) continue;

    const vid = ev.visitor_id || srv.headers?.visitor_cookie || srv.ip || 'anonymous';
    const sid = ev.session_id || ev.page_id || vid;
    visitors.add(vid);

    if (!sessions.has(sid)) {
      sessions.set(sid, {
        visitor: vid,
        durationMs: 0,
        maxScroll: 0,
        clicks: 0,
        sections: new Set(),
        openedProjects: 0,
        openedCerts: 0,
        contactIntent: false,
        githubOrDevClick: false,
        os: ev.os,
        webdriver: false,
        vpnOrHosting: false,
      });
    }
    const sess = sessions.get(sid);

    if (ev.at) {
      const hour = String(new Date(ev.at).getUTCHours()).padStart(2, '0');
      increment(activeHoursUtc, `${hour}:00`);
    }

    if (ev.name === 'page_view') {
      pageViews += 1;
      increment(locales, ev.locale);
      increment(devices, ev.device);
      increment(osMap, ev.os);
      increment(browsers, ev.browser);
      increment(ipVersions, srv.ip_version);
      if (ev.acquisition?.referrer_host) increment(referrers, ev.acquisition.referrer_host);

      if (geo.country) increment(countries, geo.country);
      if (geo.city) increment(cities, `${geo.city}${geo.country_code ? `, ${geo.country_code}` : ''}`);
      if (geo.region) increment(regions, geo.region);
      if (geo.isp) increment(isps, geo.isp);
      if (geo.asn) increment(asns, geo.asn);
      if (geo.is_vpn_or_proxy) {
        vpnOrProxyEvents += 1;
        sess.vpnOrHosting = true;
      }
      if (geo.is_tor) {
        torEvents += 1;
        sess.vpnOrHosting = true;
      }
      if (geo.is_hosting) {
        hostingEvents += 1;
        sess.vpnOrHosting = true;
      }

      const prof = ev.profile || {};
      if (prof.returning) returningVisitors.add(vid);
      if (prof.timezone) increment(timezones, prof.timezone);
      if (prof.color_scheme) increment(colorSchemes, prof.color_scheme);
      if (prof.screen_w && prof.screen_h) increment(screens, `${prof.screen_w}x${prof.screen_h}`);
      if (prof.effective_type) increment(connectionTypes, prof.effective_type);
      if (typeof prof.downlink_mbps === 'number') downlinks.push(prof.downlink_mbps);
      if (typeof prof.rtt_ms === 'number') rtts.push(prof.rtt_ms);
      if (typeof prof.cpu_cores === 'number') cpuCores.push(prof.cpu_cores);
      if (typeof prof.ram_gb === 'number') ramValues.push(prof.ram_gb);
      if (prof.webdriver) {
        webdriverEvents += 1;
        sess.webdriver = true;
      }
    } else if (ev.name === 'section_view') {
      if (ev.properties?.target) {
        increment(sections, ev.properties.target);
        sess.sections.add(ev.properties.target);
      }
    } else if (ev.name === 'scroll_depth') {
      const pct = Number(ev.properties?.percent || 0);
      if (pct > sess.maxScroll) sess.maxScroll = pct;
    } else if (ev.name === 'engagement') {
      sess.durationMs += Number(ev.properties?.duration_ms || 0);
    } else if (ev.name === 'project_open' || ev.name === 'project_link') {
      sess.openedProjects += 1;
      sess.clicks += 1;
      totalClicks += 1;
      if (ev.properties?.target) increment(projects, ev.properties.target);
      if (ev.properties?.target === 'github' || ev.properties?.target === 'pub-dev') sess.githubOrDevClick = true;
    } else if (ev.name === 'certificate_open' || ev.name === 'certificate_verify') {
      sess.openedCerts += 1;
      sess.clicks += 1;
      totalClicks += 1;
      if (ev.properties?.target) increment(certificates, ev.properties.target);
    } else if (ev.name === 'external_link') {
      sess.clicks += 1;
      totalClicks += 1;
      if (ev.properties?.target) increment(outbound, ev.properties.target);
      if (ev.properties?.target === 'github') sess.githubOrDevClick = true;
      if (ev.properties?.target === 'linkedin') sess.contactIntent = true;
    } else if (ev.name === 'contact_link' || ev.name === 'contact_submit') {
      sess.contactIntent = true;
      sess.clicks += 1;
      totalClicks += 1;
    } else if (ev.name === 'click') {
      sess.clicks += 1;
      totalClicks += 1;
    } else if (ev.name === 'copy') {
      copyEvents += 1;
    } else if (ev.name === 'paste') {
      pasteEvents += 1;
    } else if (ev.name === 'text_select') {
      selectEvents += 1;
    } else if (ev.name === 'idle') {
      idleEvents += 1;
    } else if (ev.name === 'web_vital') {
      const metric = ev.properties?.target;
      const val = ev.properties?.value;
      if (metric && metric in webVitals && typeof val === 'number') webVitals[metric].push(val);
    }
  }

  // Offline behavioral & technical inference (Section 11 — 0ms impact on browser)
  const sessionList = [...sessions.values()];
  const sessionCount = sessionList.length;
  const avgDurationSec = sessionCount
    ? Math.round(sessionList.reduce((sum, s) => sum + s.durationMs, 0) / sessionCount / 100) / 10
    : 0;
  const avgScrollDepth = sessionCount
    ? Math.round(sessionList.reduce((sum, s) => sum + s.maxScroll, 0) / sessionCount)
    : 0;

  let engagedReaders = 0;
  let hiringIntentSessions = 0;
  let highTechSessions = 0;
  let suspectedBotSessions = 0;

  for (const s of sessionList) {
    if (s.durationMs >= 30_000 || s.maxScroll >= 75 || s.openedProjects > 0) engagedReaders += 1;
    if (
      s.contactIntent ||
      (s.sections.has('experience') && (s.sections.has('certificates') || s.openedCerts > 0 || s.openedProjects > 0))
    ) {
      hiringIntentSessions += 1;
    }
    if (s.githubOrDevClick || s.os === 'Linux') highTechSessions += 1;
    if (s.webdriver || (s.vpnOrHosting && s.durationMs < 1000 && s.clicks === 0)) suspectedBotSessions += 1;
  }

  // Count non-JS / direct HTTP requests
  const httpMethods = new Map();
  const httpVersions = new Map();
  let tlsEncryptedRequests = 0;
  for (const req of requestRows) {
    const srv = req.server || {};
    increment(httpMethods, srv.method);
    increment(httpVersions, srv.http_version);
    if (srv.tls?.encrypted) tlsEncryptedRequests += 1;
  }

  return {
    generated_at: new Date().toISOString(),
    window_days: days,
    overview: {
      page_views: pageViews,
      server_http_page_requests: requestRows.length,
      unique_visitors: visitors.size,
      returning_visitors: returningVisitors.size,
      sessions: sessionCount,
      avg_session_duration_sec: avgDurationSec,
      avg_scroll_depth_pct: avgScrollDepth,
      total_clicks: totalClicks,
      contact_submissions: contactRows.length,
    },
    web_vitals_p75: {
      FCP: percentile(webVitals.FCP, 75),
      LCP: percentile(webVitals.LCP, 75),
      CLS: percentile(webVitals.CLS, 75),
      INP: percentile(webVitals.INP, 75),
      TTFB: percentile(webVitals.TTFB, 75),
    },
    network_and_geo: {
      top_countries: topEntries(countries),
      top_cities: topEntries(cities),
      top_regions: topEntries(regions),
      top_isps: topEntries(isps),
      top_asns: topEntries(asns),
      ip_versions: topEntries(ipVersions),
      connection_types: topEntries(connectionTypes),
      median_downlink_mbps: percentile(downlinks, 50),
      median_rtt_ms: percentile(rtts, 50),
      vpn_or_proxy_views: vpnOrProxyEvents,
      tor_views: torEvents,
      datacenter_hosting_views: hostingEvents,
    },
    device_and_display: {
      devices: topEntries(devices),
      operating_systems: topEntries(osMap),
      browsers: topEntries(browsers),
      locales: topEntries(locales),
      timezones: topEntries(timezones),
      color_schemes: topEntries(colorSchemes),
      top_screens: topEntries(screens),
      median_cpu_cores: percentile(cpuCores, 50),
      median_ram_gb: percentile(ramValues, 50),
    },
    behavior: {
      top_sections: topEntries(sections),
      top_projects: topEntries(projects),
      top_certificates: topEntries(certificates),
      top_outbound_links: topEntries(outbound),
      top_referrers: topEntries(referrers),
      peak_hours_utc: topEntries(activeHoursUtc, 24),
      copy_events: copyEvents,
      paste_events: pasteEvents,
      text_select_events: selectEvents,
      idle_events: idleEvents,
    },
    http_traffic: {
      methods: topEntries(httpMethods),
      http_versions: topEntries(httpVersions),
      tls_encrypted_requests: tlsEncryptedRequests,
    },
    inferred_insights: {
      engaged_reader_rate_pct: sessionCount ? Math.round((engagedReaders / sessionCount) * 100) : 0,
      hiring_or_recruiter_intent_sessions: hiringIntentSessions,
      high_technical_profile_sessions: highTechSessions,
      suspected_automated_or_risk_sessions: suspectedBotSessions,
      webdriver_signals: webdriverEvents,
    },
  };
}

function isDirectEntry(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return pathToFileURL(realpathSync(process.argv[1])).href === pathToFileURL(realpathSync(fileURLToPath(metaUrl))).href;
  } catch {
    return metaUrl === pathToFileURL(process.argv[1]).href;
  }
}

// CLI execution: `node scripts/analytics-insights.mjs [--days=30] [--json]`
if (isDirectEntry(import.meta.url)) {
  const daysArg = process.argv.find(arg => arg.startsWith('--days='));
  const days = daysArg ? Number(daysArg.split('=')[1]) || 30 : 30;
  const asJson = process.argv.includes('--json');
  const report = await buildAnalyticsReport({ days });
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`\n=== Portfolio Analytics Report (last ${report.window_days} days) ===`);
    console.log(`Page views: ${report.overview.page_views} | Unique visitors: ${report.overview.unique_visitors} | Sessions: ${report.overview.sessions}`);
    console.log(`Avg duration: ${report.overview.avg_session_duration_sec}s | Avg scroll: ${report.overview.avg_scroll_depth_pct}% | Contacts: ${report.overview.contact_submissions}`);
    console.log(`Top countries:`, report.network_and_geo.top_countries.map(c => `${c.key} (${c.count})`).join(', ') || 'none yet');
    console.log(`Top cities:`, report.network_and_geo.top_cities.map(c => `${c.key} (${c.count})`).join(', ') || 'none yet');
    console.log(`Web Vitals (p75):`, report.web_vitals_p75);
    console.log(`Inferred insights:`, report.inferred_insights);
  }
}
