import ContactForm from "@/components/ContactForm";
import { profile, type Locale } from "@/lib/data";

export default function Contact({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  return (
    <section id="contact" className="section contact-band" aria-labelledby="contact-title" tabIndex={-1}>
      <div className="shell contact-layout">
        <div>
          <p className="eyebrow">{ar ? "التواصل" : "Contact"}</p>
          <h2 id="contact-title">{ar ? "لنصنع شيئًا مفيدًا معًا." : "Let’s work together."}</h2>
          <p className="contact-lead">{ar ? "حدّثني عن فكرتك أو مشروعك، أو اترك لي رسالة لنتعارف." : "Tell me what you’re building or what you’d like to discuss."}</p>
          <address className="contact-address">
            <a className="contact-email" href={`mailto:${profile.email}`}><bdi>{profile.email}</bdi></a>
            <a href={`tel:${profile.phone}`}><bdi>{profile.phone}</bdi></a>
          </address>
          <ul className="contact-links">
            {Object.entries(profile.socials).map(([label, url]) => (
              <li key={label}><a href={url} target="_blank" rel="noreferrer">{label} <span aria-hidden="true">↗</span></a></li>
            ))}
          </ul>
        </div>
        <ContactForm email={profile.email} locale={locale} />
      </div>
    </section>
  );
}
