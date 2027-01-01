import { experiences, text, type Locale } from "@/lib/data";
import { assetPath } from "@/lib/utils";

export default function Experience({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  return (
    <section id="experience" className="section experience-band" aria-labelledby="experience-title" tabIndex={-1}>
      <div className="shell experience-layout">
        <header className="section-heading">
          <h2 id="experience-title">{ar ? "الخبرة والتدريب" : "Experience & training"}</h2>
          <p>{ar ? "من تطوير التطبيقات إلى هندسة البيانات وعِلم البيانات." : "From application development to data engineering and data science."}</p>
        </header>
        <ol className="experience-list">
          {experiences.map((experience) => (
            <li key={experience.id} data-scroll-reveal="experience">
              <p className="eyebrow">{text(experience.period, locale)}</p>
              <h3>{text(experience.role, locale)}</h3>
              <p className="experience-company">{experience.companyUrl ? <a href={experience.companyUrl} target="_blank" rel="noreferrer"><bdi>{text(experience.company, locale)}</bdi> <span aria-hidden="true">↗</span></a> : text(experience.company, locale)}</p>
              <p>{text(experience.description, locale)}</p>
              {experience.highlights.length > 0 && (
                <ul className="experience-highlights">
                  {experience.highlights.map((item) => <li key={item.en}>{text(item, locale)}</li>)}
                </ul>
              )}
              <ul className="tag-list">{experience.tech.map((tool) => <li key={tool}><bdi>{tool}</bdi></li>)}</ul>
              {experience.certificate && <a className="text-link" href={assetPath(experience.certificate)} target="_blank" rel="noreferrer">{ar ? "عرض شهادة التدريب" : "View training certificate"} <span aria-hidden="true">↗</span></a>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
