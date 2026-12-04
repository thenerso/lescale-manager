import { requireCtx } from "@/server/auth";
import { logout } from "../(auth)/actions";
import { Shell } from "@/components/Shell";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  return <Shell role={ctx.role} name={ctx.name} logout={logout}>{children}</Shell>;
}
