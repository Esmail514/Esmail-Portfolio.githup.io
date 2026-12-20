import { localized as l, type Localized, type Locale, text } from "./data";

type Certificate = {
  id: string; title: Localized; issuer: Localized; category: "data" | "software" | "community" | "language";
  date: string; description: Localized; skills: string[]; file: string; preview: string;
  credentialUrl?: string; additionalFile?: string;
};

const ibm = (id: string, en: string, ar: string, date: string, code: string, skills: string[]): Certificate => ({
  id, title: l(en, ar), issuer: l("IBM / Coursera", "IBM / Coursera"), category: "data", date,
  description: l("Completed the IBM course offered through Coursera.", "إتمام دورة IBM المقدّمة عبر منصة Coursera."), skills,
  file: `/certificates/${id}.pdf`, preview: `/certificates/${id}.webp`, credentialUrl: `https://coursera.org/verify/${code}`,
});

export const certificates: Certificate[] = [
  ibm("etl-airflow-kafka", "ETL and Data Pipelines with Shell, Airflow and Kafka", "مسارات ETL ومعالجة البيانات باستخدام Shell وAirflow وKafka", "2026-11-23", "5QNVJT2SKHOA", ["ETL", "Airflow", "Kafka", "Shell"]),
  ibm("database-administration", "Relational Database Administration (DBA)", "إدارة قواعد البيانات العلائقية", "2026-11-14", "4S8P57A31RHM", ["Database Administration", "SQL"]),
  ibm("linux-shell", "Hands-on Introduction to Linux Commands and Shell Scripting", "مقدمة عملية في أوامر Linux وبرمجة Shell", "2026-10-12", "MZ97Z5SP0OTX", ["Linux", "Shell scripting"]),
  ibm("sql-data-science", "Databases and SQL for Data Science with Python", "قواعد البيانات وSQL لعِلم البيانات باستخدام Python", "2026-10-05", "5XD8WCGAOEUG", ["SQL", "Python", "Databases"]),
  ibm("relational-databases", "Introduction to Relational Databases (RDBMS)", "مقدمة في قواعد البيانات العلائقية", "2026-09-22", "X3XDLD55ARGI", ["RDBMS", "Data modeling"]),
  ibm("intro-data-engineering", "Introduction to Data Engineering", "مقدمة في هندسة البيانات", "2026-09-21", "KPUHJOJQ77S7", ["Data Engineering", "Data pipelines"]),
  ibm("python-data-science", "Python for Data Science, AI & Development", "Python لعِلم البيانات والذكاء الاصطناعي والتطوير", "2026-09-21", "91KJUQW1MK7A", ["Python", "Data Science", "AI"]),
  ibm("python-data-project", "Python Project for Data Engineering", "مشروع Python لهندسة البيانات", "2026-09-21", "ZIYC7QPI651H", ["Python", "Data Engineering"]),
  {
    id: "gci-data-science", title: l("GCI World · Data science", "GCI World · عِلم البيانات"), issuer: l("The University of Tokyo · Matsuo-Iwasawa Lab", "جامعة طوكيو · مختبر Matsuo-Iwasawa"), category: "data", date: "2026-08-31",
    description: l("Completed GCI World April 2026 in data science theory and implementation, including the final assessment.", "إتمام برنامج GCI World لدورة أبريل 2026 في نظريات عِلم البيانات وتطبيقاتها، واجتياز التقييم النهائي."), skills: ["Data Science", "Theory & implementation"], file: "/certificates/gci-data-science.pdf", preview: "/certificates/gci-data-science.webp",
  },
  {
    id: "rts-training", title: l("Practical software development training", "التدريب العملي في تطوير البرمجيات"), issuer: l("RTS", "RTS · ثورة الحلول التقنية"), category: "software", date: "2025-11-25",
    description: l("40 hours of training from 18 October to 25 November 2025 in Clean Architecture, SOLID, OOP, UML, .NET Core, Git, and Agile.", "تدريب لمدة 40 ساعة من 18 أكتوبر إلى 25 نوفمبر 2025 في البنية النظيفة وSOLID وOOP وUML و.NET Core وGit وAgile."), skills: [".NET Core", "Clean Architecture", "SOLID", "Git"], file: "/certificates/rts-training.webp", preview: "/certificates/rts-training-thumb.webp",
  },
  {
    id: "liu-workshop-2024", title: l("IT workshop · Workshop leader", "قيادة ورشة عمل في تقنية المعلومات"), issuer: l("Lebanese International University · IT Club", "الجامعة اللبنانية الدولية · نادي تقنية المعلومات"), category: "community", date: "2024-05-05",
    description: l("Led a 10-hour workshop for 125 participants from 28 April to 5 May 2024, covering Windows installation, software, and troubleshooting.", "قيادة ورشة لمدة 10 ساعات لـ125 مشاركًا من 28 أبريل إلى 5 مايو 2024، شملت تثبيت Windows والبرامج ومعالجة مشكلات الحاسوب."), skills: ["Workshop leadership", "IT support"], file: "/certificates/liu-workshop-2024.webp", preview: "/certificates/liu-workshop-2024-thumb.webp",
  },
  {
    id: "liu-it-support", title: l("IT support · Academic year 2023–2024", "الدعم التقني · العام الجامعي 2023–2024"), issuer: l("Lebanese International University · IT Club", "الجامعة اللبنانية الدولية · نادي تقنية المعلومات"), category: "community", date: "2024",
    description: l("Supported students with operating system and software installation and technical troubleshooting. Includes two certificate copies for the same academic year.", "مساعدة الطلاب في تثبيت أنظمة التشغيل والبرامج وحل المشكلات التقنية. تتوفر نسختان من الشهادة للعام الجامعي نفسه."), skills: ["IT support", "Troubleshooting"], file: "/certificates/liu-it-support.webp", preview: "/certificates/liu-it-support-thumb.webp", additionalFile: "/certificates/liu-it-support-variant.webp",
  },
  {
    id: "liu-programming-tutor", title: l("Intro to Programming · Tutoring program", "المشاركة في برنامج دعم مقرر مقدمة البرمجة"), issuer: l("Lebanese International University · Student Center", "الجامعة اللبنانية الدولية · مركز الطلاب"), category: "community", date: "2023",
    description: l("Certificate of excellence for participation in the Intro to Programming tutoring program, Fall Semester 2023.", "شهادة تميّز للمشاركة في برنامج دعم الطلاب لمقرر مقدمة البرمجة خلال فصل خريف 2023."), skills: ["Programming", "Peer tutoring"], file: "/certificates/liu-programming-tutor.webp", preview: "/certificates/liu-programming-tutor-thumb.webp",
  },
  {
    id: "liu-it-workshop", title: l("IT workshop · Participation", "المشاركة في ورشة تقنية المعلومات"), issuer: l("Lebanese International University · IT Club", "الجامعة اللبنانية الدولية · نادي تقنية المعلومات"), category: "software", date: "2023-09-20",
    description: l("Participated in the 16–20 September 2023 workshop on Windows installation, software, and general computer troubleshooting.", "المشاركة في ورشة 16–20 سبتمبر 2023 حول تثبيت Windows والبرامج ومعالجة مشكلات الحاسوب."), skills: ["Windows", "Troubleshooting"], file: "/certificates/liu-it-workshop.webp", preview: "/certificates/liu-it-workshop-thumb.webp",
  },
  {
    id: "liu-workshop-2023", title: l("IT workshop · Workshop leader (2023)", "قيادة ورشة تقنية المعلومات (2023)"), issuer: l("Lebanese International University · IT Club", "الجامعة اللبنانية الدولية · نادي تقنية المعلومات"), category: "community", date: "2023-05-03",
    description: l("Led a 10-hour workshop for 35 participants from 29 April to 3 May 2023 on operating systems, software, and troubleshooting.", "قيادة ورشة لمدة 10 ساعات لـ35 مشاركًا من 29 أبريل إلى 3 مايو 2023 حول أنظمة التشغيل والبرامج وحل المشكلات التقنية."), skills: ["Workshop leadership", "IT support"], file: "/certificates/liu-workshop-2023.webp", preview: "/certificates/liu-workshop-2023-thumb.webp",
  },
  {
    id: "yali-english", title: l("YALI · High Diploma in English Language", "YALI · الدبلوم العالي في اللغة الإنجليزية"), issuer: l("Yemen-America Language Institute", "معهد يالي للغة الإنجليزية"), category: "language", date: "2023-02-01",
    description: l("Completed the YALI English language program and its twenty-one-level curriculum.", "إتمام برنامج اللغة الإنجليزية في معهد يالي بمناهجه المكوّنة من 21 مستوى."), skills: ["English", "Communication"], file: "/certificates/yali-english.webp", preview: "/certificates/yali-english-thumb.webp",
  },
];

export function getCertificates(locale: Locale) {
  return certificates.map((certificate) => ({ ...certificate, title: text(certificate.title, locale), issuer: text(certificate.issuer, locale), description: text(certificate.description, locale), date: certificate.date.length === 4 ? certificate.date : new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${certificate.date}T12:00:00Z`)) }));
}
export type CertificateView = ReturnType<typeof getCertificates>[number];
