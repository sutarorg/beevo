"use client";

export default function ChartEmptyState({ title = "No data for this period", detail = "Events will appear here after your storefront receives activity." }: { title?: string; detail?: string }) {
  return <div className="chart-empty" role="status"><span className="chart-empty-mark" aria-hidden="true" /><strong>{title}</strong><p>{detail}</p></div>;
}
