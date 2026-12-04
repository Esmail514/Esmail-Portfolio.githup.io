import { skillGroups, text, type Locale } from "@/lib/data";

export default function Skills({ locale }: { locale: Locale }) {
  return (
    <section id="skills" className="profile-toolkit" aria-labelledby="skills-title" tabIndex={-1}>
      <header className="section-heading">
        <h2 id="skills-title">{locale === "ar" ? "أدواتي التقنية" : "Technical toolkit"}</h2>
        <p>{locale === "ar" ? "لغات وأدوات استخدمتها في مشاريعي ورحلتي المهنية." : "Languages, tools, and systems from my projects and professional work."}</p>
      </header>
      <dl className="skill-table">
        {skillGroups.map(({ title, skills }) => (
          <div className="skill-row" key={title.en}>
            <dt>{text(title, locale)}</dt>
            <dd><ul className="tag-list">{skills.map((skill) => <li key={skill}><bdi>{skill}</bdi></li>)}</ul></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
