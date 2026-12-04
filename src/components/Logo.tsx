/** Marque typographique. Remplacer par le vrai logo : déposer /public/logo.png puis passer `src`. */
export function Logo({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden>
        <circle cx="20" cy="20" r="19" fill="var(--brand)" />
        <path d="M11 25c3-6 6-9 9-9s6 3 9 9" fill="none" stroke="var(--brand-ink)" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="20" cy="12.5" r="2.4" fill="var(--brand-ink)" />
        <path d="M9 28.5h22" stroke="var(--brand-ink)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[1.15rem] font-semibold tracking-tight text-ink">L&rsquo;ESCALE</div>
          <div className="mt-1 text-[0.62rem] font-bold uppercase tracking-[0.22em] text-ink-3">Manager</div>
        </div>
      )}
    </div>
  );
}
