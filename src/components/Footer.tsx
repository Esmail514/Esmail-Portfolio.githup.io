import { profile, text, type Locale } from "@/lib/data";

export default function Footer({ locale }: { locale: Locale }) {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <p>© {new Date().getUTCFullYear()} {text(profile.displayName, locale)}</p>
        <nav aria-label={locale === "ar" ? "روابط التذييل" : "Footer navigation"}>
          <a href={profile.socials.GitHub} target="_blank" rel="noreferrer">GitHub ↗</a>
          <a href={profile.socials.LinkedIn} target="_blank" rel="noreferrer">LinkedIn ↗</a>
          <a href="#home">{locale === "ar" ? "العودة للأعلى" : "Back to top"} ↑</a>
        </nav>
      </div>
    </footer>
  );
}
