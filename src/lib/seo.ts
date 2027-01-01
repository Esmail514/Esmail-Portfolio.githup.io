import { localized as l, projects, type Locale, type Localized, type Project } from "./data";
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

export type FaqItem = {
  id: string;
  question: Localized;
  answer: Localized;
};

export const faqItems: FaqItem[] = [
  {
    id: "who-is-esmail",
    question: l(
      "Who is Esmail Ali (Esmail Alsayaghi / esmailx)?",
      "من هو إسماعيل علي (Esmail Alsayaghi / esmailx)؟",
    ),
    answer: l(
      "Esmail Ali — certified under his full name Esmail Ali Ahmed Alsayaghi and online as esmailx (Esmail514) — is a Data Scientist and Software Developer based in Sana’a, Yemen. He builds data pipelines, machine learning workflows, Flutter mobile apps, Next.js and Laravel web platforms, and connected IoT systems.",
      "إسماعيل علي — المعروف على الإنترنت باسم esmailx (Esmail514) وباسمه الكامل في الشهادات الدولية Esmail Ali Ahmed Alsayaghi — هو عالِم بيانات ومطوّر برمجيات مقيم في صنعاء، اليمن. يطوّر مسارات معالجة البيانات وحلول تعلّم الآلة وتطبيقات Flutter ومنصات Next.js وLaravel وأنظمة إنترنت الأشياء.",
    ),
  },
  {
    id: "current-work",
    question: l(
      "Where does Esmail Ali work and what does he focus on?",
      "أين يعمل إسماعيل علي حاليًا وما مجالات تركيزه؟",
    ),
    answer: l(
      "Since August 2026, Esmail Ali has worked as a Data Scientist at NexuMind, a Saudi company specializing in artificial intelligence solutions, and also uses dbt in another data project. Previously, he completed hands-on data engineering training at A1 (Feb–Jul 2026) and software architecture training at RTS (Oct–Nov 2025).",
      "يعمل إسماعيل علي منذ أغسطس 2026 عالِم بيانات في شركة NexuMind السعودية المتخصصة في حلول الذكاء الاصطناعي، ويستخدم أيضًا أداة dbt في مشروع بيانات آخر. وقبل ذلك أكمل تدريبًا عمليًا في هندسة البيانات لدى A1 (فبراير–يوليو 2026) وتدريبًا في تطوير البرمجيات لدى RTS (أكتوبر–نوفمبر 2025).",
    ),
  },
  {
    id: "services-stack",
    question: l(
      "What technologies and services does Esmail Ali work with?",
      "ما التقنيات والخدمات التي يقدّمها إسماعيل علي؟",
    ),
    answer: l(
      "His stack spans data engineering (SQL, dbt, Apache Kafka, PySpark, Airflow, ClickHouse, MinIO, Medallion architecture), data science (Python, pandas, NumPy, scikit-learn, XGBoost, LightGBM, CatBoost, SHAP), web and APIs (FastAPI, Next.js, React, TypeScript, Laravel, PHP, .NET Core), mobile apps (Flutter, Dart, Riverpod, FFmpeg), IoT (Arduino, C++), and DevOps (Docker, Linux, Prometheus, Grafana).",
      "تشمل خبرته هندسة البيانات (SQL وdbt وApache Kafka وPySpark وAirflow وClickHouse وMinIO وبنية Medallion)، وعِلم البيانات (Python وpandas وNumPy وscikit-learn وXGBoost وLightGBM وCatBoost وSHAP)، والويب وواجهات البرمجة (FastAPI وNext.js وReact وTypeScript وLaravel وPHP و.NET Core)، وتطبيقات الجوال (Flutter وDart وRiverpod وFFmpeg)، وإنترنت الأشياء (Arduino وC++)، والتشغيل والمراقبة (Docker وLinux وPrometheus وGrafana).",
    ),
  },
  {
    id: "notable-projects",
    question: l(
      "What are Esmail Ali’s notable published projects?",
      "ما أبرز المشاريع والتطبيقات المنشورة لإسماعيل علي؟",
    ),
    answer: l(
      "His portfolio features 7 projects: Fastaqim (Quran & worship app on Google Play and App Store), fastaqim_quran (open-source Flutter package on pub.dev), Smart Agriculture Irrigation System (Kafka, Spark, Airflow, MinIO, ClickHouse lakehouse), EnglishApex International (bilingual EN/AR learning platform), Alwahbani electronics store (Laravel), Nu3eed smart recycling IoT system, and Shrinkly media composer on Google Play.",
      "يضم معرض أعماله 7 مشاريع: تطبيق فاستقم للقرآن والعبادات (متاح على Google Play وApp Store)، وحزمة fastaqim_quran مفتوحة المصدر على pub.dev، ونظام الزراعة والريّ الذكي (Kafka وSpark وAirflow وMinIO وClickHouse)، ومنصة EnglishApex الدولية لتعليم الإنجليزية، ومتجر الوهباني للإلكترونيات (Laravel)، ونظام نُعيد لإعادة التدوير الذكية (IoT)، وتطبيق Shrinkly لتحرير الوسائط على Google Play.",
    ),
  },
  {
    id: "certificates",
    question: l(
      "What verified certifications does Esmail Ali hold?",
      "ما الشهادات المعتمدة التي حصل عليها إسماعيل علي؟",
    ),
    answer: l(
      "He holds 16 certificates, including 8 IBM / Coursera data engineering and SQL certificates (with direct Coursera verification links), GCI World in Data Science from The University of Tokyo (Matsuo-Iwasawa Lab), practical software development training from RTS, leadership and tutoring certificates from the Lebanese International University IT Club & Student Center, and the YALI High Diploma in English.",
      "يحمل إسماعيل 16 شهادة، منها 8 شهادات من IBM عبر Coursera في هندسة البيانات وقواعد البيانات وSQL وPython وLinux (مع روابط تحقق مباشرة)، وشهادة برنامج GCI World في عِلم البيانات من جامعة طوكيو (مختبر Matsuo-Iwasawa)، وتدريب تطوير البرمجيات من RTS، وشهادات قيادة الورش ودعم الطلاب في الجامعة اللبنانية الدولية، والدبلوم العالي في الإنجليزية من معهد يالي (YALI).",
    ),
  },
  {
    id: "contact-hire",
    question: l(
      "How can I contact or collaborate with Esmail Ali?",
      "كيف يمكن التواصل مع إسماعيل علي أو التعاون معه؟",
    ),
    answer: l(
      "You can reach Esmail Ali directly via email at asasesmail514@gmail.com, by phone or WhatsApp at +967771209666, via LinkedIn and GitHub (@Esmail514), or through the contact form on esmailx.com. He speaks both Arabic and English.",
      "يمكن التواصل مع إسماعيل علي مباشرة عبر البريد الإلكتروني asasesmail514@gmail.com أو الهاتف وWhatsApp على الرقم ‎+967771209666، أو عبر LinkedIn وGitHub ‏(@Esmail514)، أو من خلال نموذج التواصل في esmailx.com. يتقن اللغتين العربية والإنجليزية.",
    ),
  },
];

export function getRelatedProjects(currentId: string): Project[] {
  const index = projects.findIndex((p) => p.id === currentId);
  if (index === -1) return projects.slice(0, 3);
  const ordered = [...projects.slice(index + 1), ...projects.slice(0, index)];
  return ordered.slice(0, 3);
}
