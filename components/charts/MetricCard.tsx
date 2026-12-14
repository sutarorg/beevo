"use client";

import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import { formatINR } from "@/lib/format";

export type MetricSparkPoint = { value: number };

type Props = {
  label: string;
  value: string | number;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  tone?: "forest" | "lime" | "blue" | "orange";
  comparison?: number | null;
  comparisonLabel?: string;
  sparkline?: MetricSparkPoint[];
  currency?: boolean;
  href?: string;
  detail?: string;
};

function Sparkline({ points, tone }: { points: MetricSparkPoint[]; tone: string }) {
  if (points.length < 2 || points.every((point) => point.value === 0)) return <span className="metric-spark-empty">No trend yet</span>;
  const width = 112;
  const height = 34;
  const max = Math.max(...points.map((point) => point.value), 1);
  const min = Math.min(...points.map((point) => point.value), 0);
  const span = Math.max(max - min, 1);
  const coords = points.map((point, index) => {
    const x = (index / Math.max(points.length - 1, 1)) * width;
    const y = height - ((point.value - min) / span) * (height - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return <svg className="metric-sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Metric trend"><polyline points={coords} fill="none" stroke={`var(--chart-${tone})`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export default function MetricCard({ label, value, icon: Icon, tone = "forest", comparison, comparisonLabel = "vs previous period", sparkline, currency = false, href, detail }: Props) {
  const displayValue = typeof value === "number" ? (currency ? formatINR(value) : value.toLocaleString("en-IN")) : value;
  const body = <article className={`card metric-card metric-card-${tone}`}>
    <div className="metric-card-head"><span className="metric-icon"><Icon width={18} height={18} /></span><span className="metric-label">{label}</span>{href && <span className="metric-card-arrow" aria-hidden="true">↗</span>}</div>
    <strong className="metric-value">{displayValue}</strong>
    <div className="metric-card-bottom"><span className={comparison === null || comparison === undefined ? "metric-comparison neutral" : comparison >= 0 ? "metric-comparison positive" : "metric-comparison negative"}>{comparison === null || comparison === undefined ? "No comparison" : `${comparison >= 0 ? "↑" : "↓"} ${Math.abs(comparison).toFixed(1)}%`} {comparison !== null && comparison !== undefined && <small>{comparisonLabel}</small>}</span>{sparkline && <Sparkline points={sparkline} tone={tone} />}</div>
    {detail && <small className="metric-detail">{detail}</small>}
  </article>;
  return href ? <Link className="metric-card-link" href={href}>{body}</Link> : body;
}
