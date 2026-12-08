"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from "framer-motion";

/** Fond d'ambiance vivant : trois halos (couleurs `--glow-*`) qui dérivent très lentement derrière le verre. */
export function Ambience() {
  const drift = (d: number) => ({ duration: d, repeat: Infinity, ease: "easeInOut" as const });
  const halo = (v: string) => ({ background: `radial-gradient(closest-side, var(${v}), transparent)` });
  return (
    <div aria-hidden className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <motion.div className="absolute -right-[18rem] -top-[20rem] h-[52rem] w-[72rem] rounded-full" style={halo("--glow-1")} animate={{ x: [0, -90, 0], y: [0, 60, 0], scale: [1, 1.12, 1] }} transition={drift(26)} />
      <motion.div className="absolute -left-[22rem] top-[18%] h-[50rem] w-[60rem] rounded-full" style={halo("--glow-2")} animate={{ x: [0, 80, 0], y: [0, -70, 0], scale: [1, 1.15, 1] }} transition={drift(32)} />
      <motion.div className="absolute -bottom-[24rem] left-[30%] h-[50rem] w-[70rem] rounded-full" style={halo("--glow-3")} animate={{ x: [0, -70, 0], y: [0, -50, 0], scale: [1.05, 1, 1.05] }} transition={drift(38)} />
    </div>
  );
}

/** Fine barre de progression de lecture, en haut de la fenêtre. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 32, restDelta: 0.001 });
  return <motion.div aria-hidden className="no-print fixed inset-x-0 top-0 z-40 h-[2px] origin-left bg-accent" style={{ scaleX }} />;
}

/** Reflet qui suit le pointeur sur les cartes : un seul écouteur pour toute la page, lu par `.card:hover` en CSS. */
export function Spotlight() {
  useEffect(() => {
    if (!matchMedia("(hover: hover)").matches) return;
    const onMove = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest?.<HTMLElement>(".card");
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--sx", `${e.clientX - r.left}px`);
      card.style.setProperty("--sy", `${e.clientY - r.top}px`);
    };
    addEventListener("pointermove", onMove, { passive: true });
    return () => removeEventListener("pointermove", onMove);
  }, []);
  return null;
}

/* ── Effet hiver ─────────────────────────────────────────────────────────── */
const KEY = "neige";
const subscribe = (cb: () => void) => { addEventListener(KEY, cb); addEventListener("storage", cb); return () => { removeEventListener(KEY, cb); removeEventListener("storage", cb); }; };
const read = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };

/** État de la neige (activée par défaut, choix mémorisé sur l'appareil). */
export function useSnow(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);
  const toggle = () => { try { localStorage.setItem(KEY, on ? "off" : "on"); } catch {} dispatchEvent(new Event(KEY)); };
  return [on, toggle];
}

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; a: number };

/** Chute de neige légère, dessinée sur un canevas qui ne capte aucun clic. Coupée si le système demande de réduire les animations. */
export function Snow() {
  const [on] = useSnow();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const show = on && !reduce;

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!show || !canvas || !g) return;
    let w = 0, h = 0, raf = 0, last = performance.now(), flakes: Flake[] = [];
    const make = (top = false): Flake => {
      const depth = Math.random();
      return { x: Math.random() * w, y: top ? -8 : Math.random() * h, r: 0.8 + depth * 2.4, vy: 18 + depth * 46, sway: 8 + Math.random() * 22, phase: Math.random() * Math.PI * 2, a: 0.35 + depth * 0.5 };
    };
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth; h = innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(130, Math.max(36, (w * h) / 14000)));
      flakes = Array.from({ length: n }, () => make());
    };
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // Flocons blancs sur fond sombre, bleu-gris sur fond clair (sinon invisibles).
      const rgb = document.documentElement.classList.contains("dark") ? "255,255,255" : "83,117,141";
      g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.vy * dt; f.phase += dt * 0.9;
        const x = f.x + Math.sin(f.phase) * f.sway;
        if (f.y > h + 8) Object.assign(f, make(true));
        g.beginPath(); g.fillStyle = `rgba(${rgb},${f.a})`; g.arc(x, f.y, f.r, 0, Math.PI * 2); g.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    resize();
    addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); };
  }, [show]);

  return (
    <AnimatePresence>
      {show && <motion.canvas key="neige" ref={ref} aria-hidden className="no-print pointer-events-none fixed inset-0 z-40 h-full w-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }} />}
    </AnimatePresence>
  );
}
