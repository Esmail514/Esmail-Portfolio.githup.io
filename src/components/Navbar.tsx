"use client";

import { useEffect, useRef } from "react";
import { navLinks, profile, text, type Locale } from "@/lib/data";
import { trackEvent } from "@/lib/analytics";
import { assetPath } from "@/lib/utils";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

const mainLinks = navLinks.filter(({ href }) => href !== "#home" && href !== "#contact");

export default function Navbar({
  locale,
  onSwitchLocale,
  homePrefix = "",
  languageHref,
}: {
  locale: Locale;
  onSwitchLocale?: (next: Locale) => void;
  homePrefix?: string;
  languageHref?: string;
}) {
  const ar = locale === "ar";
  const nextLocale: Locale = ar ? "en" : "ar";
  const menu = useRef<HTMLDetailsElement>(null);
  const toggle = useRef<HTMLElement>(null);
  const resolveHref = (hash: string) => (homePrefix ? `${homePrefix}${hash}` : hash);
  const switchHref = languageHref ?? assetPath(ar ? "/" : "/ar/");

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 62rem)");
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }
    function closeOnDesktop() {
      if (desktop.matches && menu.current) menu.current.open = false;
    }
    window.addEventListener("pointerdown", closeOutside);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      window.removeEventListener("pointerdown", closeOutside);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, []);

  function close() {
    if (menu.current) menu.current.open = false;
  }

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <a href={homePrefix || "#home"} className="brand" aria-label={ar ? "esmailx — إسماعيل علي، الرئيسية" : `esmailx — ${profile.name}, home`} onClick={close}>
          <Logo />
        </a>
        <nav className="desktop-nav" aria-label={ar ? "التنقّل الرئيسي" : "Main navigation"}>
          {mainLinks.map(({ href, label }) => <a key={href} href={resolveHref(href)}>{text(label, locale)}</a>)}
          <a className="button button-outline button-small" href={resolveHref("#contact")}>{ar ? "تواصل معي" : "Get in touch"} <span aria-hidden="true">↗</span></a>
        </nav>
        <a
          className="language-switch"
          href={switchHref}
          hrefLang={nextLocale}
          lang={nextLocale}
          aria-label={ar ? "Switch to English" : "التبديل إلى العربية"}
          onClick={(event) => {
            if (!onSwitchLocale || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            trackEvent("language_switch", { target: nextLocale });
            close();
            onSwitchLocale(nextLocale);
          }}
        >
          {ar ? "EN" : "العربية"}
        </a>
        <ThemeToggle locale={locale} />
        <details className="mobile-menu" ref={menu} onKeyDown={(event) => {
          if (event.key === "Escape" && menu.current?.open) {
            event.preventDefault();
            close();
            toggle.current?.focus();
          }
        }}>
          <summary ref={toggle}>{ar ? "القائمة" : "Menu"} <span aria-hidden="true">+</span></summary>
          <nav aria-label={ar ? "التنقّل على الجوال" : "Mobile navigation"}>
            {navLinks.map(({ href, label }) => (
              <a key={href} href={resolveHref(href)} onClick={(event) => {
                if (homePrefix || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                document.getElementById(href.slice(1))?.focus({ preventScroll: true });
                close();
              }}>{text(label, locale)}</a>
            ))}
          </nav>
        </details>
      </div>
    </header>
  );
}
