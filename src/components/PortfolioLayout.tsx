import "@/app/fonts.css";
import "@/app/globals.css";
import type { Locale } from "@/lib/data";
import { themeInitScript } from "@/lib/theme";

export default function PortfolioLayout({ children, locale }: Readonly<{ children: React.ReactNode; locale: Locale }>) {
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} suppressHydrationWarning>
      <body>
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {children}
      </body>
    </html>
  );
}
