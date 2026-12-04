import PortfolioLayout from "@/components/PortfolioLayout";
import { getMetadata, portfolioViewport } from "@/lib/metadata";

export const metadata = getMetadata("en");
export const viewport = portfolioViewport;
export default function EnglishLayout({ children }: { children: React.ReactNode }) {
  return <PortfolioLayout locale="en">{children}</PortfolioLayout>;
}
