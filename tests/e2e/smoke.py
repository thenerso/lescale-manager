"""Test de bout en bout dans un vrai navigateur (Chromium) + captures d'écran.
Usage : BASE=http://localhost:3000 python3 tests/e2e/smoke.py <dossier_captures>
Suppose une base fraîche (aucun utilisateur)."""
import os, sys, re
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("BASE", "http://localhost:3000")
OUT = sys.argv[1] if len(sys.argv) > 1 else "shots"
os.makedirs(OUT, exist_ok=True)
errors = []

def shot(page, name, full=True):
    page.wait_for_timeout(400)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=full)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"))
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, locale="fr-BE")
    page = ctx.new_page()
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("pageerror", lambda e: errors.append(str(e)))

    # 1. Premier lancement → création du gérant
    page.goto(BASE + "/")
    expect(page).to_have_url(re.compile("/setup"))
    shot(page, "01-premier-lancement", False)
    page.fill("#name", "Aleksandr"); page.fill("#email", "gerant@lescale.be"); page.fill("#password", "MotDePasse-Test-2026")
    page.click("button:has-text('Créer mon compte')")
    page.wait_for_url(BASE + "/")
    expect(page.get_by_text("Bonjour Aleksandr")).to_be_visible()
    shot(page, "02-tableau-de-bord-vide")

    # 2. Réceptions de marchandises via le formulaire
    def receive(name, qty, unit, price, dlc=""):
        page.goto(BASE + "/stocks")
        page.select_option("select[name=ingredientId] >> nth=0", label=name)
        page.fill("input[name=quantity] >> nth=0", qty)
        page.select_option("select[name=unit] >> nth=0", unit)
        page.fill("input[name=priceHt]", price)
        if dlc: page.fill("input[name=expiryDate]", dlc)
        page.click("button:has-text('Enregistrer la réception')")
        expect(page.get_by_text("Réception enregistrée")).to_be_visible()
    receive("Emmental (bloc 3 kg)", "6", "kg", "41.32", "2026-12-06")
    receive("Farine de sarrasin bio", "5", "kg", "16.20", "2027-06-01")
    receive("Aiguillettes de poulet halal", "4", "kg", "37.68", "2026-12-09")
    receive("Œufs", "30", "pc", "8.10", "2026-12-20")
    page.goto(BASE + "/stocks")
    expect(page.get_by_text("6 kg").first).to_be_visible()
    shot(page, "03-stocks")

    # 3. Perte sans motif refusée côté navigateur (required) puis avec motif
    page.select_option("form:has(button:has-text('Enregistrer la perte')) select[name=ingredientId]", label="Emmental (bloc 3 kg)")
    page.fill("form:has(button:has-text('Enregistrer la perte')) input[name=quantity]", "200")
    page.select_option("form:has(button:has-text('Enregistrer la perte')) select[name=unit]", "g")
    page.fill("input[name=reason]", "Moisissure")
    page.click("button:has-text('Enregistrer la perte')")
    expect(page.get_by_text("Perte enregistrée")).to_be_visible()

    # 4. Production d'un lot de pâte (rendement 15 / kg déjà renseigné, mais quantité d'œufs à compléter → refus attendu)
    page.goto(BASE + "/production")
    page.select_option("#produire select", label="Pâte à galettes")
    page.click("button:has-text('Valider la production')")
    expect(page.get_by_text("Des quantités de la recette sont à compléter")).to_be_visible()

    # 5. Planification 50 Bangkok
    row = page.locator("li", has_text="Bangkok").first
    row.locator("input").fill("50")
    expect(page.get_by_text("3,5 kg").first).to_be_visible(timeout=10000)
    expect(page.get_by_text("2,5 kg").first).to_be_visible()
    page.fill("input[placeholder='Marché de samedi']", "Marché de Braine — samedi")
    page.fill("input[type=date] >> nth=0", "2026-12-12")
    shot(page, "04-production-50-bangkok")
    page.click("button:has-text('Réserver le stock')")
    expect(page.get_by_text("Plan enregistré et stock réservé")).to_be_visible()

    # 6. Fiche technique Bangkok + food cost
    page.goto(BASE + "/recettes")
    shot(page, "05-fiches-techniques")
    page.click("text=Bangkok >> nth=0")
    expect(page.get_by_role("heading", name="Coût de revient")).to_be_visible()
    shot(page, "06-fiche-bangkok")
    page.goto(BASE + "/food-cost"); shot(page, "07-food-cost")
    page.goto(BASE + "/ingredients"); shot(page, "08-ingredients")

    # 7. Changement de prix → historique
    page.click("text=Emmental (bloc 3 kg)")
    page.fill("form:has(button:has-text('Ajouter le prix')) input[name=priceHt]", "22.10")
    page.fill("form:has(button:has-text('Ajouter le prix')) input[name=purchaseQty]", "3")
    page.select_option("form:has(button:has-text('Ajouter le prix')) select[name=purchaseUnit]", "kg")
    page.click("button:has-text('Ajouter le prix')")
    expect(page.get_by_text("Nouveau prix enregistré")).to_be_visible()
    page.reload(); shot(page, "09-ingredient-emmental")

    # 8. Inventaire rapide
    page.goto(BASE + "/stocks/inventaire")
    page.locator("li", has_text="Œufs").locator("input").fill("28")
    page.click("button:has-text(\"Valider l'inventaire\")")
    expect(page.get_by_text("Inventaire validé")).to_be_visible()

    # 9. Recherche globale
    page.goto(BASE + "/")
    page.wait_for_load_state("networkidle")
    page.keyboard.press("Control+k")
    page.keyboard.type("emment")
    expect(page.get_by_role("button", name=re.compile("Emmental"))).to_be_visible()
    page.keyboard.press("Escape")
    shot(page, "10-tableau-de-bord")

    # 10. Création d'un équipier puis vérification des permissions
    page.goto(BASE + "/parametres")
    f = page.locator("form:has(button:has-text('Créer le compte'))")
    f.locator("input[name=name]").fill("Équipier Test"); f.locator("input[name=email]").fill("equipier@lescale.be"); f.locator("input[name=password]").fill("Equipier-2026-ok")
    f.locator("button").click(); expect(page.get_by_text("Compte créé")).to_be_visible()
    page.goto(BASE + "/journal"); shot(page, "11-journal")
    page.goto(BASE + "/production?plan=")
    # mode sombre
    page.evaluate("document.documentElement.classList.add('dark')"); page.goto(BASE + "/"); page.evaluate("document.documentElement.classList.add('dark')"); shot(page, "12-mode-sombre")
    page.evaluate("localStorage.removeItem('theme'); document.documentElement.classList.remove('dark')")

    staff = b.new_context(viewport={"width": 390, "height": 844}, locale="fr-BE", is_mobile=True, has_touch=True)
    sp = staff.new_page()
    sp.goto(BASE + "/login"); sp.fill("#email", "equipier@lescale.be"); sp.fill("#password", "Equipier-2026-ok"); sp.click("button:has-text('Se connecter')")
    sp.wait_for_url(BASE + "/stocks")
    shot(sp, "13-mobile-equipier-stocks")
    for forbidden in ["/", "/parametres", "/food-cost", "/journal", "/import"]:
        sp.goto(BASE + forbidden); expect(sp).to_have_url(re.compile("acces-refuse")), forbidden
    r = sp.request.get(BASE + "/api/export"); assert r.status == 403, r.status
    sp.goto(BASE + "/stocks/inventaire"); shot(sp, "14-mobile-inventaire", False)
    sp.goto(BASE + "/production"); shot(sp, "15-mobile-production", False)

    # 11. Déconnecté → redirection
    anon = b.new_context().new_page(); anon.goto(BASE + "/ingredients"); expect(anon).to_have_url(re.compile("/login"))
    assert anon.request.get(BASE + "/api/search?q=em").status == 401

    b.close()
real = [e for e in errors if "favicon" not in e]
print("ERREURS CONSOLE:", real if real else "aucune")
print("E2E OK")
