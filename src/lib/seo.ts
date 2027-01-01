import { projects, type Locale, type Project } from "./data";
import { assetPath, siteUrl } from "./utils";

export const DEFAULT_SITE_URL = "https://esmailx.com";
export const SITE_LAST_MODIFIED = "2027-01-01";
export const BRAND_NAME = "esmailx";

/** Verified name variants across published certificates, profiles, and domain. */
export const ALTERNATE_NAMES = [
  "Esmail Ali Alsayaghi",
  "Esmail Ali Ahmed Alsayaghi",
  "Esmail Alsayaghi",
  "esmailx",
  "Esmail514",
  "esmail_sayaghi",
  "إسماعيل علي",
];

export function resolveSiteOrigin(): string {
  const configured = siteUrl.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.NEXT_PUBLIC_BASE_PATH) return "";
  return DEFAULT_SITE_URL;
}

export function resolveHomepageUrl(): string {
  const origin = resolveSiteOrigin();
  if (!origin) return "";
  const root = assetPath("/");
  return new URL(root, `${origin}/`).href;
}

export function resolveAbsoluteUrl(path: string): string {
  const origin = resolveSiteOrigin();
  const normalized = assetPath(path.startsWith("/") ? path : `/${path}`);
  if (!origin) return normalized;
  return new URL(normalized, `${origin}/`).href;
}

export function pagePath(locale: Locale, subpath = ""): string {
  const clean = subpath.replace(/^\/+|\/+$/g, "");
  const prefix = locale === "ar" ? "/ar" : "";
  if (!clean) return prefix ? `${prefix}/` : "/";
  return `${prefix}/${clean}/`;
}

export function projectPagePath(id: string, locale: Locale): string {
  return pagePath(locale, `projects/${id}`);
}

export const HOME_META: Record<
  Locale,
  {
    title: string;
    ogTitle: string;
    description: string;
    siteName: string;
    ogImage: string;
    ogImageAlt: string;
    keywords: string[];
  }
> = {
  en: {
    title: "Esmail Ali (Alsayaghi) | Data Scientist & Software Developer",
    ogTitle: "Esmail Ali (Alsayaghi) | Data Scientist & Software Developer",
    description:
      "Esmail Ali (Esmail Alsayaghi, esmailx) — Data Scientist at NexuMind & Software Developer in Yemen. Data engineering, Flutter apps, Next.js, IoT & 16 certificates.",
    siteName: "Esmail Ali · esmailx",
    ogImage: "/og/esmail-en.png",
    ogImageAlt: "Esmail Ali (esmailx) — Data Scientist and Software Developer portfolio card",
    keywords: [
      "Esmail Ali",
      "Esmail Alsayaghi",
      "Esmail Ali Alsayaghi",
      "Esmail Ali Ahmed Alsayaghi",
      "esmailx",
      "Esmail514",
      "Data Scientist Yemen",
      "Data Engineer Yemen",
      "Software Developer Sana'a",
      "Flutter Developer Yemen",
      "NexuMind",
      "Fastaqim",
      "fastaqim_quran",
      "EnglishApex",
      "Smart Agriculture Irrigation System",
      "Alwahbani",
      "Nu3eed",
      "Shrinkly",
      "Apache Kafka",
      "Apache Spark",
      "Apache Airflow",
      "dbt",
      "ClickHouse",
      "Next.js",
      "Laravel",
      "IoT",
    ],
  },
  ar: {
    title: "إسماعيل علي | عالِم بيانات ومطوّر برمجيات — esmailx",
    ogTitle: "إسماعيل علي | عالِم بيانات ومطوّر برمجيات",
    description:
      "إسماعيل علي (esmailx) — عالِم بيانات في NexuMind ومطوّر برمجيات في صنعاء، اليمن. مشاريع هندسة البيانات وتطبيقات Flutter مثل فاستقم ومنصات الويب و16 شهادة معتمدة.",
    siteName: "إسماعيل علي · esmailx",
    ogImage: "/og/esmail-ar.png",
    ogImageAlt: "إسماعيل علي (esmailx) — عالِم بيانات ومطوّر برمجيات",
    keywords: [
      "إسماعيل علي",
      "Esmail Ali",
      "Esmail Alsayaghi",
      "esmailx",
      "عالِم بيانات اليمن",
      "مهندس بيانات اليمن",
      "مطوّر برمجيات صنعاء",
      "مطوّر Flutter اليمن",
      "تطبيق فاستقم",
      "fastaqim_quran",
      "EnglishApex",
      "نظام الزراعة الذكي",
      "متجر الوهباني",
      "نُعيد",
      "Shrinkly",
      "هندسة البيانات",
      "عِلم البيانات",
      "إنترنت الأشياء",
      "NexuMind",
    ],
  },
};

export function getProjectSeo(project: Project, locale: Locale) {
  const ar = locale === "ar";
  const shortTitle = project.title[locale];
  const fullTitle = ar
    ? `${shortTitle} | إسماعيل علي — esmailx`
    : `${shortTitle} | Esmail Ali (esmailx)`;
  const rawDesc = `${project.description[locale]} ${ar ? "تطوير إسماعيل علي" : "Built by Esmail Ali"} (${project.tags.slice(0, 4).join(", ")}).`;
  const description = rawDesc.length > 165 ? `${rawDesc.slice(0, 162).trim()}…` : rawDesc;
  const ogImage = `/og/${project.id}.png`;
  return {
    title: fullTitle,
    ogTitle: shortTitle,
    description,
    ogImage,
    ogImageAlt: ar
      ? `بطاقة مشروع ${shortTitle} من أعمال إسماعيل علي`
      : `${shortTitle} project card by Esmail Ali`,
  };
}

export function getRelatedProjects(currentId: string): Project[] {
  const index = projects.findIndex((p) => p.id === currentId);
  if (index === -1) return projects.slice(0, 3);
  const ordered = [...projects.slice(index + 1), ...projects.slice(0, index)];
  return ordered.slice(0, 3);
}
