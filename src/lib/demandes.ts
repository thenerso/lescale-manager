/** Libellés et règles communes des demandes de food trucks (page, actions, script d'import). */
export const KINDS: Record<string, { label: string; icon: string }> = {
  evenement: { label: "Événement", icon: "PartyPopper" },
  emplacement: { label: "Emplacement", icon: "MapPin" },
  marche: { label: "Marché", icon: "Store" },
  plateforme: { label: "Plateforme", icon: "Globe" },
  prive: { label: "Demande privée", icon: "Handshake" },
};
export const STATUSES: Record<string, { label: string; chip: string }> = {
  nouvelle: { label: "Nouvelle", chip: "chip-warn" },
  a_contacter: { label: "À contacter", chip: "chip-muted" },
  candidature: { label: "Candidature envoyée", chip: "chip-muted" },
  acceptee: { label: "Acceptée", chip: "chip-good" },
  refusee: { label: "Refusée", chip: "chip-bad" },
  ecartee: { label: "Écartée", chip: "chip-muted" },
};
/** Statuts qui demandent encore une action de votre part. */
export const OPEN = ["nouvelle", "a_contacter", "candidature"];
export const PROVINCES = ["Brabant wallon", "Hainaut", "Liège", "Luxembourg", "Namur", "Toute la Wallonie"];

export const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v + "T00:00:00Z").getTime());
/** Seuls les liens http(s) sont affichés comme liens cliquables. */
export const safeUrl = (v: string | null | undefined) => (v && /^https?:\/\/[^\s]+$/i.test(v.trim()) ? v.trim() : null);

/** Jours restants avant une date (négatif = dépassée), en jours civils. */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
}

export function frDate(v: string | null, withYear = true) {
  if (!v) return null;
  return new Date(v + "T12:00:00Z").toLocaleDateString("fr-BE", { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}
export function period(a: string | null, b: string | null) {
  if (!a) return null;
  if (!b || b === a) return frDate(a);
  return `${frDate(a, a.slice(0, 4) !== b.slice(0, 4))} → ${frDate(b)}`;
}

/** Découpe un contact libre (« info@x.be / 081 12 34 56 / https://… ») en éléments cliquables. */
export function contactParts(v: string | null): { text: string; href?: string }[] {
  if (!v) return [];
  return v.split(/\s+[\/|;]\s+|\s*[;|]\s*|\s+—\s+|,\s+/).map((t) => t.trim()).filter(Boolean).map((text) => {
    const mail = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.exec(text);
    if (mail) return { text, href: `mailto:${text}` };
    const url = safeUrl(text);
    if (url) return { text: text.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), href: url };
    const tel = /^(?:t[ée]l\.?\s*:?\s*)?(\+?[\d\s./()-]{8,})$/i.exec(text);
    if (tel) return { text, href: `tel:${tel[1].replace(/[^\d+]/g, "")}` };
    return { text };
  });
}
