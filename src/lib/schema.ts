import { certificates } from "./certificates";
import { experiences, profile, projects, skillGroups, text, type Locale, type Project } from "./data";
import {
  ALTERNATE_NAMES,
  BRAND_NAME,
  faqItems,
  HOME_META,
  pagePath,
  projectPagePath,
  resolveAbsoluteUrl,
  resolveHomepageUrl,
  SITE_LAST_MODIFIED,
} from "./seo";

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function projectSchemaType(project: Project): string {
  switch (project.id) {
    case "fastaqim":
    case "media-composer":
      return "MobileApplication";
    case "fastaqim-quran-package":
      return "SoftwareSourceCode";
    case "englishapex":
    case "alwahbani":
      return "WebApplication";
    default:
      return "SoftwareApplication";
  }
}

function projectApplicationCategory(project: Project): string {
  switch (project.id) {
    case "fastaqim":
      return "LifestyleApplication";
    case "media-composer":
      return "MultimediaApplication";
    case "englishapex":
      return "EducationalApplication";
    case "alwahbani":
      return "ShoppingApplication";
    case "smart-agriculture":
    case "nu3eed":
      return "BusinessApplication";
    default:
      return "DeveloperApplication";
  }
}

function buildPersonNode(homepage: string, locale: Locale) {
  const ar = locale === "ar";
  const allSkills = Array.from(
    new Set(skillGroups.flatMap((group) => group.skills)),
  );
  const sameAs = [
    profile.socials.GitHub,
    profile.socials.LinkedIn,
    profile.socials.Facebook,
    profile.socials.Instagram,
  ];
  const currentJob = experiences[0];

  return {
    "@type": "Person",
    "@id": `${homepage}#person`,
    name: text(profile.displayName, locale),
    alternateName: ALTERNATE_NAMES,
    givenName: ar ? "إسماعيل" : "Esmail",
    familyName: ar ? "علي" : "Alsayaghi",
    description: `${text(profile.bio, locale)} ${text(profile.longBio, locale)}`,
    url: homepage,
    mainEntityOfPage: { "@id": `${homepage}#webpage` },
    image: {
      "@type": "ImageObject",
      url: resolveAbsoluteUrl(profile.avatar),
      width: 660,
      height: 1173,
      caption: ar ? "إسماعيل علي" : "Esmail Ali (Esmail Alsayaghi)",
    },
    email: `mailto:${profile.email}`,
    telephone: profile.phone,
    jobTitle: text(profile.role, locale),
    address: {
      "@type": "PostalAddress",
      addressLocality: ar ? "صنعاء" : "Sana'a",
      addressCountry: "YE",
    },
    worksFor: {
      "@type": "Organization",
      name: text(currentJob.company, locale),
      url: currentJob.companyUrl,
      description: ar
        ? "شركة سعودية متخصصة في حلول الذكاء الاصطناعي."
        : "Saudi company specializing in artificial intelligence solutions.",
    },
    hasOccupation: [
      { "@type": "Occupation", name: ar ? "عالِم بيانات" : "Data Scientist" },
      { "@type": "Occupation", name: ar ? "مهندس بيانات" : "Data Engineer" },
      { "@type": "Occupation", name: ar ? "مطوّر برمجيات" : "Software Developer" },
    ],
    knowsLanguage: [
      { "@type": "Language", name: "English", alternateName: "en" },
      { "@type": "Language", name: "Arabic", alternateName: "ar" },
    ],
    knowsAbout: allSkills,
    sameAs,
    hasCredential: certificates.map((cert) => ({
      "@type": "EducationalOccupationalCredential",
      name: text(cert.title, locale),
      description: text(cert.description, locale),
      credentialCategory: cert.category === "language" ? "Diploma" : "Certificate",
      dateCreated: cert.date,
      recognizedBy: {
        "@type": "Organization",
        name: text(cert.issuer, locale),
      },
      url: cert.credentialUrl || resolveAbsoluteUrl(cert.file),
      about: cert.skills,
    })),
  };
}

function buildProjectNode(project: Project, locale: Locale, homepage: string) {
  const type = projectSchemaType(project);
  const url = resolveAbsoluteUrl(projectPagePath(project.id, locale));
  const externalUrls = project.links.map((link) => link.url);
  const imageUrl = resolveAbsoluteUrl(`/og/${project.id}.png`);
  const base: Record<string, unknown> = {
    "@type": type,
    "@id": `${url}#project`,
    name: text(project.title, locale),
    headline: text(project.title, locale),
    description: text(project.longDescription, locale),
    abstract: text(project.description, locale),
    url,
    image: imageUrl,
    dateCreated: String(project.year),
    inLanguage: project.id === "englishapex" ? ["en", "ar"] : locale,
    keywords: project.tags.join(", "),
    author: { "@id": `${homepage}#person` },
    creator: { "@id": `${homepage}#person` },
  };

  if (type === "SoftwareSourceCode") {
    base.codeRepository = externalUrls.find((u) => u.includes("github.com"));
    base.programmingLanguage = "Dart";
    base.runtimePlatform = "Flutter";
    if (externalUrls.length) base.sameAs = externalUrls;
  } else {
    base.applicationCategory = projectApplicationCategory(project);
    base.featureList = project.features.map((f) => text(f, locale));
    if (type === "MobileApplication") {
      base.operatingSystem = project.id === "fastaqim" ? "Android, iOS" : "Android";
      if (externalUrls.length) {
        base.installUrl = externalUrls[0];
        base.sameAs = externalUrls;
      }
    } else if (type === "WebApplication") {
      base.operatingSystem = "Web";
      if (externalUrls.length) {
        base.sameAs = externalUrls;
      }
    } else {
      base.operatingSystem = "Cross-platform";
      if (externalUrls.length) base.sameAs = externalUrls;
    }
  }

  return base;
}

