import { LoadingState } from "@/components/dashboard/DashboardPrimitives";

export default function Loading() {
  return <section className="section dashboard-section"><div className="wrap"><div className="store-preview-workspace"><LoadingState label="Loading saved storefront" /></div></div></section>;
}
