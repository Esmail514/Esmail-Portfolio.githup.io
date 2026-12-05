"use client";

import { useEffect } from "react";

/** Enhance off-screen content only; the server-rendered page stays readable. */
export default function ScrollMotion() {
  useEffect(() => {
    const main = document.getElementById("main-content");
    if (!main || !("IntersectionObserver" in window)) return;

    const targets = Array.from(main.querySelectorAll<HTMLElement>("[data-scroll-reveal]"));
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        element.dataset.revealState = "visible";
        observer.unobserve(element);
      }
    }, { rootMargin: "0px 0px -24px 0px", threshold: 0 });

    function settle(element: HTMLElement) {
      element.dataset.revealState = "settled";
      observer.unobserve(element);
    }

    function revealAnchor() {
      let anchor: HTMLElement | null = null;
      try { anchor = document.getElementById(decodeURIComponent(window.location.hash.slice(1))); }
      catch { return; }
      if (!anchor) return;
      for (const element of targets) {
        if (anchor.contains(element) || element.contains(anchor)) settle(element);
      }
    }

    function prepare() {
      observer.disconnect();
      for (const element of targets) {
        // Never hide content already seen, focused, or restored in the viewport.
        if (preference.matches || element.dataset.revealState === "settled" || element.dataset.revealState === "visible" || element.getBoundingClientRect().top < window.innerHeight) {
          settle(element);
        } else {
          element.dataset.revealState = "pending";
          observer.observe(element);
        }
      }
      revealAnchor();
    }

    function revealFocus(event: FocusEvent) {
      if (!(event.target instanceof Element)) return;
      const element = event.target.closest<HTMLElement>("[data-scroll-reveal]");
      if (element) settle(element);
    }

    prepare();
    preference.addEventListener("change", prepare);
    window.addEventListener("hashchange", revealAnchor);
    main.addEventListener("focusin", revealFocus);
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", prepare);
      window.removeEventListener("hashchange", revealAnchor);
      main.removeEventListener("focusin", revealFocus);
      for (const element of targets) delete element.dataset.revealState;
    };
  }, []);

  return null;
}
