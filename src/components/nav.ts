import type { Permission } from "@/lib/permissions";
export type NavItem = { href: string; label: string; icon: string; perm: Permission; mobile?: boolean };
export const NAV: { section: string; items: NavItem[] }[] = [
  { section: "Pilotage", items: [{ href: "/", label: "Tableau de bord", icon: "LayoutDashboard", perm: "dashboard.view", mobile: true },
    { href: "/encaissements", label: "Encaissements", icon: "CreditCard", perm: "dashboard.view" },
    { href: "/demandes", label: "Demandes", icon: "Megaphone", perm: "dashboard.view" },
  ] },
  { section: "Cuisine", items: [
    { href: "/stocks", label: "Stocks", icon: "Boxes", perm: "stock.view", mobile: true },
    { href: "/production", label: "Production", icon: "ChefHat", perm: "production.view", mobile: true },
    { href: "/recettes", label: "Fiches techniques", icon: "BookOpen", perm: "recipes.edit", mobile: true },
    { href: "/food-cost", label: "Food cost", icon: "Calculator", perm: "recipes.edit" },
    { href: "/ingredients", label: "Ingrédients", icon: "Wheat", perm: "ingredients.edit" },
    { href: "/fournisseurs", label: "Fournisseurs", icon: "Truck", perm: "suppliers.edit" },
  ] },
  { section: "Administration", items: [
    { href: "/import", label: "Import de données", icon: "Upload", perm: "import.run" },
    { href: "/journal", label: "Journal d'audit", icon: "History", perm: "settings.edit" },
    { href: "/parametres", label: "Paramètres", icon: "Settings", perm: "settings.edit" },
  ] },
];
