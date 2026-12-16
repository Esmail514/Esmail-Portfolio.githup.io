"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { applyTheme, savedTheme, themeKey, type Theme } from "@/lib/theme";

function snapshot(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function subscribe(notify: () => void) {
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  function sync() { applyTheme(savedTheme() ?? (system.matches ? "dark" : "light")); }
  function syncStorage(event: StorageEvent) {
    if (event.key === themeKey || event.key === null) sync();
  }
  window.addEventListener("portfolio-theme-change", notify);
  window.addEventListener("storage", syncStorage);
  system.addEventListener("change", sync);
  applyTheme(snapshot());
  return () => {
    window.removeEventListener("portfolio-theme-change", notify);
    window.removeEventListener("storage", syncStorage);
    system.removeEventListener("change", sync);
  };
}

const serverSnapshot = () => null;

export default function ThemeToggle({ locale }: { locale: "en" | "ar" }) {
  const theme = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const [switching, setSwitching] = useState(false);
  const busy = useRef(false);
  const ar = locale === "ar";
  const action = theme === "dark" ? (ar ? "التبديل إلى المظهر الفاتح" : "Switch to light theme") : (ar ? "التبديل إلى المظهر الداكن" : "Switch to dark theme");

  async function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    if (busy.current || !theme) return;
    busy.current = true;
    setSwitching(true);
    const next = theme === "dark" ? "light" : "dark";
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = bounds.left + bounds.width / 2;
    const y = bounds.top + bounds.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const commit = () => {
      applyTheme(next);
      try { localStorage.setItem(themeKey, next); } catch { /* Theme still works without storage. */ }
    };
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        commit();
      } else if (typeof document.startViewTransition === "function") {
        document.documentElement.dataset.themeTransition = "reveal";
        const transition = document.startViewTransition(commit);
        await transition.ready;
        const animation = document.documentElement.animate({
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
        }, { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" });
        await animation.finished;
        await transition.finished;
      } else {
        commit();
        await document.body.animate([{ opacity: 0.85 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }).finished;
      }
    } catch {
      // Snapshot capture can be skipped when a tab is hidden or navigated away.
      commit();
    } finally {
      delete document.documentElement.dataset.themeTransition;
      busy.current = false;
      setSwitching(false);
    }
  }

  return (
    <button className="theme-toggle" type="button" aria-label={ar ? "الوضع الداكن" : "Dark mode"} aria-pressed={theme === "dark"} title={action} disabled={theme === null} aria-disabled={switching} aria-busy={switching} onClick={toggle}>
      <svg className="theme-icon theme-icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.5 13.1A8.5 8.5 0 0 1 10.9 3.5a8.5 8.5 0 1 0 9.6 9.6Z" /></svg>
      <svg className="theme-icon theme-icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.7" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
    </button>
  );
}
