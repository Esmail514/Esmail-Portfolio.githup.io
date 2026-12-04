import PortfolioLayout from "@/components/PortfolioLayout";
import { getMetadata, portfolioViewport } from "@/lib/metadata";

export const metadata = getMetadata("ar");
export const viewport = portfolioViewport;
export default function ArabicLayout({ children }: { children: React.ReactNode }) {
  return <PortfolioLayout locale="ar">{children}</PortfolioLayout>;
}
