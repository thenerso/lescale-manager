/**
 * Schéma PostgreSQL — L'ESCALE MANAGER
 *
 * Principes :
 *  - Montants et quantités en `numeric` (jamais de float) → manipulés avec decimal.js.
 *  - Le stock n'est JAMAIS stocké comme un nombre modifiable : il est la somme des
 *    mouvements (`stock_movements`). Chaque mouvement porte un `client_id` unique
 *    pour rendre la synchronisation idempotente (pas de doublon).
 *  - Les ventes et productions enregistrent un instantané de coût : modifier un prix
 *    ou une recette ne change jamais les marges historiques.
 *  - Multi-établissements dès le départ (`establishment_id`).
 */
import {
  pgTable, pgEnum, uuid, text, timestamp, numeric, integer, boolean, jsonb, date,
  uniqueIndex, index,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const qty = (name: string) => numeric(name, { precision: 14, scale: 4 });
const money = (name: string) => numeric(name, { precision: 14, scale: 4 });

export const roleEnum = pgEnum("role", ["owner", "manager", "staff"]);
export const unitEnum = pgEnum("base_unit", ["g", "ml", "pc"]);
export const recipeKindEnum = pgEnum("recipe_kind", ["product", "preparation"]);
export const productCategoryEnum = pgEnum("product_category", ["salee", "sucree", "boisson", "supplement", "menu", "autre"]);
export const movementTypeEnum = pgEnum("movement_type", [
  "reception", "production_in", "production_out", "sale", "sale_cancel",
  "loss", "inventory_adjust", "transfer_out", "transfer_in", "correction",
]);
export const reservationStatusEnum = pgEnum("reservation_status", ["active", "released", "consumed"]);
export const vatRegimeEnum = pgEnum("vat_regime", ["assujetti", "franchise"]);

/* ---------- Organisation ---------- */
export const companies = pgTable("companies", {
  id: id(),
  name: text("name").notNull(),
  slogan: text("slogan"),
  email: text("email"),
  phone: text("phone"),
  website: text("website"),
  instagram: text("instagram"),
  address: text("address"),
  vatNumber: text("vat_number"),
  createdAt: createdAt(),
});

export const establishments = pgTable("establishments", {
  id: id(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("food_truck"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

/** Paramètres modifiables (objectifs, TVA, seuils…) : une ligne par établissement. */
export const settings = pgTable("settings", {
  id: id(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id).unique(),
  monthlyRevenueTarget: money("monthly_revenue_target").notNull().default("10000"),
  averageTicketTarget: money("average_ticket_target").notNull().default("12.50"),
  dailyProductionTarget: integer("daily_production_target").notNull().default(50),
  startingCash: money("starting_cash").notNull().default("5000"),
  vatRegime: vatRegimeEnum("vat_regime").notNull().default("assujetti"),
  defaultSaleVatRate: numeric("default_sale_vat_rate", { precision: 5, scale: 2 }).notNull().default("6"),
  foodCostAlertPct: numeric("food_cost_alert_pct", { precision: 5, scale: 2 }).notNull().default("30"),
  targetFoodCostPct: numeric("target_food_cost_pct", { precision: 5, scale: 2 }).notNull().default("25"),
  paymentCommissionPct: numeric("payment_commission_pct", { precision: 5, scale: 3 }).notNull().default("1.69"),
  monthlyFixedCosts: money("monthly_fixed_costs").notNull().default("0"),
  expiryAlertDays: integer("expiry_alert_days").notNull().default(3),
  updatedAt: updatedAt(),
});

/* ---------- Utilisateurs & sécurité ---------- */
export const users = pgTable("users", {
  id: id(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("staff"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const auditLog = pgTable("audit_log", {
  id: id(),
  userId: uuid("user_id").references(() => users.id),
  establishmentId: uuid("establishment_id").references(() => establishments.id),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  action: text("action").notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  createdAt: createdAt(),
}, (t) => [index("audit_entity_idx").on(t.entity, t.entityId)]);

/* ---------- Fournisseurs & ingrédients ---------- */
export const suppliers = pgTable("suppliers", {
  id: id(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  contactName: text("contact_name"),
  email: text("email"),
  phone: text("phone"),
  website: text("website"),
  address: text("address"),
  deliveryFee: money("delivery_fee"),
  minimumOrder: money("minimum_order"),
  leadTimeDays: integer("lead_time_days"),
  certifications: text("certifications"),
  notes: text("notes"),
  createdAt: createdAt(),
});

/**
 * Un "ingrédient" est tout article stockable : matière première, emballage,
 * boisson revendue, ou préparation maison stockée (kind = preparation, liée à une recette).
 */
export const ingredients = pgTable("ingredients", {
  id: id(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  category: text("category").notNull().default("Épicerie"),
  isPackaging: boolean("is_packaging").notNull().default(false),
  isPreparation: boolean("is_preparation").notNull().default(false),
  baseUnit: unitEnum("base_unit").notNull(),
  /** Unité utilisée dans les recettes pour l'affichage (g, kg, ml, l, pc). */
  recipeUnit: text("recipe_unit").notNull().default("g"),
  /** Rendement : quantité utilisable / quantité brute (1 = 100 %). */
  yieldRatio: numeric("yield_ratio", { precision: 6, scale: 4 }).notNull().default("1"),
  /** Perte (parures, casse…) en fraction de la quantité brute (0.05 = 5 %). */
  lossRatio: numeric("loss_ratio", { precision: 6, scale: 4 }).notNull().default("0"),
  allergens: text("allergens").array().notNull().default([]),
  halalCertified: boolean("halal_certified"),
  storageConditions: text("storage_conditions"),
  shelfLifeDays: integer("shelf_life_days"),
  minStock: qty("min_stock").notNull().default("0"),
  photoUrl: text("photo_url"),
  mainSupplierId: uuid("main_supplier_id").references(() => suppliers.id),
  notes: text("notes"),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex("ingredient_name_uq").on(t.companyId, t.name)]);

/** Historique des prix : le prix courant est la dernière ligne. Jamais modifié rétroactivement. */
export const ingredientPrices = pgTable("ingredient_prices", {
  id: id(),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  supplierId: uuid("supplier_id").references(() => suppliers.id),
  priceHt: money("price_ht").notNull(),
  vatRate: numeric("vat_rate", { precision: 5, scale: 2 }).notNull(),
  /** Quantité achetée pour ce prix, exprimée dans `purchaseUnit`. */
  purchaseQty: qty("purchase_qty").notNull(),
  purchaseUnit: text("purchase_unit").notNull(),
  /** Prix HT par unité de base (g, ml, pc) — calculé et figé à l'enregistrement. */
  unitCostHt: numeric("unit_cost_ht", { precision: 16, scale: 8 }).notNull(),
  source: text("source").notNull().default("manuel"),
  effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").references(() => users.id),
}, (t) => [index("price_ingredient_idx").on(t.ingredientId, t.effectiveAt)]);

export const ingredientSuppliers = pgTable("ingredient_suppliers", {
  id: id(),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
  reference: text("reference"),
}, (t) => [uniqueIndex("ing_sup_uq").on(t.ingredientId, t.supplierId)]);

/* ---------- Stocks ---------- */
export const storageLocations = pgTable("storage_locations", {
  id: id(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("sec"), // sec, frais, congelé, camion
});

export const lots = pgTable("lots", {
  id: id(),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  locationId: uuid("location_id").notNull().references(() => storageLocations.id),
  lotNumber: text("lot_number"),
  expiryDate: date("expiry_date"),
  /** Coût HT par unité de base au moment de l'entrée (valorisation FEFO). */
  unitCostHt: numeric("unit_cost_ht", { precision: 16, scale: 8 }).notNull(),
  supplierId: uuid("supplier_id").references(() => suppliers.id),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  productionId: uuid("production_id"),
}, (t) => [index("lot_ing_idx").on(t.ingredientId, t.expiryDate)]);

export const stockMovements = pgTable("stock_movements", {
  id: id(),
  /** Identifiant généré par l'appareil : garantit l'idempotence de la synchronisation. */
  clientId: text("client_id").notNull().unique(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  lotId: uuid("lot_id").notNull().references(() => lots.id),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  type: movementTypeEnum("type").notNull(),
  /** Positif = entrée, négatif = sortie. En unité de base. */
  quantity: qty("quantity").notNull(),
  unitCostHt: numeric("unit_cost_ht", { precision: 16, scale: 8 }).notNull(),
  reason: text("reason"),
  refType: text("ref_type"),
  refId: uuid("ref_id"),
  userId: uuid("user_id").references(() => users.id),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("mv_lot_idx").on(t.lotId), index("mv_ref_idx").on(t.refType, t.refId)]);

export const stockReservations = pgTable("stock_reservations", {
  id: id(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  quantity: qty("quantity").notNull(),
  status: reservationStatusEnum("status").notNull().default("active"),
  refType: text("ref_type").notNull(),
  refId: uuid("ref_id").notNull(),
  label: text("label"),
  forDate: date("for_date"),
  createdAt: createdAt(),
});

export const inventories = pgTable("inventories", {
  id: id(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  status: text("status").notNull().default("draft"), // draft, validated
  userId: uuid("user_id").references(() => users.id),
  createdAt: createdAt(),
  validatedAt: timestamp("validated_at", { withTimezone: true }),
});

export const inventoryLines = pgTable("inventory_lines", {
  id: id(),
  inventoryId: uuid("inventory_id").notNull().references(() => inventories.id),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  expectedQty: qty("expected_qty").notNull(),
  countedQty: qty("counted_qty"),
}, (t) => [uniqueIndex("inv_line_uq").on(t.inventoryId, t.ingredientId)]);

/* ---------- Recettes ---------- */
export const recipes = pgTable("recipes", {
  id: id(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  kind: recipeKindEnum("kind").notNull(),
  name: text("name").notNull(),
  category: productCategoryEnum("category"),
  description: text("description"),
  photoUrl: text("photo_url"),
  /** Prix de vente TTC (produits). Null = à compléter. */
  salePriceTtc: money("sale_price_ttc"),
  saleVatRate: numeric("sale_vat_rate", { precision: 5, scale: 2 }),
  /** Préparations : quantité obtenue par lot (rendement mesuré) en unité de base de l'article stocké. */
  batchYieldQty: qty("batch_yield_qty"),
  /** Préparation stockée = article de stock (consommée par les produits, produite par lots). */
  outputIngredientId: uuid("output_ingredient_id").references(() => ingredients.id),
  steps: text("steps"),
  prepTimeMin: integer("prep_time_min"),
  cookTimeMin: integer("cook_time_min"),
  platingInstructions: text("plating_instructions"),
  storageInstructions: text("storage_instructions"),
  extraVariableCost: money("extra_variable_cost").notNull().default("0"),
  active: boolean("active").notNull().default(true),
  /** Champs à compléter signalés à l'utilisateur. */
  todo: text("todo").array().notNull().default([]),
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex("recipe_name_uq").on(t.companyId, t.kind, t.name)]);

export const recipeLines = pgTable("recipe_lines", {
  id: id(),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  /** Soit un ingrédient (y compris préparation stockée), soit une sous-recette non stockée. */
  ingredientId: uuid("ingredient_id").references(() => ingredients.id),
  subRecipeId: uuid("sub_recipe_id").references(() => recipes.id),
  /** Quantité nette utilisée, en unité de base de l'ingrédient (ou de la sous-recette). Null = à compléter. */
  quantity: qty("quantity"),
  note: text("note"),
  position: integer("position").notNull().default(0),
});

export const recipeVersions = pgTable("recipe_versions", {
  id: id(),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  userId: uuid("user_id").references(() => users.id),
  createdAt: createdAt(),
});

/* ---------- Production ---------- */
export const productionPlans = pgTable("production_plans", {
  id: id(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  name: text("name").notNull(),
  serviceDate: date("service_date"),
  status: text("status").notNull().default("draft"), // draft, reserved, done
  createdAt: createdAt(),
});

export const productionPlanLines = pgTable("production_plan_lines", {
  id: id(),
  planId: uuid("plan_id").notNull().references(() => productionPlans.id, { onDelete: "cascade" }),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id),
  quantity: integer("quantity").notNull(),
});

/** Lot de préparation réellement produit (consomme ses composants, crée un lot de stock). */
export const productions = pgTable("productions", {
  id: id(),
  clientId: text("client_id").notNull().unique(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id),
  batches: numeric("batches", { precision: 10, scale: 3 }).notNull(),
  outputQty: qty("output_qty").notNull(),
  totalCostHt: money("total_cost_ht").notNull(),
  userId: uuid("user_id").references(() => users.id),
  producedAt: timestamp("produced_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ---------- Ventes (moteur prêt ; caisse = phase 4) ---------- */
export const sales = pgTable("sales", {
  id: id(),
  clientId: text("client_id").notNull().unique(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  orderNumber: integer("order_number"),
  status: text("status").notNull().default("paid"), // paid, cancelled
  totalTtc: money("total_ttc").notNull(),
  totalHt: money("total_ht").notNull(),
  costSnapshotHt: money("cost_snapshot_ht").notNull(),
  paymentMethod: text("payment_method"),
  locationLabel: text("location_label"),
  cancelReason: text("cancel_reason"),
  userId: uuid("user_id").references(() => users.id),
  soldAt: timestamp("sold_at", { withTimezone: true }).notNull().defaultNow(),
});

export const saleLines = pgTable("sale_lines", {
  id: id(),
  saleId: uuid("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id),
  quantity: integer("quantity").notNull(),
  unitPriceTtc: money("unit_price_ttc").notNull(),
  vatRate: numeric("vat_rate", { precision: 5, scale: 2 }).notNull(),
  /** Coût de revient unitaire figé au moment de la vente. */
  unitCostHt: money("unit_cost_ht").notNull(),
});

/* ---------- Encaissements SumUp ---------- */
/**
 * Paiements importés depuis SumUp (terminal, espèces saisies dans l'application SumUp…).
 * `sumup_id` UNIQUE = import idempotent. `net_amount` = montant encaissé après remboursement
 * (0 pour un paiement échoué, annulé ou une ligne de remboursement).
 */
export const sumupTransactions = pgTable("sumup_transactions", {
  id: id(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id),
  sumupId: text("sumup_id").notNull().unique(),
  transactionCode: text("transaction_code"),
  amount: money("amount").notNull(),
  refundedAmount: money("refunded_amount").notNull().default("0"),
  netAmount: money("net_amount").notNull(),
  currency: text("currency").notNull().default("EUR"),
  status: text("status").notNull(),
  type: text("type").notNull().default("PAYMENT"),
  paymentType: text("payment_type"),
  entryMode: text("entry_mode"),
  cardType: text("card_type"),
  summary: text("summary"),
  paidAt: timestamp("paid_at", { withTimezone: true }).notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sumup_tx_paid_idx").on(t.establishmentId, t.paidAt)]);

/** État de la synchronisation SumUp : une ligne par établissement. La clé API n'est jamais stockée en base. */
export const sumupState = pgTable("sumup_state", {
  id: id(),
  establishmentId: uuid("establishment_id").notNull().references(() => establishments.id).unique(),
  merchantCode: text("merchant_code"),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  lastOkAt: timestamp("last_ok_at", { withTimezone: true }),
  lastError: text("last_error"),
  lastCount: integer("last_count").notNull().default(0),
});

/* ---------- Demandes de food trucks (prospection) ---------- */
/**
 * Appels à food trucks repérés sur Internet (événements, emplacements communaux, plateformes) ou saisis à la main.
 * Une recherche ultérieure met à jour la fiche (même source + même titre) sans toucher au suivi (`status`, `notes`).
 */
export const opportunities = pgTable("opportunities", {
  id: id(),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  title: text("title").notNull(),
  kind: text("kind").notNull().default("evenement"), // evenement, emplacement, marche, plateforme, prive
  organizer: text("organizer"),
  city: text("city"),
  province: text("province"),
  startsOn: date("starts_on"),
  endsOn: date("ends_on"),
  deadline: date("deadline"),
  details: text("details"),
  conditions: text("conditions"),
  contact: text("contact"),
  sourceUrl: text("source_url"),
  sourceName: text("source_name"),
  status: text("status").notNull().default("nouvelle"), // nouvelle, a_contacter, candidature, acceptee, refusee, ecartee
  notes: text("notes"),
  origin: text("origin").notNull().default("recherche"), // recherche, manuel
  foundAt: timestamp("found_at", { withTimezone: true }).notNull().defaultNow(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex("opportunity_source_uq").on(t.companyId, t.sourceUrl, t.title), index("opportunity_status_idx").on(t.companyId, t.status)]);

/* ---------- Imports ---------- */
export const importRuns = pgTable("import_runs", {
  id: id(),
  kind: text("kind").notNull(),
  fileName: text("file_name"),
  report: jsonb("report").notNull(),
  userId: uuid("user_id").references(() => users.id),
  createdAt: createdAt(),
});
