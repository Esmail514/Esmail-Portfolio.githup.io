export default function Logo({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="18" fill="currentColor" />
      <path d="M27 17H16v30h11M16 32h10" stroke="#fefffa" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m31 47 11-30 11 30M35 37h14" stroke="#e6b249" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
