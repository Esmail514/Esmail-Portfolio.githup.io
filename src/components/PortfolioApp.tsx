"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Projects from "@/components/Projects";
import About from "@/components/About";
import Skills from "@/components/Skills";
import Experience from "@/components/Experience";
import Certificates from "@/components/Certificates";
import Faq from "@/components/Faq";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import ScrollMotion from "@/components/ScrollMotion";
import VisitorAnalytics from "@/components/VisitorAnalytics";
import { getCertificates } from "@/lib/certificates";
import type { Locale } from "@/lib/data";
import { HOME_META, pagePath, resolveAbsoluteUrl } from "@/lib/seo";
import { assetPath } from "@/lib/utils";

function setMetaContent(selector: string, content: string) {
  const tag = document.querySelector(selector);
  if (tag) tag.setAttribute("content", content);
}

function syncDocumentLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  const meta = HOME_META[locale];
  document.title = meta.title;
  setMetaContent('meta[name="description"]', meta.description);
  setMetaContent('meta[property="og:title"]', meta.ogTitle);
  setMetaContent('meta[property="og:description"]', meta.description);
  setMetaContent('meta[property="og:site_name"]', meta.siteName);
  setMetaContent('meta[property="og:locale"]', locale === "ar" ? "ar_YE" : "en_US");
  setMetaContent('meta[property="og:locale:alternate"]', locale === "ar" ? "en_US" : "ar_YE");
  setMetaContent('meta[name="twitter:title"]', meta.ogTitle);
  setMetaContent('meta[name="twitter:description"]', meta.description);
  const canonicalUrl = resolveAbsoluteUrl(pagePath(locale));
  if (canonicalUrl) {
    const canonicalLink = document.querySelector('link[rel="canonical"]');
    if (canonicalLink) canonicalLink.setAttribute("href", canonicalUrl);
    setMetaContent('meta[property="og:url"]', canonicalUrl);
  }
}

function localeFromPath(pathname: string): Locale {
  const arPrefix = assetPath("/ar");
  return pathname === arPrefix || pathname.startsWith(`${arPrefix}/`) ? "ar" : "en";
}

export default function PortfolioApp({ initialLocale }: { initialLocale: Locale }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const certificates = useMemo(() => getCertificates(locale), [locale]);

  const switchLocale = useCallback((next: Locale) => {
    syncDocumentLocale(next);
    setLocale(next);
    const targetPath = assetPath(next === "ar" ? "/ar/" : "/");
    const nextUrl = `${targetPath}${window.location.search}${window.location.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.pushState({ locale: next }, "", nextUrl);
    }
  }, []);

  useEffect(() => {
    function onPopState() {
      const next = localeFromPath(window.location.pathname);
      syncDocumentLocale(next);
      setLocale(next);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main-content">
        {locale === "ar" ? "تخطَّ إلى المحتوى" : "Skip to content"}
      </a>
      <Navbar locale={locale} onSwitchLocale={switchLocale} />
      <main id="main-content" tabIndex={-1}>
        <Hero locale={locale} />
        <Projects locale={locale} />
        <div className="profile-overview">
          <div className="shell profile-overview-inner">
            <About locale={locale} />
            <Skills locale={locale} />
          </div>
        </div>
        <Experience locale={locale} />
        <Certificates certificates={certificates} locale={locale} />
        <Faq locale={locale} />
        <Contact locale={locale} />
        <ScrollMotion />
      </main>
      <Footer locale={locale} />
      <VisitorAnalytics locale={locale} />
    </>
  );
}
