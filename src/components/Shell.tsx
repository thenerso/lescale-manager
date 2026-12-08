"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import * as Icons from "lucide-react";
import { NAV } from "./nav";
import { can, ROLE_LABEL, type Role } from "@/lib/permissions";
import { Logo } from "./Logo";
import { EASE, SPRING, Spinner } from "./motion";
import { ScrollProgress, useSnow } from "./effects";

const Icon = ({ name, className = "size-[18px]" }: { name: string; className?: string }) => {
  const C = (Icons as unknown as Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>>)[name] ?? Icons.Circle;
  return <C className={className} strokeWidth={1.8} />;
};

const iconBtn = "grid size-9 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink";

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
    <div className="min-h-dvh lg:grid lg:grid-cols-[284px_1fr]">
      <a href="#contenu" className="btn btn-primary fixed left-3 top-3 z-[60] -translate-y-20 focus:translate-y-0">Aller au contenu</a>
      <aside className="glass no-print sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-1.5rem)] flex-col rounded-[26px] px-4 py-6 lg:flex">
        <Link href="/" className="rounded-xl px-2"><Logo /></Link>
        <div className="mt-7 flex items-center gap-2">
          <button onClick={() => setSearch(true)} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-surface/60 px-3 py-2 text-sm text-ink-3 transition-colors hover:border-accent/50 hover:text-ink">
            <Icon name="Search" className="size-4" /> Rechercher <kbd className="ml-auto rounded border border-line px-1.5 text-[10px]">Ctrl K</kbd>
          </button>
          <SnowToggle />
        </div>
        <motion.nav layoutScroll aria-label="Navigation principale" className="-mx-1 mt-6 flex-1 space-y-6 overflow-y-auto px-1">
          {sections.map((s) => (
            <div key={s.section}>
              <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-3">{s.section}</div>
              {s.items.map((i) => {
                const on = active(i.href);
                return (
                  <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
                    className={`group relative mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.9rem] font-medium transition-colors duration-200 ${on ? "text-[var(--nav-pill-ink)]" : "text-ink-2 hover:bg-surface-2 hover:text-ink"}`}>
                    {on && <motion.span layoutId="nav-actif" className="absolute inset-0 rounded-xl bg-[var(--nav-pill)] shadow-card" transition={SPRING} />}
                    <span className="relative z-10 transition-transform duration-200 group-hover:scale-110"><Icon name={i.icon} /></span>
                    <span className="relative z-10 transition-transform duration-200 group-hover:translate-x-0.5">{i.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </motion.nav>
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-line bg-surface/60 p-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-brand font-display text-sm text-brand-ink">{name.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-semibold">{name}</div><div className="text-xs text-ink-3">{ROLE_LABEL[role]}</div></div>
          <ThemeToggle />
          <form action={logout}><button title="Se déconnecter" aria-label="Se déconnecter" className={iconBtn}><Icon name="LogOut" className="size-4" /></button></form>
        </div>
      </aside>

      <header className="glass no-print sticky top-0 z-30 flex items-center gap-3 border-x-0 border-t-0 px-4 py-3 lg:hidden" style={{ paddingTop: "max(.75rem, env(safe-area-inset-top))" }}>
        <Link href="/" className="flex items-center gap-3 rounded-xl"><Logo compact /><span className="font-display text-lg">L&rsquo;ESCALE</span></Link>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setSearch(true)} className={`${iconBtn} size-10 text-ink-2`} aria-label="Rechercher"><Icon name="Search" /></button>
          <ThemeToggle large />
          <MobileMenu sections={sections} logout={logout} active={active} name={name} role={role} />
        </div>
      </header>

      <div className="min-w-0 lg:p-3"><main id="contenu" className="panel mx-auto w-full max-w-[1400px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">{children}</main></div>

      <nav aria-label="Navigation rapide" className="glass glass-strong no-print fixed inset-x-3 z-30 grid overflow-hidden rounded-[22px] lg:hidden" style={{ gridTemplateColumns: `repeat(${mobileItems.length}, 1fr)`, bottom: "max(.75rem, env(safe-area-inset-bottom))" }}>
        {mobileItems.map((i) => {
          const on = active(i.href);
          return (
            <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`relative flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold transition-colors ${on ? "text-ink" : "text-ink-3"}`}>
              {on && <motion.span layoutId="onglet-actif" className="absolute top-0 h-[3px] w-10 rounded-b-full bg-brand" transition={SPRING} />}
              <motion.span animate={{ y: on ? -1 : 0, scale: on ? 1.08 : 1 }} whileTap={{ scale: 0.88 }} transition={SPRING}><Icon name={i.icon} className="size-[22px]" /></motion.span>
              {i.label.split(" ")[0]}
            </Link>
          );
        })}
      </nav>
      <ScrollProgress />
      <AnimatePresence>{search && <SearchPalette onClose={() => setSearch(false)} />}</AnimatePresence>
    </div>
  );
}

/** Ferme avec Échap et bloque le défilement de la page tant que le panneau est ouvert. */
function useOverlay(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    addEventListener("keydown", onKey);
    return () => { removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
}

function MobileMenu({ sections, logout, active, name, role }: { sections: typeof NAV; logout: () => Promise<void>; active: (href: string) => boolean; name: string; role: Role }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const close = useRef(() => setOpen(false)).current;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => setOpen(false), [path]);
  useOverlay(open, close);
  return (<>
    <button onClick={() => setOpen(true)} className={`${iconBtn} size-10 text-ink-2`} aria-label="Menu" aria-expanded={open}><Icon name="Menu" /></button>
    {/* Portail : l'en-tête flouté (backdrop-filter) enfermerait sinon le panneau « fixed » dans sa propre hauteur. */}
    {mounted && createPortal(<AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 right-0 flex w-[min(20rem,88vw)] flex-col overflow-y-auto bg-surface p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0, right: 0.6 }} onDragEnd={(_, info) => { if (info.offset.x > 90 || info.velocity.x > 500) close(); }}
            style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))", paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
            <div className="mb-5 flex items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand font-display text-brand-ink">{name.slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0 flex-1 leading-tight"><div className="truncate font-semibold">{name}</div><div className="text-xs text-ink-3">{ROLE_LABEL[role]}</div></div>
              <button onClick={close} className={`${iconBtn} size-10`} aria-label="Fermer le menu"><Icon name="X" /></button>
            </div>
            <motion.div className="flex-1" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.025, delayChildren: 0.08 } } }}>
              {sections.map((s) => (<div key={s.section} className="mb-5"><div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-3">{s.section}</div>
                {s.items.map((i) => (
                  <motion.div key={i.href} variants={{ hidden: { opacity: 0, x: 16 }, show: { opacity: 1, x: 0, transition: { duration: 0.28, ease: EASE } } }}>
                    <Link href={i.href} aria-current={active(i.href) ? "page" : undefined} className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-3 font-medium ${active(i.href) ? "bg-[var(--nav-pill)] text-[var(--nav-pill-ink)]" : "text-ink active:bg-surface-2"}`}><Icon name={i.icon} />{i.label}</Link>
                  </motion.div>
                ))}</div>))}
            </motion.div>
            <div className="mb-3 flex items-center justify-between rounded-xl border border-line px-3 py-1.5 text-sm text-ink-2">Effet hiver <SnowToggle /></div>
            <form action={logout}><button className="btn btn-ghost w-full"><Icon name="LogOut" className="size-4" />Se déconnecter</button></form>
          </motion.div>
        </motion.div>)}
    </AnimatePresence>, document.body)}
  </>);
}

function SnowToggle() {
  const [on, toggle] = useSnow();
  return (
    <button onClick={toggle} aria-pressed={on} title={on ? "Arrêter la neige" : "Faire neiger"} aria-label={on ? "Arrêter la neige" : "Faire neiger"} className={`${iconBtn} shrink-0 ${on ? "text-accent" : ""}`}>
      <motion.span className="grid place-items-center" animate={{ rotate: on ? 360 : 0 }} transition={on ? { repeat: Infinity, duration: 14, ease: "linear" } : { duration: 0.3 }}><Icon name="Snowflake" className="size-4" /></motion.span>
    </button>
  );
}

const subscribeTheme = (cb: () => void) => { const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] }); return () => o.disconnect(); };
function ThemeToggle({ large = false }: { large?: boolean }) {
  const dark = useSyncExternalStore(subscribeTheme, () => document.documentElement.classList.contains("dark"), () => false);
  const toggle = () => { const d = document.documentElement.classList.toggle("dark"); try { localStorage.setItem("theme", d ? "dark" : "light"); } catch {} };
  return (
    <button onClick={toggle} title={dark ? "Passer en mode clair" : "Passer en mode sombre"} aria-label={dark ? "Passer en mode clair" : "Passer en mode sombre"} className={`${iconBtn} ${large ? "size-10 text-ink-2" : ""} overflow-hidden`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={dark ? "lune" : "soleil"} initial={{ rotate: -70, opacity: 0, scale: 0.6 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 70, opacity: 0, scale: 0.6 }} transition={{ duration: 0.18, ease: EASE }} className="grid place-items-center">
          <Icon name={dark ? "Moon" : "Sun"} className={large ? "size-[18px]" : "size-4"} />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

type Hit = { type: string; label: string; sub?: string; href: string };
function SearchPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState(""); const [hits, setHits] = useState<Hit[]>([]); const [sel, setSel] = useState(0); const [busy, setBusy] = useState(false);
  const router = useRouter(); const ref = useRef<HTMLInputElement>(null); const list = useRef<HTMLUListElement>(null);
  useOverlay(true, onClose);
  useEffect(() => ref.current?.focus(), []);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); setBusy(false); return; }
    const c = new AbortController();
    setBusy(true);
    const t = setTimeout(() => fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: c.signal }).then((r) => r.json()).then((d) => { setHits(d.hits ?? []); setSel(0); setBusy(false); }).catch(() => {}), 150);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" }); }, [sel]);
  const go = (h?: Hit) => { if (h) { router.push(h.href); onClose(); } };
  const ready = q.trim().length >= 2;
  return (
    <motion.div className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 p-4 pt-[12vh] backdrop-blur-[2px]" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
      <motion.div role="dialog" aria-modal="true" aria-label="Recherche" className="card glass-strong w-full max-w-xl overflow-hidden" onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={{ type: "spring", stiffness: 460, damping: 34 }}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <span className="grid size-5 place-items-center text-ink-3">{busy ? <Spinner /> : <Icon name="Search" className="size-5" />}</span>
          <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ingrédient, recette, fournisseur…" aria-label="Rechercher" className="h-14 flex-1 bg-transparent outline-none placeholder:text-ink-3"
            onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); } if (e.key === "Enter") go(hits[sel]); }} />
          {q && <button onClick={() => { setQ(""); ref.current?.focus(); }} className={iconBtn} aria-label="Effacer"><Icon name="X" className="size-4" /></button>}
        </div>
        <ul ref={list} className="max-h-80 overflow-y-auto p-2">
          {hits.map((h, i) => (
            <motion.li key={h.href + i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE, delay: Math.min(i, 8) * 0.025 }}>
              <button data-i={i} onMouseMove={() => setSel(i)} onClick={() => go(h)} className="relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left">
                {i === sel && <motion.span layoutId="resultat-actif" className="absolute inset-0 rounded-lg bg-surface-2" transition={{ type: "spring", stiffness: 600, damping: 44 }} />}
                <span className="chip chip-muted relative w-24 shrink-0 justify-center border border-line">{h.type}</span><span className="relative min-w-0 truncate font-medium">{h.label}</span><span className="relative ml-auto shrink-0 text-xs text-ink-3">{h.sub}</span>
                {i === sel && <span className="relative text-ink-3"><Icon name="CornerDownLeft" className="size-3.5" /></span>}
              </button>
            </motion.li>
          ))}
          {ready && !busy && !hits.length && <li className="px-3 py-8 text-center text-sm text-ink-3">Aucun résultat pour « {q} »</li>}
          {!ready && <li className="px-3 py-8 text-center text-sm text-ink-3">Tapez au moins 2 caractères</li>}
        </ul>
        <div className="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-ink-3 sm:flex">
          <span><kbd className="rounded border border-line px-1">↑</kbd> <kbd className="rounded border border-line px-1">↓</kbd> naviguer</span>
          <span><kbd className="rounded border border-line px-1">Entrée</kbd> ouvrir</span>
          <span className="ml-auto"><kbd className="rounded border border-line px-1">Échap</kbd> fermer</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
