"use client";

import { useState } from "react";
import Image from "next/image";
import type { CertificateView } from "@/lib/certificates";
import { assetPath } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";

const filters = [
  ["all", "All", "الكل"],
  ["data", "Data", "البيانات"],
  ["software", "Software & IT", "البرمجيات والتقنية"],
  ["community", "Teaching & community", "التعليم والمشاركة"],
  ["language", "Languages", "اللغات"],
] as const;
type Filter = (typeof filters)[number][0];

export default function Certificates({ certificates, locale }: { certificates: CertificateView[]; locale: "en" | "ar" }) {
  const ar = locale === "ar";
  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState(false);
  const filteredIds = new Set(
    certificates
      .filter((certificate) => filter === "all" || filter === certificate.category)
      .map((certificate) => certificate.id),
  );
  const visibleIds = new Set(
    certificates
      .filter((certificate) => filteredIds.has(certificate.id))
      .slice(0, filter === "all" && !expanded ? 6 : certificates.length)
      .map((certificate) => certificate.id),
  );

  return (
    <section id="certificates" className="section shell" aria-labelledby="certificates-title" tabIndex={-1}>
      <header className="section-heading section-heading-split">
        <div>
          <h2 id="certificates-title">{ar ? "الشهادات والتعلّم" : "Certificates & learning"}</h2>
          <p>{ar ? "محطات من التعلّم والتدريب والمشاركة، مع نسخ الشهادات وروابط التحقق المتاحة." : "Courses, training, and community contributions, with certificate copies and available verification links."}</p>
        </div>
        <div className="filter-list" role="group" aria-label={ar ? "تصفية الشهادات" : "Filter certificates"}>
          {filters.map(([value, en, arabic]) => (
            <button type="button" key={value} data-analytics-event="certificate_filter" data-analytics-target={value} aria-pressed={filter === value} aria-controls="certificate-list" onClick={() => setFilter(value)}>{ar ? arabic : en}</button>
          ))}
        </div>
      </header>
      <p className="certificate-count" role="status">{ar ? `عرض ${visibleIds.size} من ${filteredIds.size} شهادة` : `Showing ${visibleIds.size} of ${filteredIds.size} certificates`}</p>
      <div className="certificate-grid" id="certificate-list">
        {certificates.map((certificate) => {
          const isHidden = !visibleIds.has(certificate.id);
          return (
            <article className="certificate" key={certificate.id} hidden={isHidden}>
              <a className="certificate-preview" data-analytics-event="certificate_open" data-analytics-target={certificate.id} href={assetPath(certificate.file)} target="_blank" rel="noreferrer" aria-label={`${ar ? "عرض الشهادة" : "View certificate"}: ${certificate.title}`}>
                <Image src={assetPath(certificate.preview)} alt="" width={600} height={425} loading="lazy" sizes="(min-width: 62rem) 350px, (min-width: 42rem) 45vw, 90vw" />
              </a>
              <div className="certificate-meta"><span>{certificate.issuer}</span><span>{certificate.date}</span></div>
              <h3>{certificate.title}</h3>
              <p>{certificate.description}</p>
              <ul className="tag-list">{certificate.skills.map((skill) => <li key={skill}><bdi>{skill}</bdi></li>)}</ul>
              <div className="certificate-actions">
                <a className="text-link" data-analytics-event="certificate_open" data-analytics-target={certificate.id} href={assetPath(certificate.file)} target="_blank" rel="noreferrer">{ar ? "عرض الشهادة" : "View certificate"} <span aria-hidden="true">↗</span></a>
                {certificate.credentialUrl && <a className="text-link" data-analytics-event="certificate_verify" data-analytics-target={certificate.id} href={certificate.credentialUrl} target="_blank" rel="noreferrer">{ar ? "التحقق" : "Verify"} <span aria-hidden="true">↗</span></a>}
                {certificate.additionalFile && <a className="text-link" data-analytics-event="certificate_open" data-analytics-target={certificate.id} href={assetPath(certificate.additionalFile)} target="_blank" rel="noreferrer">{ar ? "النسخة الأخرى" : "Other copy"} <span aria-hidden="true">↗</span></a>}
              </div>
            </article>
          );
        })}
      </div>
      {filter === "all" && <button className="button button-outline certificates-toggle" type="button" aria-expanded={expanded} aria-controls="certificate-list" onClick={() => { trackEvent("certificates_expand", { target: expanded ? "collapse" : "expand" }); setExpanded(!expanded); }}>{expanded ? (ar ? "عرض أقل" : "Show fewer") : (ar ? `عرض جميع الشهادات (${certificates.length})` : `View all certificates (${certificates.length})`)}</button>}
    </section>
  );
}
