import Link from "next/link";
import * as Icons from "lucide-react";
import { CountUp, Reveal, StaggerItem, TitleReveal } from "./motion";

export function Icon({ name, className = "size-[18px]" }: { name: keyof typeof Icons | string; className?: string }) {
  const C = (Icons as unknown as Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>>)[name as string] ?? Icons.Circle;
  return <C className={className} strokeWidth={1.8} />;
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <Reveal className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-accent">{eyebrow}</div>}
        <h1 className="font-display text-[2rem] leading-none tracking-tight sm:text-[2.4rem]"><TitleReveal text={title} /></h1>
        {subtitle && <p className="mt-3 max-w-2xl text-[0.95rem] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </Reveal>
  );
}

export function Stat({ label, value, hint, tone, icon, href, featured }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "good" | "bad" | "warn"; icon?: string; href?: string; featured?: boolean }) {
  const toneClass = featured ? "" : tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "";
  const body = (
    <div className={`card group relative h-full overflow-hidden p-5 transition-[border-color,box-shadow] duration-200 ${featured ? "card-accent" : ""} ${href ? "hover:border-accent/50 hover:shadow-[var(--shadow-lift)]" : ""}`}>
      {featured && <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 size-36 rounded-full border border-current opacity-15" />}
      <div className={`relative flex items-center justify-between gap-2 text-[12px] font-semibold ${featured ? "opacity-80" : "text-ink-2"}`}>{label}{icon && <span className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-200 ${featured ? "bg-brand-ink/15" : `bg-surface-2 ${toneClass || "text-accent"}`} ${href && !featured ? "group-hover:bg-brand group-hover:text-brand-ink" : ""}`}><Icon name={icon} className="size-4" /></span>}</div>
      <div className={`num relative mt-3 font-display text-[1.85rem] leading-none ${toneClass}`}>{typeof value === "string" || typeof value === "number" ? <CountUp value={value} /> : value}</div>
      {hint && <div className={`relative mt-2 text-xs ${featured ? "opacity-70" : "text-ink-3"}`}>{hint}</div>}
      {href && <span aria-hidden className={`absolute bottom-4 right-4 opacity-0 transition duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 ${featured ? "" : "text-ink-3"}`}><Icon name="ArrowUpRight" className="size-4" /></span>}
    </div>
  );
  return <StaggerItem lift className="h-full">{href ? <Link href={href} className="block h-full rounded-[22px]">{body}</Link> : body}</StaggerItem>;
}

export function Empty({ icon = "Inbox", title, children, action }: { icon?: string; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Reveal className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-accent"><Icon name={icon} className="size-6" /></div>
      <div className="mt-4 font-display text-lg">{title}</div>
      {children && <div className="mt-1 max-w-md text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </Reveal>
  );
}

export function Section({ title, actions, children, className = "" }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Reveal as="section" className={`card overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4"><h2 className="font-display text-lg">{title}</h2>{actions && <div className="no-print flex gap-2">{actions}</div>}</div>
      <div>{children}</div>
    </Reveal>
  );
}

export function Todo({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-2xl border border-warn/30 bg-warn-bg p-4 text-sm text-warn">
      <div className="mb-1 flex items-center gap-2 font-bold"><Icon name="TriangleAlert" className="size-4" />À compléter</div>
      <ul className="list-disc space-y-0.5 pl-5">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}
