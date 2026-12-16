import type { Metadata, Viewport } from "next";
import { profile, type Locale } from "./data";
import { assetPath, siteUrl } from "./utils";

export const portfolioViewport: Viewport = { themeColor: "#fefffa", colorScheme: "light dark" };

export function getMetadata(locale: Locale): Metadata {
  const ar = locale === "ar";
  const title = ar ? "إسماعيل علي | عالِم بيانات ومطوّر برمجيات" : "Esmail Ali | Data Scientist & Software Developer";
  const description = ar ? "مشاريع إسماعيل علي في عِلم البيانات وهندسة البيانات وتطبيقات الجوال والويب وإنترنت الأشياء، وخبراته وشهاداته." : "Esmail Ali’s projects in data science, data engineering, mobile and web development, and IoT, with experience and certificates.";
  const homepage = siteUrl ? `${siteUrl.replace(/\/$/, "")}/` : "";
  const url = homepage ? `${homepage}${ar ? "ar/" : ""}` : "";
  const socialImage = siteUrl ? new URL(assetPath(profile.avatar), siteUrl).href : undefined;
  return {
    title: ar ? "إسماعيل علي | أعمالي" : "Esmail Ali | Portfolio",
    description, authors: [{ name: profile.name }],
    ...(url && { alternates: { canonical: url, languages: { en: homepage, ar: `${homepage}ar/`, "x-default": homepage } } }),
    openGraph: { title, description, type: "website", siteName: "Esmail Ali", locale: ar ? "ar_YE" : "en_US", alternateLocale: ar ? "en_US" : "ar_YE", ...(url && { url }), ...(socialImage && { images: [{ url: socialImage, alt: profile.name }] }) },
    twitter: { card: "summary", title, description, ...(socialImage && { images: [socialImage] }) },
  };
}
