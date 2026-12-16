"use client";

import { useSyncExternalStore } from "react";
import { analyticsDisabled, privacySignal, setAnalyticsDisabled, subscribeAnalyticsPreference } from "@/lib/analytics";
const serverSnapshot = () => null;

export default function AnalyticsPreference({ locale }: { locale: "en" | "ar" }) {
  const disabled = useSyncExternalStore(subscribeAnalyticsPreference, analyticsDisabled, serverSnapshot);
  const ar = locale === "ar";
  return <button className="analytics-preference" type="button" disabled={disabled === null || (disabled && privacySignal())} onClick={() => setAnalyticsDisabled(!disabled)}>
    {disabled ? (ar ? "إحصاءات الزيارة متوقفة" : "Visitor analytics paused") : (ar ? "إيقاف إحصاءات الزيارة" : "Pause visitor analytics")}
  </button>;
}
