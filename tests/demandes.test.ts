import { describe, it, expect } from "vitest";
import { contactParts, daysUntil, isDate, period, safeUrl } from "@/lib/demandes";

describe("demandes de food trucks", () => {
  it("jours restants avant la date limite", () => {
    expect(daysUntil("2026-12-31", "2026-12-08")).toBe(23);
    expect(daysUntil("2026-12-08", "2026-12-08")).toBe(0);
    expect(daysUntil("2026-12-01", "2026-12-08")).toBe(-7);
  });
  it("valide les dates", () => { expect(isDate("2027-02-28")).toBe(true); expect(isDate("28/02/2027")).toBe(false); expect(isDate("2027-13-40")).toBe(false); });
  it("n'accepte que des liens http(s)", () => {
    expect(safeUrl("https://www.exemple.be/appel")).toBe("https://www.exemple.be/appel");
    expect(safeUrl("javascript:alert(1)")).toBeNull(); expect(safeUrl("exemple.be")).toBeNull(); expect(safeUrl(null)).toBeNull();
  });
  it("découpe un contact en liens", () => {
    expect(contactParts("info@exemple.be / 081 12 34 56 / https://www.exemple.be/formulaire/")).toEqual([
      { text: "info@exemple.be", href: "mailto:info@exemple.be" }, { text: "081 12 34 56", href: "tel:081123456" }, { text: "exemple.be/formulaire", href: "https://www.exemple.be/formulaire/" }]);
    expect(contactParts("Service Commerce")).toEqual([{ text: "Service Commerce" }]);
    expect(contactParts(null)).toEqual([]);
  });
  it("affiche une période lisible", () => {
    expect(period("2027-05-14", "2027-05-16")).toBe("14 mai → 16 mai 2027");
    expect(period("2027-05-14", null)).toBe("14 mai 2027");
    expect(period(null, null)).toBeNull();
  });
});