export function buildHomeJsonLd(locale: Locale) {
  const ar = locale === "ar";
  const homepage = resolveHomepageUrl() || "https://esmailx.com/";
  const canonicalUrl = resolveAbsoluteUrl(pagePath(locale));
  const meta = HOME_META[locale];

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${homepage}#website`,
        url: homepage,
        name: meta.siteName,
        alternateName: [BRAND_NAME, "Esmail Ali", "إسماعيل علي"],
        description: meta.description,
        inLanguage: ["en", "ar"],
        publisher: { "@id": `${homepage}#person` },
        author: { "@id": `${homepage}#person` },
      },
      {
        "@type": "ProfilePage",
        "@id": `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: meta.title,
        description: meta.description,
        inLanguage: locale,
        dateCreated: "2025-01-01",
        dateModified: SITE_LAST_MODIFIED,
        isPartOf: { "@id": `${homepage}#website` },
        about: { "@id": `${homepage}#person` },
        mainEntity: { "@id": `${homepage}#person` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: resolveAbsoluteUrl(meta.ogImage),
          width: 1200,
          height: 630,
          caption: meta.ogImageAlt,
        },
        breadcrumb: { "@id": `${canonicalUrl}#breadcrumb` },
        hasPart: [
          { "@id": `${canonicalUrl}#projects` },
          { "@id": `${canonicalUrl}#faq` },
        ],
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: ar ? "الرئيسية" : "Home",
            item: canonicalUrl,
          },
        ],
      },
      buildPersonNode(homepage, locale),
      {
        "@type": "ItemList",
        "@id": `${canonicalUrl}#projects`,
        name: ar ? "مشاريع إسماعيل علي" : "Projects by Esmail Ali",
        numberOfItems: projects.length,
        itemListElement: projects.map((project, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: buildProjectNode(project, locale, homepage),
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${canonicalUrl}#faq`,
        mainEntity: faqItems.map((item) => ({
          "@type": "Question",
          name: text(item.question, locale),
          acceptedAnswer: {
            "@type": "Answer",
            text: text(item.answer, locale),
          },
        })),
      },
    ],
  };
}

export function buildProjectJsonLd(project: Project, locale: Locale) {
  const ar = locale === "ar";
  const homepage = resolveHomepageUrl() || "https://esmailx.com/";
  const homeLocaleUrl = resolveAbsoluteUrl(pagePath(locale));
  const canonicalUrl = resolveAbsoluteUrl(projectPagePath(project.id, locale));
  const meta = HOME_META[locale];

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${homepage}#website`,
        url: homepage,
        name: meta.siteName,
        alternateName: BRAND_NAME,
        inLanguage: ["en", "ar"],
        publisher: { "@id": `${homepage}#person` },
      },
      {
        "@type": "WebPage",
        "@id": `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: `${text(project.title, locale)} | ${ar ? "إسماعيل علي" : "Esmail Ali"}`,
        description: text(project.description, locale),
        inLanguage: locale,
        dateCreated: String(project.year),
        dateModified: SITE_LAST_MODIFIED,
        isPartOf: { "@id": `${homepage}#website` },
        mainEntity: { "@id": `${canonicalUrl}#project` },
        author: { "@id": `${homepage}#person` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: resolveAbsoluteUrl(`/og/${project.id}.png`),
          width: 1200,
          height: 630,
        },
        breadcrumb: { "@id": `${canonicalUrl}#breadcrumb` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: ar ? "الرئيسية" : "Home",
            item: homeLocaleUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: ar ? "المشاريع" : "Projects",
            item: `${homeLocaleUrl}#projects`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: text(project.title, locale),
            item: canonicalUrl,
          },
        ],
      },
      {
        "@type": "Person",
        "@id": `${homepage}#person`,
        name: text(profile.displayName, locale),
        alternateName: ALTERNATE_NAMES,
        url: homepage,
        jobTitle: text(profile.role, locale),
        sameAs: [
          profile.socials.GitHub,
          profile.socials.LinkedIn,
          profile.socials.Facebook,
          profile.socials.Instagram,
        ],
      },
      buildProjectNode(project, locale, homepage),
    ],
  };
}
