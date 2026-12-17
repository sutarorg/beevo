import { LoadingState } from "@/components/dashboard/DashboardPrimitives";

export default function Loading() {
  return <section className="section dashboard-section"><div className="wrap dashboard-detail-route"><div className="dashboard-detail-page"><LoadingState label="Loading order" /></div></div></section>;
}
