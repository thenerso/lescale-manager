"use client";
import { useActionState, useState } from "react";
import { motion, type Variants } from "framer-motion";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { Logo } from "@/components/Logo";
import { EASE, Notice, Spinner } from "@/components/motion";

const group: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } } };
const up: Variants = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } } };

type Field = { name: string; label: string; type?: string; autoComplete?: string };
export function AuthForm({ action, title, subtitle, fields, submit }: { action: (s: unknown, f: FormData) => Promise<{ error?: string } | undefined>; title: string; subtitle: string; fields: Field[]; submit: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  const [visible, setVisible] = useState(false);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-cream dark:border-r dark:border-white/10 dark:bg-white/[0.06] dark:backdrop-blur-2xl lg:flex lg:flex-col lg:justify-between">
        <motion.div aria-hidden className="absolute -right-24 -top-24 size-[28rem] rounded-full border border-cream/10" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: [1, 1.04, 1], rotate: [0, 6, 0] }} transition={{ opacity: { duration: 1.2 }, scale: { duration: 16, repeat: Infinity, ease: "easeInOut" }, rotate: { duration: 16, repeat: Infinity, ease: "easeInOut" } }} />
        <motion.div aria-hidden className="absolute -right-8 top-40 size-[18rem] rounded-full border border-cream/10" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: [1, 1.07, 1], y: [0, -14, 0] }} transition={{ opacity: { duration: 1.2, delay: 0.15 }, scale: { duration: 12, repeat: Infinity, ease: "easeInOut" }, y: { duration: 12, repeat: Infinity, ease: "easeInOut" } }} />
        <motion.div aria-hidden className="absolute -bottom-40 -left-32 size-[30rem] rounded-full bg-[#53758d]/25 blur-3xl" animate={{ x: [0, 40, 0], y: [0, -24, 0] }} transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }} />
        <motion.div className="relative font-display text-2xl" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>L&rsquo;ESCALE</motion.div>
        <motion.div className="relative max-w-md" variants={group} initial="hidden" animate="show">
          <p className="font-display text-5xl leading-[1.05]">
            <motion.span className="block" variants={up}>À chaque escale,</motion.span>
            <motion.em className="block text-[#9fbbd0]" variants={up}>sa saveur.</motion.em>
          </p>
          <motion.p className="mt-6 text-sm text-cream/70" variants={up}>Stocks, fiches techniques, food cost et production — une seule source de vérité pour le food truck.</motion.p>
        </motion.div>
        <motion.div className="relative text-xs text-cream/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.6 }}>Braine-l&rsquo;Alleud · Brabant wallon</motion.div>
      </aside>
      <main className="flex items-center justify-center p-6">
        <form action={run} className="w-full max-w-sm"><motion.div variants={group} initial="hidden" animate="show">
          <motion.div variants={up}><Logo className="mb-10" /></motion.div>
          <motion.h1 variants={up} className="font-display text-3xl">{title}</motion.h1>
          <motion.p variants={up} className="mt-2 text-sm text-ink-2">{subtitle}</motion.p>
          <div className="mt-8 space-y-4">
            {fields.map((f, i) => {
              const secret = f.type === "password";
              return (
                <motion.div key={f.name} variants={up}><label className="label" htmlFor={f.name}>{f.label}</label>
                  <div className="relative">
                    <input id={f.name} name={f.name} type={secret ? (visible ? "text" : "password") : f.type ?? "text"} autoComplete={f.autoComplete} autoFocus={i === 0} required aria-invalid={state?.error ? true : undefined} className={`input input-lg ${secret ? "pr-12" : ""}`} />
                    {secret && (
                      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={visible} className="absolute inset-y-0 right-1 my-auto grid size-10 place-items-center rounded-lg text-ink-3 transition-colors hover:text-ink">
                        {visible ? <EyeOff className="size-[18px]" strokeWidth={1.8} /> : <Eye className="size-[18px]" strokeWidth={1.8} />}
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
          <Notice tone="bad">{state?.error}</Notice>
          <motion.div variants={up}>
            <motion.button whileTap={{ scale: 0.98 }} className="btn btn-primary btn-lg group mt-6 w-full" disabled={pending} aria-busy={pending}>
              {pending ? <><Spinner /> Patientez…</> : <>{submit}<ArrowRight className="size-[18px] transition-transform duration-200 group-hover:translate-x-1" strokeWidth={2} /></>}
            </motion.button>
          </motion.div>
        </motion.div></form>
      </main>
    </div>
  );
}
