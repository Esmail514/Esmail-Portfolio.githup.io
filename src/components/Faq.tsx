import { text, type Locale } from "@/lib/data";
import { faqItems } from "@/lib/seo";

export default function Faq({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  return (
    <section id="faq" className="section faq-section shell" aria-labelledby="faq-title" tabIndex={-1}>
      <header className="section-heading">
        <p className="eyebrow">{ar ? "أسئلة شائعة" : "Frequently asked questions"}</p>
        <h2 id="faq-title">{ar ? "إجابات سريعة عن إسماعيل علي." : "Quick answers about Esmail Ali."}</h2>
        <p>
          {ar
            ? "ملخص مباشر حول الخبرة، والمشاريع المنشورة، والشهادات، وطرق التواصل."
            : "Concise facts on background, published projects, verified certificates, and how to collaborate."}
        </p>
      </header>
      <div className="faq-list">
        {faqItems.map((item, index) => (
          <details key={item.id} className="faq-item" open={index === 0}>
            <summary>{text(item.question, locale)}</summary>
            <div className="faq-answer">
              <p>{text(item.answer, locale)}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
