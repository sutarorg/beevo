"use client";

import { useMemo, useState } from "react";
import ChartEmptyState from "./ChartEmptyState";

export type TrendPoint = { date: string; label?: string; [key: string]: string | number | undefined };
export type TrendSeries = { key: string; label: string; color: string; currency?: boolean };

function niceMax(value: number) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / magnitude) * magnitude;
}
function formatAxis(value: number, currency = false) {
  if (currency) return value >= 100000 ? `₹${(value / 100000).toFixed(1)}L` : value >= 1000 ? `₹${(value / 1000).toFixed(1)}k` : `₹${Math.round(value)}`;
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : Math.round(value).toString();
}

export default function TrendLineChart({ data, series, height = 300, emptyTitle, emptyDetail }: { data: TrendPoint[]; series: TrendSeries[]; height?: number; emptyTitle?: string; emptyDetail?: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const width = 760;
  const padding = { top: 22, right: 18, bottom: 42, left: 50 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxValue = niceMax(Math.max(0, ...data.flatMap((row) => series.map((item) => Number(row[item.key] ?? 0)))));
  const hasData = data.length > 0 && series.some((item) => data.some((row) => Number(row[item.key] ?? 0) > 0));
  const ticks = useMemo(() => [0, .25, .5, .75, 1].map((ratio) => ({ ratio, value: maxValue * ratio })), [maxValue]);
  if (!hasData) return <ChartEmptyState title={emptyTitle} detail={emptyDetail} />;
  const x = (index: number) => padding.left + (index / Math.max(data.length - 1, 1)) * chartWidth;
  const y = (value: number) => padding.top + chartHeight - (value / maxValue) * chartHeight;
  return <div className="trend-chart-wrap">
    <div className="chart-scroll"><svg className="trend-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Performance trend" onMouseLeave={() => setHovered(null)}>
      {ticks.map((tick) => <g key={tick.ratio}><line x1={padding.left} x2={width - padding.right} y1={y(tick.value)} y2={y(tick.value)} className="chart-grid-line" /><text x={padding.left - 10} y={y(tick.value) + 4} textAnchor="end" className="chart-axis-label">{formatAxis(tick.value, series.some((item) => item.currency))}</text></g>)}
      {series.map((item) => <polyline key={item.key} points={data.map((row, index) => `${x(index)},${y(Number(row[item.key] ?? 0))}`).join(" ")} fill="none" stroke={item.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />)}
      {data.map((row, index) => <g key={row.date} onMouseEnter={() => setHovered(index)}><rect x={x(index) - Math.max(chartWidth / data.length / 2, 8)} y={padding.top} width={Math.max(chartWidth / data.length, 16)} height={chartHeight} fill="transparent" /><text x={x(index)} y={height - 15} textAnchor="middle" className="chart-axis-label">{row.label ?? row.date.slice(5)}</text></g>)}
      {hovered !== null && <g className="chart-hover-line"><line x1={x(hovered)} x2={x(hovered)} y1={padding.top} y2={padding.top + chartHeight} /><rect x={Math.min(Math.max(x(hovered) - 82, padding.left), width - 180)} y={10} width="164" height={28 + series.length * 19} rx="9" className="chart-tooltip-box" /><text x={Math.min(Math.max(x(hovered) - 70, padding.left + 12), width - 168)} y="28" className="chart-tooltip-title">{data[hovered].label ?? data[hovered].date}</text>{series.map((item, itemIndex) => <text key={item.key} x={Math.min(Math.max(x(hovered) - 70, padding.left + 12), width - 168)} y={47 + itemIndex * 17} className="chart-tooltip-row" fill={item.color}>{item.label}: {item.currency ? `₹${Number(data[hovered][item.key] ?? 0).toLocaleString("en-IN")}` : Number(data[hovered][item.key] ?? 0).toLocaleString("en-IN")}</text>)}</g>}
    </svg></div>
    <div className="chart-legend">{series.map((item) => <span key={item.key}><i style={{ background: item.color }} />{item.label}</span>)}</div>
  </div>;
}
