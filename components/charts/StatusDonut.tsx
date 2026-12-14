"use client";

import ChartEmptyState from "./ChartEmptyState";
export type StatusSlice = { label: string; value: number; color: string };
export default function StatusDonut({ slices, totalLabel = "Total" }: { slices: StatusSlice[]; totalLabel?: string }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (!total) return <ChartEmptyState detail="No orders were recorded in this period." />;
  const circumference = 2 * Math.PI * 43;
  const visibleSlices = slices.filter((slice) => slice.value > 0);
  return <div className="status-donut-layout"><div className="status-donut-visual"><svg viewBox="0 0 112 112" role="img" aria-label={`${total} ${totalLabel}`}><circle cx="56" cy="56" r="43" className="donut-track" />{visibleSlices.map((slice, index) => { const length = (slice.value / total) * circumference; const currentOffset = visibleSlices.slice(0, index).reduce((sum, previous) => sum + (previous.value / total) * circumference, 0); return <circle key={slice.label} cx="56" cy="56" r="43" className="donut-slice" stroke={slice.color} strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-currentOffset} />; })}</svg><strong>{total.toLocaleString("en-IN")}</strong><span>{totalLabel}</span></div><div className="status-donut-legend">{slices.map((slice) => <div key={slice.label}><span><i style={{ background: slice.color }} />{slice.label}</span><strong>{slice.value.toLocaleString("en-IN")}</strong></div>)}</div></div>;
}
