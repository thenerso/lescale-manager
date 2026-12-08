import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { opportunities } from "@/db/schema";
import { KINDS, OPEN, PROVINCES, STATUSES, contactParts, daysUntil, frDate, period, safeUrl } from "@/lib/demandes";
import { PageHeader, Stat, Section, Empty, Icon } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { Stagger, StaggerItem } from "@/components/motion";
import { createDemande, updateDemande } from "./actions";

export const metadata = { title: "Demandes de food trucks" };
export const dynamic = "force-dynamic";

type Row = typeof opportunities.$inferSelect;
const chipLink = (on: boolean) => `chip min-h-8 px-3 transition-colors ${on ? "bg-brand text-brand-ink" : "chip-muted hover:text-ink"}`;

function Deadline({ row, today }: { row: Row; today: string }) {
  if (!row.deadline) return null;
  const d = daysUntil(row.deadline, today);
  const cls = d < 0 ? "chip-muted" : d <= 14 ? "chip-bad" : d <= 45 ? "chip-warn" : "chip-muted";
  return <span className={`chip ${cls}`}><Icon name="Hourglass" className="size-3" />{d < 0 ? `clôturé le ${frDate(row.deadline)}` : d === 0 ? "dernier jour pour candidater" : `candidature avant le ${frDate(row.deadline)} · ${d} j`}</span>;
}

