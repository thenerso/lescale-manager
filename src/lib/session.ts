import { SignJWT, jwtVerify } from "jose";
import type { Role } from "./permissions";

export const SESSION_COOKIE = "escale_session";
export type SessionPayload = { uid: string; cid: string; eid: string; role: Role; name: string };

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(s);
}
export async function signSession(p: SessionPayload) {
  return new SignJWT(p).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(key());
}
export async function verifySession(token?: string): Promise<SessionPayload | null> {
  if (!token) return null;
  try { return (await jwtVerify(token, key())).payload as unknown as SessionPayload; } catch { return null; }
}
