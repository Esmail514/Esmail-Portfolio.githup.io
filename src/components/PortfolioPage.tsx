import Hero from "@/components/Hero";
import About from "@/components/About";
import Skills from "@/components/Skills";
import Projects from "@/components/Projects";
import Certificates from "@/components/Certificates";
import Experience from "@/components/Experience";
import Contact from "@/components/Contact";
import { getCertificates } from "@/lib/certificates";
import type { Locale } from "@/lib/data";

export default function PortfolioPage({ locale }: { locale: Locale }) {
  return (
    <>
      <Hero locale={locale} />
      <Projects locale={locale} />
      <div className="profile-overview">
        <div className="shell profile-overview-inner">
          <About locale={locale} />
          <Skills locale={locale} />
        </div>
      </div>
      <Experience locale={locale} />
      <Certificates certificates={getCertificates(locale)} locale={locale} />
      <Contact locale={locale} />
    </>
  );
}
