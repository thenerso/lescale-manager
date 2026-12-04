import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { login } from "../actions";
import { AuthForm } from "../AuthForm";

export const dynamic = "force-dynamic";
export default async function LoginPage() {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from users`)) as unknown as { n: number }[];
  if (n === 0) redirect("/setup");
  return <AuthForm action={login} title="Connexion" subtitle="Accédez au pilotage de L'ESCALE." submit="Se connecter"
    fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "password", label: "Mot de passe", type: "password", autoComplete: "current-password" }]} />;
}
