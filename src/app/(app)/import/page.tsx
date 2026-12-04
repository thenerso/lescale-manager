import { desc } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { importRuns } from "@/db/schema";
import { PageHeader, Section } from "@/components/ui";
import { Importer } from "@/components/Importer";

export const metadata = { title: "Import de données" };
export default async function ImportPage() {
  await requireCtx("import.run");
  const runs = await db.select().from(importRuns).orderBy(desc(importRuns.createdAt)).limit(10);
  return (<>
    <PageHeader eyebrow="Migration" title="Import de données" subtitle="Reprenez les ingrédients de l'ancien Google Sheets ou des anciens outils. Analyse à blanc d'abord ; aucune donnée existante n'est supprimée ni écrasée — les doublons sont détectés et un nouveau prix rejoint l'historique."
      actions={<a href="/api/export" className="btn btn-ghost">Sauvegarde complète (JSON)</a>} />
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr] [&>*]:min-w-0">
      <Importer />
      <Section title="Rapports d'import">{runs.length ? <ul className="divide-y divide-line-2 text-sm">{runs.map((r) => { const rep = r.report as { created: number; priced: number; ignored: number; errors: unknown[] }; return <li key={r.id} className="px-5 py-3"><div className="font-medium">{r.fileName}</div><div className="text-ink-3">{r.createdAt.toLocaleString("fr-BE")} · {rep.created} créés · {rep.priced} prix · {rep.ignored} ignorés · {rep.errors.length} erreurs</div></li>; })}</ul> : <p className="p-5 text-sm text-ink-3">Aucun import pour l&rsquo;instant. Téléchargez d&rsquo;abord une sauvegarde complète par précaution.</p>}</Section>
    </div>
  </>);
}
