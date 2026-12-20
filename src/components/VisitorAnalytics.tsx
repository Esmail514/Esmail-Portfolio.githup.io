"use client";

import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";
import { startAnalytics, trackEvent } from "@/lib/analytics";

const metrics = new Set(["FCP", "LCP", "CLS", "INP", "TTFB"]);
function reportMetric(metric: { name: string; value: number }) {
  if (metrics.has(metric.name)) trackEvent("web_vital", { target: metric.name, value: metric.value });
}

export default function VisitorAnalytics({ locale }: { locale: "en" | "ar" }) {
  useEffect(
    () =>
      startAnalytics(
        locale,
        process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT,
        process.env.NEXT_PUBLIC_BASE_PATH || ""
      ),
    [locale]
  );
  useReportWebVitals(reportMetric);
  return null;
}
