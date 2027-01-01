import { certificates } from "./certificates";
import { experiences, profile, projects, skillGroups } from "./data";
import {
  ALTERNATE_NAMES,
  faqItems,
  pagePath,
  projectPagePath,
  resolveAbsoluteUrl,
  resolveHomepageUrl,
  SITE_LAST_MODIFIED,
} from "./seo";

export function buildLlmsTxt(): string {
  const homeEn = resolveHomepageUrl() || "https://esmailx.com/";
  const homeAr = resolveAbsoluteUrl(pagePath("ar"));
  const fullUrl = resolveAbsoluteUrl("/llms-full.txt");

  const projectLines = projects.map((project) => {
    const enUrl = resolveAbsoluteUrl(projectPagePath(project.id, "en"));
    return `- [${project.title.en}](${enUrl}): ${project.description.en} (${project.category.en}, ${project.year})`;
  });

  const externalLines = [
    `- [GitHub (@Esmail514)](${profile.socials.GitHub}): Source code and open-source repositories.`,
    `- [LinkedIn (Esmail Alsayaghi)](${profile.socials.LinkedIn}): Professional experience and background.`,
    `- [fastaqim_quran on pub.dev](https://pub.dev/packages/fastaqim_quran): Published open-source Flutter Quran package.`,
    `- [Fastaqim on Google Play](https://play.google.com/store/apps/details?id=com.fastaqim.app): Android release of Fastaqim.`,
    `- [Fastaqim on App Store](https://apps.apple.com/us/app/%D9%81%D8%A7%D8%B3%D8%AA%D9%82%D9%85/id6834951078): iOS release of Fastaqim.`,
    `- [Shrinkly on Google Play](https://play.google.com/store/apps/details?id=com.somah.shrinkly.shrinkly): Android release of Shrinkly media composer.`,
  ];

  return [
    "# Esmail Ali (Esmail Ali Ahmed Alsayaghi · esmailx)",
    "",
    `> Bilingual (English & Arabic) portfolio of Esmail Ali — Data Scientist at NexuMind and Software Developer based in Sana'a, Yemen. Covers data engineering pipelines, machine learning, Flutter mobile applications, Next.js and Laravel web platforms, IoT telemetry systems, and 16 verified certificates.`,
    "",
    `Last updated: ${SITE_LAST_MODIFIED}`,
    `Also known as: ${ALTERNATE_NAMES.join(", ")}`,
    `Contact: ${profile.email} | ${profile.phone}`,
    "",
    "## Primary Pages",
    "",
    `- [English Portfolio](${homeEn}): Full profile, selected projects, skills, experience, 16 certificates, FAQ, and contact.`,
    `- [Arabic Portfolio (النسخة العربية)](${homeAr}): Complete Arabic version of the portfolio.`,
    `- [Full AI Dossier (llms-full.txt)](${fullUrl}): Complete structured Markdown reference with all projects, experience, skills, certificates, verification links, and FAQ answers in English and Arabic.`,
    "",
    "## Projects",
    "",
    ...projectLines,
    "",
    "## Verified Profiles & Published Software",
    "",
    ...externalLines,
    "",
  ].join("\n");
}

export function buildLlmsFullTxt(): string {
  const homeEn = resolveHomepageUrl() || "https://esmailx.com/";
  const homeAr = resolveAbsoluteUrl(pagePath("ar"));

  const skillLines = skillGroups.map(
    (group) => `- **${group.title.en} (${group.title.ar})**: ${group.skills.join(", ")}`,
  );

  const experienceLines = experiences.flatMap((exp) => [
    `### ${exp.role.en} — ${exp.company.en}`,
    `- Period: ${exp.period.en}`,
    ...(exp.companyUrl ? [`- Organization URL: ${exp.companyUrl}`] : []),
    `- Summary: ${exp.description.en}`,
    `- العربية: ${exp.description.ar}`,
    ...exp.highlights.map((h) => `- Highlight: ${h.en}`),
    `- Technologies: ${exp.tech.join(", ")}`,
    ...(exp.certificate ? [`- Certificate: ${resolveAbsoluteUrl(exp.certificate)}`] : []),
    "",
  ]);

  const projectSections = projects.flatMap((project) => [
    `### ${project.title.en}`,
    `- Arabic Title: ${project.title.ar}`,
    `- Category: ${project.category.en} (${project.category.ar})`,
    `- Year: ${project.year}`,
    `- English Page: ${resolveAbsoluteUrl(projectPagePath(project.id, "en"))}`,
    `- Arabic Page: ${resolveAbsoluteUrl(projectPagePath(project.id, "ar"))}`,
    `- Technologies: ${project.tags.join(", ")}`,
    `- Overview (EN): ${project.longDescription.en}`,
    `- Overview (AR): ${project.longDescription.ar}`,
    "- Key Features:",
    ...project.features.map((f) => `  - ${f.en}`),
    ...(project.links.length
      ? ["- Links:", ...project.links.map((link) => `  - [${link.label.en}](${link.url})`)]
      : []),
    "",
  ]);

  const certLines = certificates.map((cert) => {
    const verify = cert.credentialUrl ? ` | Verify: ${cert.credentialUrl}` : "";
    const fileUrl = resolveAbsoluteUrl(cert.file);
    return `- **${cert.title.en}** — ${cert.issuer.en} (${cert.date}). ${cert.description.en} Skills: ${cert.skills.join(", ")}. File: ${fileUrl}${verify}`;
  });

  const faqLines = faqItems.flatMap((item) => [
    `### ${item.question.en}`,
    item.answer.en,
    "",
    `**${item.question.ar}**`,
    item.answer.ar,
    "",
  ]);

  return [
    "# Esmail Ali — Complete Portfolio Dossier (esmailx.com)",
    "",
    `> Verified reference profile for search and generative answer engines. Last updated: ${SITE_LAST_MODIFIED}.`,
    "",
    "## Identity & Contact",
    "",
    `- Display Name (EN): ${profile.displayName.en}`,
    `- Display Name (AR): ${profile.displayName.ar}`,
    `- Full Certified Name: Esmail Ali Ahmed Alsayaghi (also appears as Esmail Ali Alsayaghi, Esmail Alsayaghi)`,
    `- Brand / Domain: esmailx (${homeEn})`,
    `- Arabic Homepage: ${homeAr}`,
    `- Role (EN): ${profile.role.en}`,
    `- Role (AR): ${profile.role.ar}`,
    `- Location: ${profile.location.en} (${profile.location.ar})`,
    `- Languages: English, Arabic`,
    `- Email: ${profile.email}`,
    `- Phone / WhatsApp: ${profile.phone}`,
    `- GitHub: ${profile.socials.GitHub}`,
    `- LinkedIn: ${profile.socials.LinkedIn}`,
    `- Facebook: ${profile.socials.Facebook}`,
    `- Instagram: ${profile.socials.Instagram}`,
    "",
    "## Biography",
    "",
    `${profile.bio.en} ${profile.longBio.en}`,
    "",
    `${profile.bio.ar} ${profile.longBio.ar}`,
    "",
    "## Technical Skills",
    "",
    ...skillLines,
    "",
    "## Experience & Training",
    "",
    ...experienceLines,
    "## Projects",
    "",
    ...projectSections,
    `## Certificates & Credentials (${certificates.length})`,
    "",
    ...certLines,
    "",
    "## Frequently Asked Questions",
    "",
    ...faqLines,
  ].join("\n");
}
