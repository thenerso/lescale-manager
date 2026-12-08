"use client";
import { useActionState, useEffect, useRef } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Notice, Spinner } from "./motion";

export type ActionResult = { ok?: string; error?: string } | undefined;

/** Formulaire relié à une action serveur : affiche succès/erreur lisibles, se réinitialise après succès. */
export function ActionForm({ action, children, className = "", reset = true, submit, submitClass = "btn btn-primary" }: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>; children?: React.ReactNode; className?: string; reset?: boolean; submit?: string; submitClass?: string;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && reset) ref.current?.reset(); }, [state, reset]);
  return (
    <form ref={ref} action={run} className={className}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      <div className="col-span-full empty:hidden">
        <Notice tone="bad">{state?.error && <><CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />{state.error}</>}</Notice>
        <Notice tone="good">{state?.ok && <><CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />{state.ok}</>}</Notice>
      </div>
      {submit && <button className={`${submitClass} mt-4`} disabled={pending} aria-busy={pending}>{pending ? <><Spinner /> Enregistrement…</> : submit}</button>}
    </form>
  );
}
