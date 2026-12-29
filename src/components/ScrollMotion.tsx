"use client";

import { useEffect } from "react";

const SCROLL_FADE_SELECTOR = [
  ".projects-section .section-heading",
  ".project-card",
  ".profile-intro .section-heading",
  ".about-copy > p",
  ".profile-toolkit .section-heading",
  ".skill-row",
  ".experience-layout .section-heading",
  ".experience-list > li",
  "#certificates .section-heading",
  ".certificate-count",
  ".certificate",
  ".certificates-toggle",
  ".contact-band .contact-layout > *",
].join(", ");

const MIN_OPACITY = 0.22;
const MAX_SHIFT_PX = 14;

/**
 * Interactive scroll-linked reveal: content near the bottom edge of the viewport
 * fades softly and smoothly sharpens to full clarity as the user scrolls it upward.
 * Uses IntersectionObserver to update only elements near the viewport (60fps on mobile).
 * The footer lives outside <main> and is always kept completely crisp.
 */
export default function ScrollMotion() {
  useEffect(() => {
    const main = document.getElementById("main-content");
    if (!main) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let targets: HTMLElement[] = [];
    const active = new Set<HTMLElement>();
    let rafId = 0;

    function resetElement(element: HTMLElement) {
      if (element.dataset.scrollFade === "on") {
        element.style.removeProperty("opacity");
        element.style.removeProperty("transform");
        delete element.dataset.scrollFade;
      }
    }

    const io =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                const el = entry.target as HTMLElement;
                if (entry.isIntersecting) {
                  active.add(el);
                } else {
                  active.delete(el);
                  resetElement(el);
                }
              }
              schedule();
            },
            { rootMargin: "120px 0px 80px 0px", threshold: 0 }
          )
        : null;

    function collectTargets() {
      const next = Array.from(main!.querySelectorAll<HTMLElement>(SCROLL_FADE_SELECTOR)).filter(
        (el) => !el.closest("footer, dialog, #home")
      );
      const nextSet = new Set(next);
      for (const old of targets) {
        if (!nextSet.has(old)) {
          io?.unobserve(old);
          active.delete(old);
          resetElement(old);
        }
      }
      if (io) {
        for (const el of next) io.observe(el);
      } else {
        for (const el of next) active.add(el);
      }
      targets = next;
    }

    function apply() {
      rafId = 0;
      if (preference.matches) {
        for (const el of targets) resetElement(el);
        return;
      }

      const vh = window.innerHeight || 1;
      const scrollHeight = document.documentElement.scrollHeight;
      const atBottom = window.scrollY + vh >= scrollHeight - 28;
      // Fade band covers the bottom ~30% of the viewport; above 68% everything is 100% crisp.
      const fadeStart = vh * 0.99;
      const fadeEnd = vh * 0.68;
      const span = Math.max(1, fadeStart - fadeEnd);

      const pool = io ? active : targets;
      for (const el of pool) {
        if (atBottom || el.contains(document.activeElement)) {
          resetElement(el);
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.top <= fadeEnd || rect.bottom <= 0) {
          resetElement(el);
          continue;
        }

        const linear = Math.min(1, Math.max(0, (fadeStart - rect.top) / span));
        const eased = 1 - Math.pow(1 - linear, 2);
        const opacity = Math.round((MIN_OPACITY + eased * (1 - MIN_OPACITY)) * 1000) / 1000;
        const shift = Math.round((1 - eased) * MAX_SHIFT_PX * 10) / 10;

        el.dataset.scrollFade = "on";
        el.style.opacity = String(opacity);
        el.style.transform = shift > 0.2 ? `translate3d(0, ${shift}px, 0)` : "";
      }
    }

    function schedule() {
      if (!rafId) rafId = window.requestAnimationFrame(apply);
    }

    function onFocusIn(event: FocusEvent) {
      if (!(event.target instanceof Element)) return;
      const focused = event.target.closest<HTMLElement>("[data-scroll-fade]");
      if (focused) resetElement(focused);
    }

    function onPreferenceChange() {
      if (preference.matches) {
        for (const el of targets) resetElement(el);
      } else {
        schedule();
      }
    }

    const certList = document.getElementById("certificate-list");
    const mutationObserver =
      certList && typeof MutationObserver === "function"
        ? new MutationObserver(() => {
            collectTargets();
            schedule();
          })
        : null;
    mutationObserver?.observe(certList!, { childList: true });

    collectTargets();
    schedule();

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("hashchange", schedule);
    main.addEventListener("focusin", onFocusIn);
    preference.addEventListener("change", onPreferenceChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      io?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      main.removeEventListener("focusin", onFocusIn);
      preference.removeEventListener("change", onPreferenceChange);
      for (const el of targets) resetElement(el);
    };
  }, []);

  return null;
}