export default async function DemandesPage({ searchParams }: { searchParams: Promise<{ type?: string; province?: string; vue?: string }> }) {
  const ctx = await requireCtx("dashboard.view");
  const sp = await searchParams;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  const all = await db.select().from(opportunities).where(eq(opportunities.companyId, ctx.companyId))
    .orderBy(sql`${opportunities.deadline} asc nulls last, ${opportunities.startsOn} asc nulls last, ${opportunities.title}`);

  const vue = sp.vue === "toutes" || sp.vue === "suivies" ? sp.vue : "ouvertes";
  const type = sp.type && KINDS[sp.type] ? sp.type : "";
  const province = sp.province && PROVINCES.includes(sp.province) ? sp.province : "";
  const expired = (r: Row) => { const end = r.endsOn ?? r.startsOn; return (end ? end < today : false) || (!end && r.deadline ? r.deadline < today : false); };
  const rows = all.filter((r) => (vue === "toutes" ? true : vue === "suivies" ? ["candidature", "acceptee"].includes(r.status) : OPEN.includes(r.status) && !expired(r))
    && (!type || r.kind === type) && (!province || r.province === province || r.province === "Toute la Wallonie"));
  const href = (o: { type?: string; province?: string; vue?: string }) => {
    const q = new URLSearchParams();
    const v = { type, province, vue, ...o };
    if (v.type) q.set("type", v.type); if (v.province) q.set("province", v.province); if (v.vue && v.vue !== "ouvertes") q.set("vue", v.vue);
    const s = q.toString(); return s ? `/demandes?${s}` : "/demandes";
  };
  const open = all.filter((r) => OPEN.includes(r.status) && !expired(r));
  const soon = open.filter((r) => r.deadline && daysUntil(r.deadline, today) >= 0 && daysUntil(r.deadline, today) <= 30);
  const lastScan = all.filter((r) => r.origin === "recherche").reduce<Date | null>((a, r) => (!a || r.checkedAt > a ? r.checkedAt : a), null);
  const provinces = PROVINCES.filter((p) => p !== "Toute la Wallonie" && all.some((r) => r.province === p));

  return (<>
    <PageHeader eyebrow="Pilotage" title="Demandes de food trucks"
      subtitle={<>Appels à food trucks repérés sur Internet en Wallonie : événements, emplacements communaux et plateformes de réservation.{lastScan && <> Dernière recherche : {lastScan.toLocaleDateString("fr-BE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Brussels" })}.</>} Chaque fiche renvoie à sa source : vérifiez toujours les dates et conditions auprès de l&rsquo;organisateur avant de vous engager.</>}
      actions={<a href="#ajouter" className="btn btn-ghost"><Icon name="Plus" className="size-4" />Ajouter une demande</a>} />

    <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="À traiter" value={open.filter((r) => r.status !== "candidature").length} hint="nouvelles ou à contacter" icon="Inbox" featured />
      <Stat label="Échéance sous 30 jours" value={soon.length} hint={soon[0] ? `prochaine : ${frDate(soon[0].deadline, false)}` : "aucune date limite proche"} icon="Hourglass" tone={soon.length ? "warn" : undefined} />
      <Stat label="Candidatures envoyées" value={all.filter((r) => r.status === "candidature").length} hint="en attente de réponse" icon="Send" />
      <Stat label="Acceptées" value={all.filter((r) => r.status === "acceptee").length} hint={`sur ${all.length} fiche(s)`} icon="CircleCheck" tone="good" />
    </Stagger>

    <nav aria-label="Filtres" className="no-print mt-6 flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {([["ouvertes", "À traiter"], ["suivies", "Candidatures et acceptées"], ["toutes", "Toutes"]] as const).map(([k, l]) => <Link key={k} href={href({ vue: k })} className={chipLink(vue === k)} aria-current={vue === k ? "true" : undefined}>{l}</Link>)}
        <span aria-hidden className="mx-1 h-5 w-px bg-line" />
        <Link href={href({ type: "" })} className={chipLink(!type)}>Tous les types</Link>
        {Object.entries(KINDS).filter(([k]) => all.some((r) => r.kind === k)).map(([k, v]) => <Link key={k} href={href({ type: k })} className={chipLink(type === k)}><Icon name={v.icon} className="size-3" />{v.label}</Link>)}
      </div>
      {provinces.length > 1 && <div className="flex flex-wrap items-center gap-2">
        <Link href={href({ province: "" })} className={chipLink(!province)}>Toute la Wallonie</Link>
        {provinces.map((p) => <Link key={p} href={href({ province: p })} className={chipLink(province === p)}>{p}</Link>)}
      </div>}
    </nav>

    {rows.length ? (
      <Stagger className="mt-5 grid gap-4 xl:grid-cols-2">
        {rows.map((r) => { const k = KINDS[r.kind] ?? KINDS.evenement; const st = STATUSES[r.status] ?? STATUSES.nouvelle; const src = safeUrl(r.sourceUrl); const when = period(r.startsOn, r.endsOn); const contacts = contactParts(r.contact); return (
          <StaggerItem key={r.id} className="h-full">
            <article className={`card flex h-full flex-col p-5 ${expired(r) ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="chip chip-muted"><Icon name={k.icon} className="size-3" />{k.label}</span>
                <span className={`chip ${st.chip}`}>{st.label}</span>
                <Deadline row={r} today={today} />
                {expired(r) && <span className="chip chip-muted">passé</span>}
              </div>
              <h2 className="mt-3 font-display text-xl leading-snug">{r.title}</h2>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
                {(r.city || r.province) && <span className="inline-flex items-center gap-1.5"><Icon name="MapPin" className="size-3.5 text-ink-3" />{[r.city, r.province !== r.city ? r.province : null].filter(Boolean).join(" · ")}</span>}
                {when && <span className="inline-flex items-center gap-1.5"><Icon name="CalendarDays" className="size-3.5 text-ink-3" />{when}</span>}
                {r.organizer && <span className="inline-flex items-center gap-1.5"><Icon name="Building2" className="size-3.5 text-ink-3" />{r.organizer}</span>}
              </div>
              {r.details && <p className="mt-3 whitespace-pre-line text-sm">{r.details}</p>}
              {r.conditions && <div className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm"><span className="font-semibold">Conditions : </span>{r.conditions}</div>}
              {contacts.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"><span className="font-semibold">Contact :</span>{contacts.map((c, i) => c.href
                ? <a key={i} href={c.href} {...(c.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="break-all text-accent hover:underline">{c.text}</a> : <span key={i}>{c.text}</span>)}</div>}
              <div className="mt-3 text-xs text-ink-3">
                {src ? <a href={src} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline"><Icon name="ExternalLink" className="size-3.5" />Voir l&rsquo;annonce{r.sourceName ? ` · ${r.sourceName}` : ""}</a> : <span>Saisie manuelle</span>}
                <span> · {r.origin === "manuel" ? "ajoutée" : "vérifiée"} le {(r.origin === "manuel" ? r.foundAt : r.checkedAt).toLocaleDateString("fr-BE", { timeZone: "Europe/Brussels" })}</span>
              </div>
              <div className="no-print mt-auto pt-4"><ActionForm action={updateDemande.bind(null, r.id)} reset={false} className="border-t border-line pt-4 [&>button]:mt-3" submit="Enregistrer le suivi" submitClass="btn btn-ghost">
                <div className="grid gap-3 sm:grid-cols-[11rem_1fr]">
                  <div><label className="label" htmlFor={`s-${r.id}`}>Suivi</label><select id={`s-${r.id}`} name="status" defaultValue={r.status} className="select">{Object.entries(STATUSES).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}</select></div>
                  <div><label className="label" htmlFor={`n-${r.id}`}>Mes notes</label><input id={`n-${r.id}`} name="notes" defaultValue={r.notes ?? ""} maxLength={2000} placeholder="Personne contactée, prix proposé…" className="input" /></div>
                </div>
              </ActionForm></div>
            </article>
          </StaggerItem>); })}
      </Stagger>
    ) : (
      <div className="mt-5"><Empty title={all.length ? "Aucune demande dans cette vue" : "Aucune demande enregistrée"} icon="Megaphone" action={all.length ? <Link href="/demandes?vue=toutes" className="btn btn-ghost">Tout afficher</Link> : undefined}>
        {all.length ? "Changez de filtre pour voir les autres fiches." : "Les résultats de la prochaine recherche sur Internet apparaîtront ici. Vous pouvez aussi ajouter une demande reçue par téléphone ou par message."}</Empty></div>
    )}

    <div id="ajouter" className="mt-8 scroll-mt-24">
      <Section title="Ajouter une demande">
        <ActionForm action={createDemande} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3" submit="Ajouter la demande" submitClass="btn btn-primary">
          <div className="sm:col-span-2"><label className="label" htmlFor="d-title">Titre</label><input id="d-title" name="title" required maxLength={200} placeholder="Marché de Noël de …" className="input" /></div>
          <div><label className="label" htmlFor="d-kind">Type</label><select id="d-kind" name="kind" defaultValue="prive" className="select">{Object.entries(KINDS).map(([v, k]) => <option key={v} value={v}>{k.label}</option>)}</select></div>
          <div><label className="label" htmlFor="d-org">Organisateur</label><input id="d-org" name="organizer" maxLength={200} className="input" /></div>
          <div><label className="label" htmlFor="d-city">Commune</label><input id="d-city" name="city" maxLength={120} className="input" /></div>
          <div><label className="label" htmlFor="d-prov">Province</label><select id="d-prov" name="province" defaultValue="" className="select"><option value="">Non précisée</option>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></div>
          <div><label className="label" htmlFor="d-start">Début</label><input id="d-start" name="startsOn" type="date" className="input" /></div>
          <div><label className="label" htmlFor="d-end">Fin</label><input id="d-end" name="endsOn" type="date" className="input" /></div>
          <div><label className="label" htmlFor="d-dead">Date limite de candidature</label><input id="d-dead" name="deadline" type="date" className="input" /></div>
          <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor="d-det">Détails</label><textarea id="d-det" name="details" rows={3} maxLength={2000} className="textarea" /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="d-cond">Conditions (prix de l&rsquo;emplacement, électricité…)</label><input id="d-cond" name="conditions" maxLength={2000} className="input" /></div>
          <div><label className="label" htmlFor="d-contact">Contact</label><input id="d-contact" name="contact" maxLength={300} placeholder="email ou téléphone" className="input" /></div>
          <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor="d-url">Lien de l&rsquo;annonce</label><input id="d-url" name="sourceUrl" type="url" placeholder="https://…" className="input" /></div>
        </ActionForm>
      </Section>
    </div>
  </>);
}
