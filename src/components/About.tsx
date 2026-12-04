import { profile, text, type Locale } from "@/lib/data";

export default function About({ locale }: { locale: Locale }) {
  return (
    <section id="about" className="profile-intro" aria-labelledby="about-title" tabIndex={-1}>
      <header className="section-heading">
        <p className="eyebrow">{locale === "ar" ? "نبذة عنّي" : "About me"}</p>
        <h2 id="about-title">{locale === "ar" ? "خبرة تجمع البيانات والبرمجيات والأجهزة." : "Connecting data, software, and devices."}</h2>
      </header>
      <div className="about-copy">
        <p>{text(profile.bio, locale)}</p>
        <p>{text(profile.longBio, locale)}</p>
      </div>
    </section>
  );
}
