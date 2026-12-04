"use client";
import { useActionState } from "react";
import { Logo } from "@/components/Logo";

type Field = { name: string; label: string; type?: string; autoComplete?: string };
export function AuthForm({ action, title, subtitle, fields, submit }: { action: (s: unknown, f: FormData) => Promise<{ error?: string } | undefined>; title: string; subtitle: string; fields: Field[]; submit: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-cream lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 size-[28rem] rounded-full border border-cream/10" />
        <div className="absolute -right-8 top-40 size-[18rem] rounded-full border border-cream/10" />
        <div className="relative font-display text-2xl">L&rsquo;ESCALE</div>
        <div className="relative max-w-md">
          <p className="font-display text-5xl leading-[1.05]">À chaque escale,<br /><em className="text-[#9fbbd0]">sa saveur.</em></p>
          <p className="mt-6 text-sm text-cream/70">Stocks, fiches techniques, food cost et production — une seule source de vérité pour le food truck.</p>
        </div>
        <div className="relative text-xs text-cream/50">Braine-l&rsquo;Alleud · Brabant wallon</div>
      </aside>
      <main className="flex items-center justify-center p-6">
        <form action={run} className="w-full max-w-sm rise">
          <Logo className="mb-10" />
          <h1 className="font-display text-3xl">{title}</h1>
          <p className="mt-2 text-sm text-ink-2">{subtitle}</p>
          <div className="mt-8 space-y-4">
            {fields.map((f) => (
              <div key={f.name}><label className="label" htmlFor={f.name}>{f.label}</label>
                <input id={f.name} name={f.name} type={f.type ?? "text"} autoComplete={f.autoComplete} required className="input" /></div>
            ))}
          </div>
          {state?.error && <p role="alert" className="mt-4 rounded-xl bg-bad-bg px-3 py-2 text-sm text-bad">{state.error}</p>}
          <button className="btn btn-primary btn-lg mt-6 w-full" disabled={pending}>{pending ? "Patientez…" : submit}</button>
        </form>
      </main>
    </div>
  );
}
