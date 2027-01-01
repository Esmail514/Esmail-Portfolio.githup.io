import type { Metadata, Viewport } from "next";
import { profile, type Locale, type Project } from "./data";
import {
  BRAND_NAME,
  getProjectSeo,
  HOME_META,
  pagePath,
  projectPagePath,
  resolveAbsoluteUrl,
  resolveSiteOrigin,
} from "./seo";
import { assetPath } from "./utils";

export const portfolioViewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f9f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1217" },
  ],
  colorScheme: "light dark",
};

const sharedRobots: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    "max-video-preview": -1,
    "max-image-preview": "large",
    "max-snippet": -1,
  },
};

const sharedIcons: Metadata["icons"] = {
  icon: [
    { url: assetPath("/favicon.ico"), sizes: "any" },
    { url: assetPath("/icon.svg"), type: "image/svg+xml" },
    { url: assetPath("/icon-192.png"), sizes: "192x192", type: "image/png" },
    { url: assetPath("/icon-512.png"), sizes: "512x512", type: "image/png" },
  ],
  apple: [{ url: assetPath("/apple-touch-icon.png"), sizes: "180x180", type: "image/png" }],
};

export function getMetadata(locale: Locale): Metadata {
  const ar = locale === "ar";
  const meta = HOME_META[locale];
  const origin = resolveSiteOrigin();
  const enUrl = resolveAbsoluteUrl(pagePath("en"));
  const arUrl = resolveAbsoluteUrl(pagePath("ar"));
  const canonicalUrl = ar ? arUrl : enUrl;
  const socialImage = resolveAbsoluteUrl(meta.ogImage);

  return {
    ...(origin && { metadataBase: new URL(`${origin}/`) }),
    applicationName: BRAND_NAME,
    title: meta.title,
    description: meta.description,
    keywords: meta.keywords,
    authors: [{ name: "Esmail Ali Alsayaghi", ...(origin && { url: enUrl }) }],
    creator: "Esmail Ali Alsayaghi",
    publisher: BRAND_NAME,
    category: "technology",
    referrer: "strict-origin-when-cross-origin",
    formatDetection: { email: false, address: false, telephone: false },
    robots: sharedRobots,
    icons: sharedIcons,
    manifest: assetPath("/manifest.webmanifest"),
    ...(origin && {
      alternates: {
        canonical: canonicalUrl,
        languages: {
          en: enUrl,
          ar: arUrl,
          "x-default": enUrl,
        },
        types: {
          "text/plain": assetPath("/llms.txt"),
        },
      },
    }),
    openGraph: {
      title: meta.ogTitle,
      description: meta.description,
      type: "profile",
      firstName: "Esmail",
      lastName: "Alsayaghi",
      username: BRAND_NAME,
      siteName: meta.siteName,
      locale: ar ? "ar_YE" : "en_US",
      alternateLocale: ar ? "en_US" : "ar_YE",
      ...(origin && { url: canonicalUrl }),
      images: [
        {
          url: socialImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: meta.ogImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: meta.ogTitle,
      description: meta.description,
      images: [{ url: socialImage, alt: meta.ogImageAlt }],
    },
  };
}

export function getProjectMetadata(project: Project, locale: Locale): Metadata {
  const ar = locale === "ar";
  const seo = getProjectSeo(project, locale);
  const homeMeta = HOME_META[locale];
  const origin = resolveSiteOrigin();
  const enUrl = resolveAbsoluteUrl(projectPagePath(project.id, "en"));
  const arUrl = resolveAbsoluteUrl(projectPagePath(project.id, "ar"));
  const canonicalUrl = ar ? arUrl : enUrl;
  const socialImage = resolveAbsoluteUrl(seo.ogImage);

  return {
    ...(origin && { metadataBase: new URL(`${origin}/`) }),
    applicationName: BRAND_NAME,
    title: seo.title,
    description: seo.description,
    keywords: [...project.tags, project.title[locale], profile.name, "Esmail Alsayaghi", BRAND_NAME],
    authors: [{ name: "Esmail Ali Alsayaghi", ...(origin && { url: resolveAbsoluteUrl("/") }) }],
    creator: "Esmail Ali Alsayaghi",
    publisher: BRAND_NAME,
    category: "technology",
    robots: sharedRobots,
    icons: sharedIcons,
    manifest: assetPath("/manifest.webmanifest"),
    ...(origin && {
      alternates: {
        canonical: canonicalUrl,
        languages: {
          en: enUrl,
          ar: arUrl,
          "x-default": enUrl,
        },
      },
    }),
    openGraph: {
      title: seo.ogTitle,
      description: seo.description,
      type: "article",
      siteName: homeMeta.siteName,
      locale: ar ? "ar_YE" : "en_US",
      alternateLocale: ar ? "en_US" : "ar_YE",
      publishedTime: `${project.year}-01-01T00:00:00.000Z`,
      authors: ["Esmail Ali Alsayaghi"],
      tags: project.tags,
      ...(origin && { url: canonicalUrl }),
      images: [
        {
          url: socialImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: seo.ogImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.ogTitle,
      description: seo.description,
      images: [{ url: socialImage, alt: seo.ogImageAlt }],
    },
  };
}
