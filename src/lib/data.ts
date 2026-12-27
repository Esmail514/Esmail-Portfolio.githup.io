export type Locale = "en" | "ar";
export type Localized = { en: string; ar: string };
export const text = (value: Localized, locale: Locale) => value[locale];
export const localized = (en: string, ar: string): Localized => ({ en, ar });
const l = localized;

export const profile = {
  name: "Esmail Ali", displayName: l("Esmail Ali", "إسماعيل علي"),
  role: l("Data Scientist & Software Developer", "عالِم بيانات ومطوّر برمجيات"),
  location: l("Sana’a, Yemen", "صنعاء، اليمن"),
  email: "asasesmail514@gmail.com", phone: "+967771209666", avatar: "/imgs/Graduation.webp",
  socials: {
    GitHub: "https://github.com/Esmail514", LinkedIn: "https://www.linkedin.com/in/esmail-alsayaghi-726659254",
    WhatsApp: "https://wa.me/967771209666", Facebook: "https://www.facebook.com/esmael.ali.3152", Instagram: "https://www.instagram.com/esmail_sayaghi",
  },
  bio: l("I connect software, data, and the physical world. Since 2025, I’ve been building mobile and web applications and IoT systems, growing into data engineering and data science along the way.", "أربط البرمجيات والبيانات بالعالم من حولنا. بدأت منذ 2025 بتطوير تطبيقات الجوال والويب وأنظمة إنترنت الأشياء، وتوسّعت خبرتي بعدها إلى هندسة البيانات وعِلم البيانات."),
  longBio: l("My work ranges from Flutter apps and Laravel platforms to streaming data pipelines for smart agriculture. Today, I work as a Data Scientist at NexuMind and use dbt in another data project.", "تمتد مشاريعي من تطبيقات Flutter ومنصات Laravel إلى مسارات معالجة البيانات في الزراعة الذكية. أعمل حاليًا عالِم بيانات في NexuMind، وأستخدم dbt في مشروع بيانات آخر."),
};

export const skillGroups = [
  { title: l("Software & web", "البرمجيات والويب"), skills: ["Python", "FastAPI", "REST APIs", "Laravel", "PHP", "Next.js", "React", "TypeScript", "Tailwind CSS", "C# / .NET Core"] },
  { title: l("Data engineering", "هندسة البيانات"), skills: ["SQL", "dbt", "Apache Kafka", "Apache Spark / PySpark", "Apache Airflow", "ETL / ELT", "Data modeling", "Medallion architecture"] },
  { title: l("Databases & storage", "قواعد البيانات والتخزين"), skills: ["PostgreSQL", "ClickHouse", "MinIO / S3", "Parquet", "MySQL", "SQLite", "Redis", "SQL Server", "Firebase"] },
  { title: l("Data science", "عِلم البيانات"), skills: ["pandas", "NumPy", "scikit-learn", "XGBoost", "LightGBM", "CatBoost", "SHAP"] },
  { title: l("Mobile & IoT", "تطبيقات الجوال وإنترنت الأشياء"), skills: ["Flutter", "Dart", "Riverpod", "Arduino", "C++", "IoT telemetry", "FFmpeg", "Geolocation"] },
  { title: l("DevOps & monitoring", "التشغيل والمراقبة"), skills: ["Docker Compose", "Linux", "Shell scripting", "Git", "CI/CD", "Prometheus", "Grafana"] },
];

export type ProjectLink = { label: Localized; url: string };
export type Project = {
  id: string; title: Localized; category: Localized; description: Localized;
  longDescription: Localized; tags: string[]; image: string; year: number;
  links: ProjectLink[]; features: Localized[];
};

