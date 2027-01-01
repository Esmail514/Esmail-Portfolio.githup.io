"use client";

import { useEffect, useRef } from "react";
import { useReportWebVitals } from "next/web-vitals";
import { setAnalyticsLocale, startAnalytics, trackEvent } from "@/lib/analytics";

const metrics = new Set(["FCP", "LCP", "CLS", "INP", "TTFB"]);
function reportMetric(metric: { name: string; value: number }) {
  if (metrics.has(metric.name)) trackEvent("web_vital", { target: metric.name, value: metric.value });
}

export default function VisitorAnalytics({ locale }: { locale: "en" | "ar" }) {
  const initialLocale = useRef(locale);
  useEffect(
    () =>
      startAnalytics(
        initialLocale.current,
        process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT,
        process.env.NEXT_PUBLIC_BASE_PATH || ""
      ),
    []
  );
  useEffect(() => {
    setAnalyticsLocale(locale);
  }, [locale]);
  useReportWebVitals(reportMetric);
  return null;
}
