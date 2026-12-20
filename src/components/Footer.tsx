import { profile, type Locale } from "@/lib/data";

export default function Footer({ locale }: { locale: Locale }) {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <p dir="ltr">© {new Date().getUTCFullYear()} esmailx</p>
        <nav aria-label={locale === "ar" ? "روابط التذييل" : "Footer navigation"}>
          <a href={profile.socials.GitHub} target="_blank" rel="noreferrer">GitHub ↗</a>
          <a href={profile.socials.LinkedIn} target="_blank" rel="noreferrer">LinkedIn ↗</a>
        </nav>
      </div>
    </footer>
  );
}