export const projects: Project[] = [
  {
    id: "fastaqim", title: l("Fastaqim · Quran & worship", "فاستقم · القرآن والعبادات"), category: l("Mobile application", "تطبيق جوال"), year: 2026,
    description: l("An Islamic companion with Quran reading in Hafs and Warsh, audio recitations, prayer times, and daily worship tools.", "رفيق إسلامي يجمع قراءة القرآن بروايتي حفص وورش، والتلاوات الصوتية، ومواقيت الصلاة، وأدوات العبادة اليومية."),
    longDescription: l("Built with Flutter and Dart, Fastaqim brings Quran reading, online and offline audio, location-based prayer times, Qibla direction, daily adhkar, and a digital tasbeeh into one application. Available for both Android and iPhone.", "طوّرت فاستقم باستخدام Flutter وDart ليجمع قراءة القرآن، والاستماع للتلاوات عبر الإنترنت ودونه، ومواقيت الصلاة حسب الموقع، واتجاه القبلة، والأذكار اليومية، والمسبحة الإلكترونية في تطبيق واحد. متاح لأجهزة Android وiPhone."),
    tags: ["Flutter", "Dart", "Riverpod", "SQLite", "Audio Service"], image: "/imgs/fastaqim.webp",
    links: [{ label: l("App Store", "App Store"), url: "https://apps.apple.com/us/app/%D9%81%D8%A7%D8%B3%D8%AA%D9%82%D9%85/id6834951078" }, { label: l("Google Play", "Google Play"), url: "https://play.google.com/store/apps/details?id=com.fastaqim.app" }],
    features: [l("Quran reading with Hafs and Warsh narration support", "قراءة القرآن مع دعم روايتي حفص وورش"), l("Audio from 240+ reciters and offline playback", "تلاوات لأكثر من 240 قارئًا مع الاستماع دون اتصال"), l("Prayer times, Adhan alerts, and Qibla compass", "مواقيت الصلاة وتنبيهات الأذان وبوصلة القبلة"), l("Daily adhkar, Hadith collections, and digital tasbeeh", "الأذكار اليومية ومجموعات الأحاديث والمسبحة الإلكترونية")],
  },
  {
    id: "smart-agriculture", title: l("Smart Agriculture Irrigation System", "نظام الزراعة والريّ الذكي"), category: l("Data engineering & IoT", "هندسة البيانات وإنترنت الأشياء"), year: 2026,
    description: l("An end-to-end agriculture platform connecting sensor telemetry, streaming pipelines, analytics, and irrigation decisions.", "منصة زراعية متكاملة تربط قراءات المستشعرات بمعالجة البيانات والتحليلات ودعم قرارات الريّ."),
    longDescription: l("Developed during my A1 data engineering training. The system ingests simulated sensor telemetry and weather data through Kafka, processes it with Spark, and stores Bronze, Silver, and Gold layers in MinIO. ClickHouse serves analytics, Airflow orchestrates workflows, and Prometheus and Grafana monitor the platform. FastAPI, Flutter, and a Next.js portal connect the data platform to its users.", "أنشأت المشروع خلال تدريبي في هندسة البيانات لدى A1. يستقبل النظام بيانات محاكاة المستشعرات والطقس عبر Kafka، ويعالجها باستخدام Spark، ثم يخزّنها في طبقات Bronze وSilver وGold داخل MinIO. يوفّر ClickHouse طبقة التحليلات، وينظّم Airflow سير المعالجة، ويتولى Prometheus وGrafana المراقبة. وتربط واجهات FastAPI وتطبيق Flutter وبوابة Next.js المنصة بمستخدميها."),
    tags: ["Kafka", "Spark", "Airflow", "ClickHouse", "MinIO", "Docker"], image: "/imgs/smart-agriculture.webp", links: [],
    features: [l("Streaming sensor telemetry and weather ingestion", "استقبال تدفقات بيانات المستشعرات والطقس"), l("Medallion lakehouse with validated processing layers", "بحيرة بيانات بطبقات معالجة متدرجة والتحقق من البيانات"), l("ClickHouse analytics and Grafana farm dashboards", "تحليلات ClickHouse ولوحات متابعة المزارع في Grafana"), l("Machine learning workflows for irrigation predictions", "مسارات تعلّم آلي للتنبؤ باحتياجات الريّ"), l("Per-farm permissions and queued irrigation commands", "صلاحيات لكل مزرعة وقوائم أوامر للتحكم في الريّ"), l("Flutter client, FastAPI backend, and Next.js portal", "تطبيق Flutter وخدمات FastAPI وبوابة Next.js")],
  },
  {
    id: "englishapex", title: l("EnglishApex · Online English platform", "EnglishApex · منصة تعليم الإنجليزية"), category: l("Web platform", "منصة ويب"), year: 2026,
    description: l("A bilingual online English learning platform with placement testing, live virtual classes, study materials, and student portals.", "منصة دولية ثنائية اللغة لتعلّم الإنجليزية عبر الإنترنت، تشمل اختبار تحديد المستوى والفصول الافتراضية والمواد الدراسية وبوابة الطلاب."),
    longDescription: l("Built with Next.js, React, and TypeScript, EnglishApex International is a bilingual English and Arabic platform for live online English courses. It guides learners from registration and placement testing to level-matched conversation, writing, and TOEFL preparation classes, bringing interactive exercises, timetables, assignments, and results into one student portal.", "منصة ويب ثنائية اللغة (العربية والإنجليزية) طوّرتها باستخدام Next.js وReact وTypeScript لتعليم الإنجليزية عبر الإنترنت في فصول مباشرة منظّمة. ترافق المتعلّم من إنشاء الحساب واختبار تحديد المستوى حتى الالتحاق بدورات المحادثة والكتابة والتحضير لاختبار TOEFL، مع تمارين تفاعلية وجداول الحصص والواجبات والنتائج في بوابة طالب موحّدة."),
    tags: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Bilingual EN/AR"], image: "/imgs/englishapex.webp",
    links: [{ label: l("Visit website", "زيارة الموقع"), url: "https://englishapexintl.com/" }],
    features: [l("Bilingual English and Arabic interface with RTL and theme support", "واجهة ثنائية اللغة (العربية والإنجليزية) مع دعم اتجاه النص والوضع الداكن"), l("Placement test workflow and guided enrolment by level", "مسار اختبار تحديد المستوى والتسجيل الموجّه حسب المستوى"), l("Live virtual classrooms, timetables, lesson materials, and assignments", "فصول افتراضية مباشرة وجداول حصص ومواد دراسية وواجبات"), l("Interactive level guide and practice exercises for conversation, writing, and TOEFL", "دليل مستويات وتمارين تفاعلية للمحادثة والكتابة والتحضير لاختبار TOEFL")],
  },
  {
    id: "fastaqim-quran-package", title: l("fastaqim_quran · Flutter package", "fastaqim_quran · حزمة Flutter"), category: l("Open-source package", "حزمة مفتوحة المصدر"), year: 2026,
    description: l("A published Quran engine with Hafs and Warsh support, 604 mushaf pages, interactive ayahs, and audio providers.", "محرّك لعرض القرآن يدعم حفص وورش، و604 صفحات مصحف، والتفاعل مع الآيات، ومصادر التلاوة الصوتية."),
    longDescription: l("An open-source Flutter and Dart package published on pub.dev. It handles fixed mushaf page layouts with local QCF fonts, narration-aware ayah references, touch interactions, highlighting, and online audio URLs from MP3Quran and EveryAyah.", "حزمة مفتوحة المصدر بلغة Dart وإطار Flutter منشورة على pub.dev. توفّر صفحات مصحف ثابتة بخطوط QCF محلية، ومراجع للآيات تراعي الرواية، والتفاعل باللمس والتظليل، وروابط التلاوة الصوتية من MP3Quran وEveryAyah."),
    tags: ["Flutter", "Dart", "pub.dev", "QCF Fonts", "Open Source"], image: "/imgs/fastaqim_quran.svg",
    links: [{ label: l("pub.dev", "pub.dev"), url: "https://pub.dev/packages/fastaqim_quran" }, { label: l("Source code", "الكود المصدري"), url: "https://github.com/Esmail514/fastaqim_quran" }],
    features: [l("Dual narration support for Hafs and Warsh", "دعم روايتي حفص وورش"), l("604 fixed mushaf pages with local QCF typography", "604 صفحات مصحف ثابتة بخطوط QCF محلية"), l("Tap and long-press interactions with ayah highlighting", "التفاعل بالنقر والضغط المطوّل مع تظليل الآيات"), l("Cross-platform rendering and online audio providers", "عرض على منصات متعددة ومصادر للتلاوة الصوتية")],
  },
  {
    id: "alwahbani", title: l("Alwahbani · Electronics store", "الوهباني · متجر الإلكترونيات"), category: l("E-commerce platform", "منصة تجارة إلكترونية"), year: 2025,
    description: l("An electronics and Arduino storefront with inventory, shopping carts, order workflows, and administration tools.", "متجر للإلكترونيات وقطع Arduino، يشمل إدارة المنتجات والمخزون وسلة التسوق والطلبات ولوحة الإدارة."),
    longDescription: l("A Laravel e-commerce platform for Alwahbani’s electronics and Arduino business. It brings together a customer storefront, inventory management, cart and order flows, and an administration dashboard.", "منصة تجارة إلكترونية طوّرتها باستخدام Laravel لأعمال الوهباني في الإلكترونيات وقطع Arduino، وتجمع واجهة التسوّق وإدارة المخزون والسلة والطلبات ولوحة تحكّم للإدارة."),
    tags: ["Laravel", "PHP", "MySQL", "JavaScript", "Tailwind CSS"], image: "/imgs/AlwahbaniWebPhoto.webp",
    links: [{ label: l("Visit website", "زيارة الموقع"), url: "https://alwahbani.com" }],
    features: [l("Product catalog and inventory management", "كتالوج للمنتجات وإدارة المخزون"), l("Shopping cart and order processing", "سلة تسوّق ومعالجة الطلبات"), l("Administration dashboard and responsive storefront", "لوحة إدارة وواجهة متجر متجاوبة")],
  },
  {
    id: "nu3eed", title: l("Nu3eed · Connected recycling", "نُعيد · إعادة تدوير ذكية"), category: l("IoT & software", "إنترنت الأشياء والبرمجيات"), year: 2025,
    description: l("A recycling system connecting smart bins to software, with sensor telemetry, reward points, and impact tracking.", "نظام لإعادة التدوير يربط الحاويات الذكية بالبرمجيات، مع متابعة المستشعرات ونقاط المكافآت والأثر البيئي."),
    longDescription: l("Nu3eed combines Arduino and C++ firmware with a Laravel platform. Connected recycling hardware reports sensor and weight readings, while the software manages rewards and environmental impact tracking.", "يجمع نُعيد برمجيات Arduino وC++ المدمجة مع منصة Laravel. ترسل أجهزة إعادة التدوير قراءات المستشعرات والوزن، بينما تدير المنصة المكافآت ومتابعة الأثر البيئي."),
    tags: ["Laravel", "MySQL", "Arduino", "C++", "IoT"], image: "/imgs/Nu3eedAppPhoto.webp", links: [],
    features: [l("Smart recycling hardware with Arduino firmware", "أجهزة ذكية لإعادة التدوير ببرمجيات Arduino"), l("Sensor telemetry and weight tracking", "متابعة قراءات المستشعرات والوزن"), l("Reward points and environmental impact tracking", "نقاط مكافآت ومتابعة الأثر البيئي")],
  },
  {
    id: "media-composer", title: l("Shrinkly · Media composer", "Shrinkly · تحرير الوسائط"), category: l("Mobile application", "تطبيق جوال"), year: 2025,
    description: l("A Flutter application for editing, mixing, and compressing video and audio on mobile devices.", "تطبيق Flutter لتحرير الفيديو والصوت ومزجهما وضغطهما مباشرة على الجوال."),
    longDescription: l("A mobile media application built with Flutter and FFmpeg, bringing timeline editing, trimming, compression, previewing, and multi-format exports into one workflow.", "تطبيق للوسائط طوّرته باستخدام Flutter وFFmpeg، ويجمع تحرير المقاطع على خط زمني والقصّ والضغط والمعاينة والتصدير بصيغ متعددة في تجربة واحدة."),
    tags: ["Flutter", "Dart", "FFmpeg", "Video Processing", "Audio Mixing"], image: "/imgs/shrinkly.webp",
    links: [{ label: l("Google Play", "Google Play"), url: "https://play.google.com/store/apps/details?id=com.somah.shrinkly.shrinkly" }],
    features: [l("Timeline editing and trimming", "تحرير على خط زمني وقصّ المقاطع"), l("FFmpeg video and audio compression", "ضغط الفيديو والصوت باستخدام FFmpeg"), l("Media previews and multi-format exports", "معاينة الوسائط وتصديرها بصيغ متعددة")],
  },
];

