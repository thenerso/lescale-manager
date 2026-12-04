export type Role = "owner" | "manager" | "staff";
export const PERMISSIONS = {
  "dashboard.view": ["owner", "manager"],
  "finance.view": ["owner"],
  "ingredients.edit": ["owner", "manager"],
  "recipes.edit": ["owner", "manager"],
  "stock.view": ["owner", "manager", "staff"],
  "stock.receive": ["owner", "manager", "staff"],
  "stock.count": ["owner", "manager", "staff"],
  "stock.loss": ["owner", "manager", "staff"],
  "production.view": ["owner", "manager", "staff"],
  "production.produce": ["owner", "manager", "staff"],
  "suppliers.edit": ["owner", "manager"],
  "settings.edit": ["owner"],
  "users.manage": ["owner"],
  "import.run": ["owner"],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;
export const can = (role: Role, p: Permission) => (PERMISSIONS[p] as readonly Role[]).includes(role);
export const ROLE_LABEL: Record<Role, string> = { owner: "Gérant", manager: "Responsable", staff: "Équipier" };
