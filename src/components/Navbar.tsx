"use client";

import { useEffect, useRef } from "react";
import { navLinks, profile, text, type Locale } from "@/lib/data";
import { assetPath } from "@/lib/utils";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

const mainLinks = navLinks.filter(({ href }) => href !== "#home" && href !== "#contact");

export default function Navbar({
  locale,
  onSwitchLocale,
}: {
  locale: Locale;
  onSwitchLocale?: (next: Locale) => void;
}) {
  const ar = locale === "ar";
  const nextLocale: Locale = ar ? "en" : "ar";
  const menu = useRef<HTMLDetailsElement>(null);
  const toggle = useRef<HTMLElement>(null);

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
        <a href="#home" className="brand" aria-label={ar ? "esmailx — إسماعيل علي، الرئيسية" : `esmailx — ${profile.name}, home`} onClick={close}>
          <Logo />
        </a>
        <nav className="desktop-nav" aria-label={ar ? "التنقّل الرئيسي" : "Main navigation"}>
          {mainLinks.map(({ href, label }) => <a key={href} href={href}>{text(label, locale)}</a>)}
          <a className="button button-outline button-small" href="#contact">{ar ? "تواصل معي" : "Get in touch"} <span aria-hidden="true">↗</span></a>
        </nav>
        <a
          className="language-switch"
          href={assetPath(ar ? "/" : "/ar/")}
          hrefLang={nextLocale}
          lang={nextLocale}
          aria-label={ar ? "Switch to English" : "التبديل إلى العربية"}
          onClick={(event) => {
            if (!onSwitchLocale || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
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
              <a key={href} href={href} onClick={(event) => {
                if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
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
