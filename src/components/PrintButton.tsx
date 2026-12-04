"use client";
import { Printer } from "lucide-react";
export function PrintButton({ label = "Imprimer" }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className="btn btn-ghost"><Printer className="size-4" strokeWidth={1.8} />{label}</button>;
}
