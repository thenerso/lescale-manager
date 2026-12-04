"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { NAV } from "./nav";
import { can, ROLE_LABEL, type Role } from "@/lib/permissions";
import { Logo } from "./Logo";

const Icon = ({ name, className = "size-[18px]" }: { name: string; className?: string }) => {
  const C = (Icons as unknown as Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>>)[name] ?? Icons.Circle;
  return <C className={className} strokeWidth={1.8} />;
};

export function Shell({ role, name, logout, children }: { role: Role; name: string; logout: () => Promise<void>; children: React.ReactNode }) {
  const path = usePathname();
  const [search, setSearch] = useState(false);
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => can(role, i.perm)) })).filter((s) => s.items.length);
  const mobileItems = sections.flatMap((s) => s.items).filter((i) => i.mobile);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch(true); } };
    addEventListener("keydown", onKey); return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface/60 px-4 py-6 backdrop-blur lg:flex">
        <Link href="/" className="px-2"><Logo /></Link>
        <button onClick={() => setSearch(true)} className="mt-7 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink-3 hover:text-ink">
          <Icon name="Search" className="size-4" /> Rechercher <kbd className="ml-auto rounded border border-line px-1.5 text-[10px]">Ctrl K</kbd>
        </button>
        <nav className="mt-6 flex-1 space-y-6 overflow-y-auto">
          {sections.map((s) => (
            <div key={s.section}>
              <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-3">{s.section}</div>
              {s.items.map((i) => (
                <Link key={i.href} href={i.href} className={`group mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.9rem] font-medium transition ${active(i.href) ? "bg-brand text-brand-ink shadow-card" : "text-ink-2 hover:bg-surface-2 hover:text-ink"}`}>
                  <Icon name={i.icon} /> {i.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <div className="grid size-9 place-items-center rounded-full bg-surface-2 font-display text-sm">{name.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-semibold">{name}</div><div className="text-xs text-ink-3">{ROLE_LABEL[role]}</div></div>
          <ThemeToggle />
          <form action={logout}><button title="Se déconnecter" className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink"><Icon name="LogOut" className="size-4" /></button></form>
        </div>
      </aside>

      <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur lg:hidden" style={{ paddingTop: "max(.75rem, env(safe-area-inset-top))" }}>
        <Logo compact /><span className="font-display text-lg">L&rsquo;ESCALE</span>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setSearch(true)} className="rounded-lg p-2 text-ink-2" aria-label="Rechercher"><Icon name="Search" /></button>
          <ThemeToggle />
          <MobileMenu sections={sections} logout={logout} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">{children}</main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-surface/95 backdrop-blur lg:hidden" style={{ gridTemplateColumns: `repeat(${mobileItems.length}, 1fr)`, paddingBottom: "env(safe-area-inset-bottom)" }}>
        {mobileItems.map((i) => (
          <Link key={i.href} href={i.href} className={`flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold ${active(i.href) ? "text-brand" : "text-ink-3"}`}>
            <Icon name={i.icon} className="size-[22px]" />{i.label.split(" ")[0]}
          </Link>
        ))}
      </nav>
      {search && <SearchPalette onClose={() => setSearch(false)} />}
    </div>
  );
}

function MobileMenu({ sections, logout }: { sections: typeof NAV; logout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (<>
    <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink-2" aria-label="Menu"><Icon name="Menu" /></button>
    {open && (
      <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setOpen(false)}>
        <div className="absolute inset-y-0 right-0 w-72 overflow-y-auto bg-surface p-5 rise" onClick={(e) => e.stopPropagation()}>
          {sections.map((s) => (<div key={s.section} className="mb-5"><div className="pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-3">{s.section}</div>
            {s.items.map((i) => <Link key={i.href} href={i.href} className="flex items-center gap-3 rounded-xl px-2 py-3 text-ink"><Icon name={i.icon} />{i.label}</Link>)}</div>))}
          <form action={logout}><button className="btn btn-ghost w-full"><Icon name="LogOut" className="size-4" />Se déconnecter</button></form>
        </div>
      </div>)}
  </>);
}

function ThemeToggle() {
  const toggle = () => { const d = document.documentElement.classList.toggle("dark"); try { localStorage.setItem("theme", d ? "dark" : "light"); } catch {} };
  return <button onClick={toggle} title="Mode clair / sombre" className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink"><Icon name="SunMoon" className="size-4" /></button>;
}

type Hit = { type: string; label: string; sub?: string; href: string };
function SearchPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState(""); const [hits, setHits] = useState<Hit[]>([]); const [sel, setSel] = useState(0);
  const router = useRouter(); const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const c = new AbortController();
    const t = setTimeout(() => fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: c.signal }).then((r) => r.json()).then((d) => { setHits(d.hits ?? []); setSel(0); }).catch(() => {}), 150);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  const go = (h?: Hit) => { if (h) { router.push(h.href); onClose(); } };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 p-4 pt-[12vh]" onClick={onClose}>
      <div className="card w-full max-w-xl overflow-hidden rise" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4"><Icon name="Search" className="size-5 text-ink-3" />
          <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ingrédient, recette, fournisseur…" className="h-14 flex-1 bg-transparent outline-none"
            onKeyDown={(e) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, hits.length - 1)); if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0)); if (e.key === "Enter") go(hits[sel]); }} /></div>
        <ul className="max-h-80 overflow-y-auto p-2">
          {hits.map((h, i) => (
            <li key={h.href + i}><button onMouseEnter={() => setSel(i)} onClick={() => go(h)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${i === sel ? "bg-surface-2" : ""}`}>
              <span className="chip chip-muted w-24 justify-center">{h.type}</span><span className="font-medium">{h.label}</span><span className="ml-auto text-xs text-ink-3">{h.sub}</span></button></li>
          ))}
          {q.length >= 2 && !hits.length && <li className="px-3 py-6 text-center text-sm text-ink-3">Aucun résultat pour « {q} »</li>}
          {q.length < 2 && <li className="px-3 py-6 text-center text-sm text-ink-3">Tapez au moins 2 caractères</li>}
        </ul>
      </div>
    </div>
  );
}