export const experiences = [
  { id: "nexumind", company: l("NexuMind", "NexuMind"), role: l("Data Scientist", "عالِم بيانات"), period: l("Aug 2026 — Present", "أغسطس 2026 — حتى الآن"), companyUrl: "https://www.nexumind.com/", certificate: "", description: l("Working as a Data Scientist at NexuMind, a Saudi company specializing in artificial intelligence solutions.", "أعمل عالِم بيانات في NexuMind، وهي شركة سعودية متخصصة في حلول الذكاء الاصطناعي."), highlights: [] as Localized[], tech: ["Data Science", "Python", "SQL"] },
  { id: "a1", company: l("A1", "A1"), role: l("Data Engineering Trainee", "متدرّب هندسة بيانات"), period: l("Feb — Jul 2026", "فبراير — يوليو 2026"), companyUrl: "", certificate: "", description: l("Hands-on data engineering training, developing the Smart Agriculture Irrigation System from ingestion to analytics.", "تدريب عملي في هندسة البيانات، أنشأت خلاله نظام الزراعة والريّ الذكي، بدءًا من استقبال البيانات وصولًا إلى التحليلات."), highlights: [l("Built streaming and batch workflows with Kafka, Spark, and Airflow.", "بناء مسارات للمعالجة المستمرة والدفعية باستخدام Kafka وSpark وAirflow."), l("Organized lakehouse storage in MinIO and served analytics through ClickHouse and Grafana.", "تنظيم طبقات التخزين في MinIO وإتاحة التحليلات باستخدام ClickHouse وGrafana.")], tech: ["Kafka", "Spark", "Airflow", "MinIO", "ClickHouse", "Docker"] },
  { id: "rts", company: l("RTS · Revolution of Technical Solutions", "RTS · ثورة الحلول التقنية"), role: l("Software Development Trainee", "متدرّب تطوير برمجيات"), period: l("18 Oct — 25 Nov 2025 · 40 hours", "18 أكتوبر — 25 نوفمبر 2025 · 40 ساعة"), companyUrl: "", certificate: "/certificates/rts-training.webp", description: l("Completed practical training in software architecture, development practices, and .NET Core fundamentals.", "أكملت تدريبًا عمليًا في بنية البرمجيات وممارسات التطوير وأساسيات .NET Core."), highlights: [l("Clean Architecture, SOLID, OOP, and UML diagrams.", "البنية النظيفة ومبادئ SOLID والبرمجة كائنية التوجّه ومخططات UML."), l("Git workflows and an introduction to Agile project management.", "استخدام Git ومقدمة في إدارة المشاريع بأسلوب Agile.")], tech: [".NET Core", "Clean Architecture", "SOLID", "OOP", "UML", "Git"] },
  { id: "independent", company: l("Independent projects", "مشاريع مستقلة"), role: l("Mobile, Web & IoT Developer", "مطوّر تطبيقات جوال وويب وإنترنت الأشياء"), period: l("Since 2025", "منذ 2025"), companyUrl: "", certificate: "", description: l("Developing mobile applications, web platforms, and connected hardware systems.", "تطوير تطبيقات الجوال ومنصات الويب والأنظمة المتصلة بالأجهزة."), highlights: [l("Built Fastaqim and published the fastaqim_quran Flutter package.", "تطوير فاستقم ونشر حزمة fastaqim_quran لـFlutter."), l("Created e-commerce, media, and IoT projects including Alwahbani, Shrinkly, and Nu3eed.", "إنشاء مشاريع للتجارة الإلكترونية والوسائط وإنترنت الأشياء، منها الوهباني وShrinkly ونُعيد.")], tech: ["Flutter", "Dart", "Laravel", "MySQL", "Arduino", "C++"] },
];

export const navLinks = [
  { label: l("Home", "الرئيسية"), href: "#home" }, { label: l("Projects", "المشاريع"), href: "#projects" },
  { label: l("About", "نبذة عنّي"), href: "#about" }, { label: l("Skills", "المهارات"), href: "#skills" },
  { label: l("Experience", "الخبرة"), href: "#experience" }, { label: l("Certificates", "الشهادات"), href: "#certificates" },
  { label: l("Contact", "التواصل"), href: "#contact" },
];
