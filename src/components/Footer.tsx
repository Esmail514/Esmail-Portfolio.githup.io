import { profile, type Locale } from "@/lib/data";
import { pagePath } from "@/lib/seo";
import { assetPath } from "@/lib/utils";
import AnalyticsPreference from "./AnalyticsPreference";

const BUILD_YEAR = process.env.NEXT_PUBLIC_BUILD_YEAR || "2027";

export default function Footer({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <p dir="ltr" suppressHydrationWarning>© {BUILD_YEAR} esmailx</p>
        <div className="footer-controls">
          <AnalyticsPreference locale={locale} />
          <nav aria-label={ar ? "روابط التذييل" : "Footer navigation"}>
            <a href={`${pagePath(locale)}#faq`}>{ar ? "الأسئلة الشائعة" : "FAQ"}</a>
            <a href={assetPath("/llms.txt")} type="text/plain">llms.txt</a>
            <a href={profile.socials.GitHub} target="_blank" rel="noreferrer">GitHub ↗</a>
            <a href={profile.socials.LinkedIn} target="_blank" rel="noreferrer">LinkedIn ↗</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
