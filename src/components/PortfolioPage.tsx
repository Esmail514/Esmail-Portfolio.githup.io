import PortfolioApp from "@/components/PortfolioApp";
import type { Locale } from "@/lib/data";

export default function PortfolioPage({ locale }: { locale: Locale }) {
  return <PortfolioApp initialLocale={locale} />;
}
