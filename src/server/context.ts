import type { DbOrTx } from "@/db";
import { auditLog } from "@/db/schema";

export type Ctx = { companyId: string; establishmentId: string; userId: string | null; role: "owner" | "manager" | "staff" };

export class BusinessError extends Error {
  constructor(message: string, public details?: unknown) { super(message); this.name = "BusinessError"; }
}

export async function audit(tx: DbOrTx, ctx: Ctx, entity: string, entityId: string | null, action: string, before?: unknown, after?: unknown) {
  await tx.insert(auditLog).values({
    userId: ctx.userId, establishmentId: ctx.establishmentId, entity, entityId, action,
    before: before === undefined ? null : JSON.parse(JSON.stringify(before)),
    after: after === undefined ? null : JSON.parse(JSON.stringify(after)),
  });
}
