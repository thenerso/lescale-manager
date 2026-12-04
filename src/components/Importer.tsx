"use client";
import { useState, useTransition } from "react";
import { Upload } from "lucide-react";
import { analyzeAction, applyAction } from "@/app/(app)/import/actions";
import type { ImportLine } from "@/server/importer";

const TONE: Record<ImportLine["status"], string> = { nouveau: "chip-good", doublon: "chip-muted", doublon_prix: "chip-warn", erreur: "chip-bad" };
export function Importer() {
  const [csv, setCsv] = useState(""); const [file, setFile] = useState("");
  const [lines, setLines] = useState<ImportLine[]>(); const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const [pending, start] = useTransition();
  const onFile = async (f?: File) => {
    if (!f) return; setMsg(undefined); setLines(undefined);
    if (/\.xlsx?$/i.test(f.name)) { setMsg({ error: "Fichier Excel : dans Excel ou Google Sheets, faites Fichier › Télécharger › CSV, puis importez ce CSV." }); return; }
    const text = await f.text(); setCsv(text); setFile(f.name);
    start(async () => { const r = await analyzeAction(text); if (r.error) setMsg({ error: r.error }); else setLines(r.lines); });
  };
  const count = (s: ImportLine["status"]) => lines?.filter((l) => l.status === s).length ?? 0;
  return (
    <div className="space-y-6">
      <label className="card flex cursor-pointer flex-col items-center justify-center gap-3 border-dashed p-10 text-center hover:bg-surface-2">
        <Upload className="size-8 text-accent" strokeWidth={1.5} /><div className="font-display text-lg">{file || "Choisir un fichier CSV"}</div>
        <div className="text-sm text-ink-3">Colonnes reconnues : nom, catégorie, prix_ht, quantite_achat, unite_achat, tva, fournisseur, allergènes, stock_min</div>
        <input type="file" accept=".csv,.txt,.xlsx,.xls" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {msg?.error && <p className="rounded-xl bg-bad-bg px-3 py-2 text-sm text-bad">{msg.error}</p>}
      {msg?.ok && <p className="rounded-xl bg-good-bg px-3 py-2 text-sm text-good">{msg.ok}</p>}
      {lines && <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-4"><span className="font-display text-lg">Analyse à blanc</span>
          <span className="chip chip-good">{count("nouveau")} nouveaux</span><span className="chip chip-warn">{count("doublon_prix")} nouveaux prix</span><span className="chip chip-muted">{count("doublon")} ignorés</span><span className="chip chip-bad">{count("erreur")} erreurs</span>
          <button disabled={pending || !(count("nouveau") + count("doublon_prix"))} onClick={() => start(async () => { const r = await applyAction(csv, file); if (r.error) setMsg({ error: r.error }); else { setMsg({ ok: `Import terminé : ${r.report!.created} créé(s), ${r.report!.priced} prix ajouté(s), ${r.report!.ignored} ignoré(s), ${r.report!.errors.length} erreur(s). Rapport enregistré dans le journal.` }); setLines(undefined); } })} className="btn btn-primary ml-auto">Confirmer l&rsquo;import</button></div>
        <div className="max-h-[60vh] overflow-auto"><table className="table"><thead><tr><th>Ligne</th><th>Nom</th><th>Statut</th><th>Détail</th></tr></thead>
          <tbody>{lines.map((l) => <tr key={l.line}><td className="num text-ink-3">{l.line}</td><td className="font-medium">{l.name || "—"}</td><td><span className={`chip ${TONE[l.status]}`}>{l.status.replace("_", " + ")}</span></td><td className="text-ink-2">{l.message}</td></tr>)}</tbody></table></div>
      </div>}
    </div>
  );
}
