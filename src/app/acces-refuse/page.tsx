import Link from "next/link";
export default function Denied() {
  return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="font-display text-3xl">Accès réservé</h1><p className="mt-2 text-ink-2">Votre rôle ne permet pas d&rsquo;ouvrir cette page.</p><Link href="/stocks" className="btn btn-primary mt-6">Retour aux stocks</Link></div></div>;
}
