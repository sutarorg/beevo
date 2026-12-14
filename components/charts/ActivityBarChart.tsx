"use client";

import ChartEmptyState from "./ChartEmptyState";

export type BarPoint = { label: string; value: number; secondary?: number };
export default function ActivityBarChart({ data, valueLabel = "Orders", currency = false }: { data: BarPoint[]; valueLabel?: string; currency?: boolean }) {
  const max = Math.max(...data.map((point) => Math.max(point.value, point.secondary ?? 0)), 0);
  if (!data.length || max <= 0) return <ChartEmptyState detail="Activity will appear once real events are recorded." />;
  return <div className="bar-chart" role="img" aria-label={`${valueLabel} by day`}>
    <div className="bar-chart-bars">{data.map((point) => <div className="bar-chart-column" key={point.label} title={`${point.label}: ${currency ? `₹${point.value.toLocaleString("en-IN")}` : point.value.toLocaleString("en-IN")}`}><div className="bar-chart-bars-inner"><span className="bar-primary" style={{ height: `${Math.max((point.value / max) * 100, point.value ? 5 : 0)}%` }} />{point.secondary !== undefined && <span className="bar-secondary" style={{ height: `${Math.max((point.secondary / max) * 100, point.secondary ? 5 : 0)}%` }} />}</div><small>{point.label}</small></div>)}</div>
    <div className="bar-chart-key"><span><i className="bar-primary" />{valueLabel}</span>{data.some((point) => point.secondary !== undefined) && <span><i className="bar-secondary" />Previous period</span>}</div>
  </div>;
}
