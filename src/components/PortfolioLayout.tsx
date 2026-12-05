import "@fontsource-variable/nunito/wght.css";
import "@fontsource/tajawal/arabic-400.css";
import "@fontsource/tajawal/arabic-500.css";
import "@fontsource/tajawal/arabic-700.css";
import "@/app/globals.css";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import ScrollMotion from "@/components/ScrollMotion";
import type { Locale } from "@/lib/data";

export default function PortfolioLayout({ children, locale }: Readonly<{ children: React.ReactNode; locale: Locale }>) {
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body>
        <a className="skip-link" href="#main-content">{locale === "ar" ? "تخطَّ إلى المحتوى" : "Skip to content"}</a>
        <Navbar locale={locale} />
        <main id="main-content" tabIndex={-1}>{children}<ScrollMotion /></main>
        <Footer locale={locale} />
      </body>
    </html>
  );
}
