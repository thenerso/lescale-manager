"use client";
import { useActionState, useEffect, useRef } from "react";

export type ActionResult = { ok?: string; error?: string } | undefined;

/** Formulaire relié à une action serveur : affiche succès/erreur lisibles, se réinitialise après succès. */
export function ActionForm({ action, children, className = "", reset = true, submit, submitClass = "btn btn-primary" }: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>; children: React.ReactNode; className?: string; reset?: boolean; submit?: string; submitClass?: string;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && reset) ref.current?.reset(); }, [state, reset]);
  return (
    <form ref={ref} action={run} className={className}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      {state?.error && <p role="alert" className="mt-3 rounded-xl bg-bad-bg px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state?.ok && <p role="status" className="mt-3 rounded-xl bg-good-bg px-3 py-2 text-sm text-good">{state.ok}</p>}
      {submit && <button className={`${submitClass} mt-4`} disabled={pending}>{pending ? "Enregistrement…" : submit}</button>}
    </form>
  );
}
