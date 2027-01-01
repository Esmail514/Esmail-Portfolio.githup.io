import Image from "next/image";
import Link from "next/link";
import Footer from "@/components/Footer";
import JsonLd from "@/components/JsonLd";
import Navbar from "@/components/Navbar";
import VisitorAnalytics from "@/components/VisitorAnalytics";
import { profile, text, type Locale, type Project } from "@/lib/data";
import { buildProjectJsonLd } from "@/lib/schema";
import { getRelatedProjects, pagePath, projectPagePath } from "@/lib/seo";
import { assetPath } from "@/lib/utils";

export default function ProjectDetailPage({
  project,
  locale,
}: {
  project: Project;
  locale: Locale;
}) {
  const ar = locale === "ar";
  const otherLocale: Locale = ar ? "en" : "ar";
  const homeHref = pagePath(locale);
  const related = getRelatedProjects(project.id);

  return (
    <>
      <JsonLd data={buildProjectJsonLd(project, locale)} />
      <a className="skip-link" href="#main-content">
        {ar ? "تخطَّ إلى المحتوى" : "Skip to content"}
      </a>
      <Navbar
        locale={locale}
        homePrefix={homeHref}
        languageHref={assetPath(projectPagePath(project.id, otherLocale))}
      />
      <main id="main-content" className="project-detail-main" tabIndex={-1}>
        <article className="shell project-detail">
          <nav className="breadcrumbs" aria-label={ar ? "مسار التنقّل" : "Breadcrumb"}>
            <ol>
              <li>
                <Link href={homeHref}>{ar ? "الرئيسية" : "Home"}</Link>
              </li>
              <li>
                <Link href={`${homeHref}#projects`}>{ar ? "المشاريع" : "Projects"}</Link>
              </li>
              <li aria-current="page">
                <bdi>{text(project.title, locale)}</bdi>
              </li>
            </ol>
          </nav>

          <header className="project-detail-header">
            <p className="eyebrow">
              <span>{text(project.category, locale)}</span>
              <span aria-hidden="true"> · </span>
              <span>{project.year}</span>
            </p>
            <h1><bdi>{text(project.title, locale)}</bdi></h1>
            <p className="project-detail-lead">{text(project.description, locale)}</p>
            <ul className="tag-list">
              {project.tags.map((tag) => (
                <li key={tag}><bdi>{tag}</bdi></li>
              ))}
            </ul>
            <div className="project-actions">
              {project.links.map((link, i) => (
                <a
                  key={link.url}
                  className={`button ${i === 0 ? "button-primary" : "button-outline"}`}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <bdi>{text(link.label, locale)}</bdi> <span aria-hidden="true">↗</span>
                </a>
              ))}
              <Link className="button button-outline" href={`${homeHref}#contact`}>
                {ar ? "تواصل حول المشروع" : "Ask about this project"}
              </Link>
            </div>
          </header>

          <div className={`project-detail-media project-media-${project.id}`}>
            <Image
              src={assetPath(project.image)}
              alt={`${ar ? "معاينة مشروع" : "Preview of"} ${text(project.title, locale)}`}
              fill
              sizes="(min-width: 76rem) 1080px, 92vw"
              loading="eager"
              fetchPriority="high"
            />
          </div>

          <div className="project-detail-body">
            <section aria-labelledby="project-overview-title">
              <h2 id="project-overview-title">{ar ? "نظرة عامة" : "Overview"}</h2>
              <p>{text(project.longDescription, locale)}</p>
              <p className="project-detail-author">
                {ar ? "تم تطوير هذا المشروع بواسطة " : "Built by "}
                <Link href={homeHref}>
                  {text(profile.displayName, locale)}
                  {ar ? "" : " (Esmail Alsayaghi)"}
                </Link>
                {ar ? "، " : " — "}
                {text(profile.role, locale)}
                {ar ? " في صنعاء، اليمن." : " based in Sana’a, Yemen."}
              </p>
            </section>

            <section aria-labelledby="project-features-title">
              <h2 id="project-features-title">{ar ? "أبرز ملامح المشروع" : "Key features"}</h2>
              <ul className="preview-features">
                {project.features.map((feature) => (
                  <li key={feature.en}>{text(feature, locale)}</li>
                ))}
              </ul>
            </section>
          </div>
        </article>

        <section className="section related-projects shell" aria-labelledby="related-projects-title">
          <header className="section-heading section-heading-split">
            <div>
              <h2 id="related-projects-title">{ar ? "مشاريع أخرى" : "More projects"}</h2>
              <p>{ar ? "تصفّح أعمالًا أخرى في عِلم البيانات والبرمجيات وإنترنت الأشياء." : "Explore more work across data engineering, software, and IoT."}</p>
            </div>
            <Link className="text-link" href={`${homeHref}#projects`}>
              {ar ? "عرض جميع المشاريع" : "All projects"} <span aria-hidden="true">→</span>
            </Link>
          </header>
          <div className="related-grid">
            {related.map((item) => (
              <article key={item.id} className="related-card">
                <p className="eyebrow">{text(item.category, locale)} · {item.year}</p>
                <h3>
                  <Link href={projectPagePath(item.id, locale)}>
                    <bdi>{text(item.title, locale)}</bdi>
                  </Link>
                </h3>
                <p>{text(item.description, locale)}</p>
                <Link className="text-link" href={projectPagePath(item.id, locale)}>
                  {ar ? "تفاصيل المشروع" : "Read case study"} <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        </section>
      </main>
      <Footer locale={locale} />
      <VisitorAnalytics locale={locale} />
    </>
  );
}
