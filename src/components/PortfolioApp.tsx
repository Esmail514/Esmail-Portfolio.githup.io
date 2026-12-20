"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Projects from "@/components/Projects";
import About from "@/components/About";
import Skills from "@/components/Skills";
import Experience from "@/components/Experience";
import Certificates from "@/components/Certificates";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import ScrollMotion from "@/components/ScrollMotion";
import { getCertificates } from "@/lib/certificates";
import type { Locale } from "@/lib/data";
import { assetPath } from "@/lib/utils";

const PAGE_META: Record<Locale, { title: string; description: string }> = {
  en: {
    title: "Esmail Ali | Portfolio",
    description:
      "Esmail Ali’s projects in data science, data engineering, mobile and web development, and IoT, with experience and certificates.",
  },
  ar: {
    title: "إسماعيل علي | أعمالي",
    description:
      "مشاريع إسماعيل علي في عِلم البيانات وهندسة البيانات وتطبيقات الجوال والويب وإنترنت الأشياء، وخبراته وشهاداته.",
  },
};

function syncDocumentLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  const meta = PAGE_META[locale];
  document.title = meta.title;
  const descriptionTag = document.querySelector('meta[name="description"]');
  if (descriptionTag) descriptionTag.setAttribute("content", meta.description);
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
        <Contact locale={locale} />
        <ScrollMotion />
      </main>
      <Footer locale={locale} />
    </>
  );
}
