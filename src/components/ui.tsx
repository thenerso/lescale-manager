import Link from "next/link";
import * as Icons from "lucide-react";

export function Icon({ name, className = "size-[18px]" }: { name: keyof typeof Icons | string; className?: string }) {
  const C = (Icons as unknown as Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>>)[name as string] ?? Icons.Circle;
  return <C className={className} strokeWidth={1.8} />;
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between rise">
      <div>
        {eyebrow && <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-accent">{eyebrow}</div>}
        <h1 className="font-display text-[2rem] leading-none tracking-tight sm:text-[2.4rem]">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-[0.95rem] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone, icon, href }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "good" | "bad" | "warn"; icon?: string; href?: string }) {
  const body = (
    <div className="card h-full p-5 transition hover:-translate-y-0.5">
      <div className="flex items-center justify-between text-[12px] font-semibold text-ink-2">{label}{icon && <span className="grid size-8 place-items-center rounded-lg bg-surface-2 text-accent"><Icon name={icon} className="size-4" /></span>}</div>
      <div className={`num mt-3 font-display text-[1.85rem] leading-none ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : ""}`}>{value}</div>
      {hint && <div className="mt-2 text-xs text-ink-3">{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Empty({ icon = "Inbox", title, children, action }: { icon?: string; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-accent"><Icon name={icon} className="size-6" /></div>
      <div className="mt-4 font-display text-lg">{title}</div>
      {children && <div className="mt-1 max-w-md text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Section({ title, actions, children, className = "" }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card overflow-hidden rise ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4"><h2 className="font-display text-lg">{title}</h2>{actions && <div className="no-print flex gap-2">{actions}</div>}</div>
      <div>{children}</div>
    </section>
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
