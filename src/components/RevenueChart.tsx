"use client";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export function RevenueChart({ data }: { data: { d: string; ttc: number }[] }) {
  return (
    <ResponsiveContainer>
      <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--accent)" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="var(--line-2)" vertical={false} />
        <XAxis dataKey="d" stroke="var(--ink-3)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(8, 10) + "/" + v.slice(5, 7)} />
        <YAxis stroke="var(--ink-3)" fontSize={11} tickLine={false} axisLine={false} width={44} />
        <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 12 }} formatter={(v) => [Number(v).toLocaleString("fr-BE", { style: "currency", currency: "EUR" }), "CA TTC"]} />
        <Area type="monotone" dataKey="ttc" stroke="var(--accent)" strokeWidth={2.2} fill="url(#rev)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
