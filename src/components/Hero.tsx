import ProtectedPortrait from "@/components/ProtectedPortrait";
import { profile, text, type Locale } from "@/lib/data";

export default function Hero({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  return (
    <section id="home" className="hero shell" aria-labelledby="hero-title" tabIndex={-1}>
      <div className="hero-intro">
        <p className="eyebrow hero-role">{text(profile.role, locale)}</p>
        <h1 id="hero-title">{text(profile.displayName, locale)}<span aria-hidden="true">.</span></h1>
        <p className="hero-lead">{ar ? "أحوّل البيانات والأفكار إلى تطبيقات تعمل." : "I turn data and ideas into working applications."}</p>
        <p className="hero-description">{ar ? "من تحليل البيانات وبناء مسارات معالجتها، إلى تطبيقات الجوال والويب وأنظمة إنترنت الأشياء." : "From data science and streaming pipelines to mobile apps, web platforms, and connected devices."}</p>
        <div className="hero-actions flex flex-wrap items-center gap-3">
          <a className="button button-primary" href="#projects">{ar ? "تصفّح مشاريعي" : "Explore my work"} <span aria-hidden="true">↘</span></a>
          <a className="button button-outline" href={profile.socials.GitHub} target="_blank" rel="noreferrer">
            GitHub <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
      <figure className="portrait">
        <div className="portrait-stage">
          <ProtectedPortrait
            src={profile.avatar}
            alt={ar ? "إسماعيل علي في يوم التخرّج" : "Esmail Ali on graduation day"}
          />
        </div>
      </figure>
    </section>
  );
}
