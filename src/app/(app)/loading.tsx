/** Squelette affiché pendant le chargement d'une page : retour immédiat au clic. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Chargement">
      <div className="mb-8">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton mt-3 h-10 w-72 max-w-full" />
        <div className="skeleton mt-4 h-4 w-[28rem] max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28 rounded-[22px]" />)}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="skeleton h-80 rounded-[18px]" />
        <div className="skeleton h-80 rounded-[18px]" />
      </div>
    </div>
  );
}
