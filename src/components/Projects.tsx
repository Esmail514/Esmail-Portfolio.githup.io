import Image from "next/image";
import ProjectPreview from "@/components/ProjectPreview";
import { projects, profile, text, type Locale } from "@/lib/data";
import { assetPath } from "@/lib/utils";

export default function Projects({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  return (
    <section id="projects" className="section projects-section shell" aria-labelledby="projects-title" tabIndex={-1}>
      <header className="section-heading section-heading-split">
        <div>
          <h2 id="projects-title">{ar ? "مشاريع صنعتها" : "Selected work"}</h2>
          <p>{ar ? "تطبيقات منشورة، وأدوات مفتوحة المصدر، وأنظمة تربط البيانات بالأجهزة." : "Published apps, open-source tools, and systems connecting data with devices."}</p>
        </div>
        <a className="text-link" href={profile.socials.GitHub} target="_blank" rel="noreferrer">{ar ? "المزيد على GitHub" : "More on GitHub"} <span aria-hidden="true">↗</span></a>
      </header>
      <div className="project-grid">
        {projects.map((project, index) => (
          <article key={project.id} data-scroll-reveal="project" data-scroll-step={index % 2} className={index < 2 ? "project-card project-card-feature" : "project-card"}>
            <div className={`project-media project-media-${project.id}`}>
              <Image
                src={assetPath(project.image)}
                alt={`${ar ? "معاينة" : "Preview of"} ${text(project.title, locale)}`}
                fill
                sizes="(min-width: 76rem) 564px, (min-width: 42rem) 50vw, 100vw"
              />
            </div>
            <div className="project-info">
              <div className="project-meta"><span>{text(project.category, locale)}</span><span>{project.year}</span></div>
              <h3><bdi>{text(project.title, locale)}</bdi></h3>
              <p>{text(project.description, locale)}</p>
              <ul className="tag-list">{project.tags.map((tag) => <li key={tag}><bdi>{tag}</bdi></li>)}</ul>
              <div className="project-actions">
                <ProjectPreview title={text(project.title, locale)} id={project.id} locale={locale}>
                  <div className="dialog-image">
                    <Image src={assetPath(project.image)} alt={`${ar ? "لقطة من" : "Screenshot of"} ${text(project.title, locale)}`} fill sizes="(max-width: 672px) 90vw, 610px" />
                  </div>
                  <p>{text(project.longDescription, locale)}</p>
                  <h3>{ar ? "أبرز ملامح المشروع" : "Project highlights"}</h3>
                  <ul className="preview-features">{project.features.map((feature) => <li key={feature.en}>{text(feature, locale)}</li>)}</ul>
                  <div className="project-actions">
                    {project.links.map((link, i) => <a key={link.url} className={`button ${i === 0 ? "button-primary" : "button-outline"}`} href={link.url} target="_blank" rel="noreferrer"><bdi>{text(link.label, locale)}</bdi> <span aria-hidden="true">↗</span></a>)}
                  </div>
                </ProjectPreview>
                {project.links.map((link) => <a key={link.url} className="text-link" href={link.url} target="_blank" rel="noreferrer" aria-label={`${text(link.label, locale)}: ${text(project.title, locale)}`}><bdi>{text(link.label, locale)}</bdi> <span aria-hidden="true">↗</span></a>)}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
