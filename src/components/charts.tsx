"use client";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell } from "recharts";

const axis = { stroke: "var(--ink-3)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tip = { contentStyle: { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 12, color: "var(--ink)" } };

export function PriceChart({ data, unit }: { data: { date: string; value: number }[]; unit: string }) {
  return <ResponsiveContainer><LineChart data={data} margin={{ left: 0, right: 12, top: 8 }}><CartesianGrid stroke="var(--line-2)" vertical={false} />
    <XAxis dataKey="date" {...axis} /><YAxis {...axis} width={48} /><Tooltip {...tip} formatter={(v) => [`${Number(v).toLocaleString("fr-BE")} ${unit}`, "Coût"]} />
    <Line type="stepAfter" dataKey="value" stroke="var(--accent)" strokeWidth={2.2} dot={{ r: 3, fill: "var(--accent)" }} /></LineChart></ResponsiveContainer>;
}

export function HourBars({ data }: { data: { h: string; total: number; n: number }[] }) {
  return <ResponsiveContainer><BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}><CartesianGrid stroke="var(--line-2)" vertical={false} />
    <XAxis dataKey="h" {...axis} interval="preserveStartEnd" /><YAxis {...axis} width={44} />
    <Tooltip {...tip} cursor={{ fill: "var(--surface-2)" }} formatter={(v, _n, p) => [`${Number(v).toLocaleString("fr-BE", { style: "currency", currency: "EUR" })} · ${(p as { payload?: { n?: number } }).payload?.n ?? 0} paiement(s)`, "Encaissé"]} />
    <Bar dataKey="total" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={28} /></BarChart></ResponsiveContainer>;
}

export function MarginBars({ data, threshold }: { data: { name: string; foodCostPct: number; margin: number }[]; threshold: number }) {
  return <ResponsiveContainer><BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}><CartesianGrid stroke="var(--line-2)" horizontal={false} />
    <XAxis type="number" {...axis} unit=" %" /><YAxis type="category" dataKey="name" {...axis} width={110} />
    <Tooltip {...tip} formatter={(v) => [`${Number(v).toLocaleString("fr-BE")} %`, "Food cost"]} cursor={{ fill: "var(--surface-2)" }} />
    <Bar dataKey="foodCostPct" radius={[0, 6, 6, 0]} barSize={18}>{data.map((d) => <Cell key={d.name} fill={d.foodCostPct > threshold ? "var(--bad)" : "var(--accent)"} />)}</Bar></BarChart></ResponsiveContainer>;
}
