"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, animate, motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform, type Variants } from "framer-motion";

/** Courbe et durées communes : mouvements courts, sans rebond excessif (outil de travail, pas vitrine). */
export const EASE = [0.2, 0.7, 0.2, 1] as const;
export const SPRING = { type: "spring", stiffness: 420, damping: 36, mass: 0.9 } as const;

const item: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
};
const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } } };

/** Respecte « réduire les animations » du système : les déplacements sont alors supprimés, seuls les fondus restent. */
let hydrated = false;
export function MotionProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => { hydrated = true; }, []);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Transition d'entrée de page (monté à chaque navigation par template.tsx). Pas d'effet au tout premier affichage : le contenu rendu par le serveur reste visible. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return <motion.div data-m initial={hydrated ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: EASE }}>{children}</motion.div>;
}

/** Apparition au défilement, une seule fois. */
export function Reveal({ children, className, delay = 0, as = "div" }: { children: React.ReactNode; className?: string; delay?: number; as?: "div" | "section" }) {
  const C = as === "section" ? motion.section : motion.div;
  return (
    <C data-m className={className} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -40px 0px" }} transition={{ duration: 0.45, ease: EASE, delay }}>
      {children}
    </C>
  );
}

const InStagger = createContext(false);

/** Grille dont les enfants (StaggerItem, Stat) apparaissent en cascade. */
export function Stagger({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <InStagger.Provider value={true}>
      <motion.div data-m className={className} variants={container} initial="hidden" whileInView="show" viewport={{ once: true, margin: "0px 0px -40px 0px" }}>{children}</motion.div>
    </InStagger.Provider>
  );
}

/** Élément de cascade ; hors d'un Stagger, il s'anime seul. `lift` : la carte se soulève et s'incline légèrement vers le pointeur. */
export function StaggerItem({ children, className, lift = false }: { children: React.ReactNode; className?: string; lift?: boolean }) {
  const inside = useContext(InStagger);
  const mx = useMotionValue(0.5), my = useMotionValue(0.5);
  const soft = { stiffness: 260, damping: 22, mass: 0.6 };
  const rotateX = useSpring(useTransform(my, [0, 1], [5, -5]), soft);
  const rotateY = useSpring(useTransform(mx, [0, 1], [-6, 6]), soft);
  const own = inside ? {} : { initial: "hidden", whileInView: "show", viewport: { once: true, margin: "0px 0px -40px 0px" } };
  if (!lift) return <motion.div data-m className={className} variants={item} {...own}>{children}</motion.div>;
  return (
    <motion.div data-m className={className} variants={item} {...own} style={{ rotateX, rotateY, transformPerspective: 900 }}
      onPointerMove={(e) => { if (e.pointerType !== "mouse") return; const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width); my.set((e.clientY - r.top) / r.height); }}
      onPointerLeave={() => { mx.set(0.5); my.set(0.5); }}
      whileHover={{ y: -5, transition: { duration: 0.18, ease: EASE } }} whileTap={{ scale: 0.985 }}>
      {children}
    </motion.div>
  );
}

/** Titre de page : les mots arrivent l'un après l'autre en se mettant au point. */
export function TitleReveal({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <motion.span data-m aria-label={text} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } }}>
      {words.map((w, i) => (
        <motion.span key={i} aria-hidden data-m className="inline-block" variants={{ hidden: { opacity: 0, y: 14, filter: "blur(8px)" }, show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.5, ease: EASE } } }}>
          {w}{i < words.length - 1 ? "\u00a0" : ""}
        </motion.span>
      ))}
    </motion.span>
  );
}

/** Barre de progression qui se remplit à l'apparition. `value` entre 0 et 100. */
export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={`h-3 overflow-hidden rounded-full bg-surface-2 ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <motion.div data-m className="h-full rounded-full bg-brand" initial={{ width: 0 }} whileInView={{ width: `${v}%` }} viewport={{ once: true }} transition={{ duration: 0.9, ease: EASE, delay: 0.15 }} />
    </div>
  );
}

/**
 * Compteur : anime un nombre déjà formaté (« 1 234,50 € », « 32 % », 12) de 0 à sa valeur.
 * Le texte final est toujours exactement celui reçu ; tout texte qui n'est pas un nombre unique reste statique.
 */
export function CountUp({ value }: { value: string | number }) {
  const text = String(value);
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(text);
  useEffect(() => {
    setShown(text);
    if (!seen || reduce) return;
    const m = /^(\D*?)(\d[\d\s.  ]*)(,\d+)?(\D*)$/.exec(text);
    if (!m) return;
    const decimals = m[3] ? m[3].length - 1 : 0;
    const target = Number(m[2].replace(/[\s.  ]/g, "") + (m[3] ? "." + m[3].slice(1) : ""));
    if (!Number.isFinite(target) || target === 0) return;
    const fmt = (n: number) => m[1] + n.toLocaleString("fr-BE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + m[4];
    const c = animate(0, target, { duration: 0.9, ease: EASE, onUpdate: (n) => setShown(fmt(n)), onComplete: () => setShown(text) });
    return () => c.stop();
  }, [text, seen, reduce]);
  return <span ref={ref}>{shown}</span>;
}

/** Message de retour (succès / erreur) qui se déplie ; l'erreur secoue légèrement pour attirer l'œil. */
export function Notice({ tone, children }: { tone: "good" | "bad"; children?: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {children ? (
        <motion.p key="message" role={tone === "bad" ? "alert" : "status"}
          initial={{ opacity: 0, height: 0, marginTop: 0 }} animate={{ opacity: 1, height: "auto", marginTop: 12, x: tone === "bad" ? [0, -6, 6, -3, 3, 0] : 0 }} exit={{ opacity: 0, height: 0, marginTop: 0 }}
          transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
          <span className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ${tone === "bad" ? "bg-bad-bg text-bad" : "bg-good-bg text-good"}`}>{children}</span>
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/** Petit indicateur d'attente pour les boutons. */
export function Spinner({ className = "size-4" }: { className?: string }) {
  return <motion.span aria-hidden className={`inline-block rounded-full border-2 border-current border-t-transparent ${className}`} animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.7, ease: "linear" }} />;
}
