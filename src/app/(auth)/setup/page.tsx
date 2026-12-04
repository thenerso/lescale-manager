import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { setupOwner } from "../actions";
import { AuthForm } from "../AuthForm";

export const dynamic = "force-dynamic";
export default async function SetupPage() {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from users`)) as unknown as { n: number }[];
  if (n > 0) redirect("/login");
  return <AuthForm action={setupOwner} title="Premier lancement" subtitle="Créez le compte du gérant. Il aura accès à tous les modules." submit="Créer mon compte"
    fields={[{ name: "name", label: "Nom" }, { name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "password", label: "Mot de passe (10 caractères min.)", type: "password", autoComplete: "new-password" }]} />;
}
