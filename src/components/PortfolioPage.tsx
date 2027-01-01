import JsonLd from "@/components/JsonLd";
import PortfolioApp from "@/components/PortfolioApp";
import type { Locale } from "@/lib/data";
import { buildHomeJsonLd } from "@/lib/schema";

export default function PortfolioPage({ locale }: { locale: Locale }) {
  return (
    <>
      <JsonLd data={buildHomeJsonLd(locale)} />
      <PortfolioApp initialLocale={locale} />
    </>
  );
}
