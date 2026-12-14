import type { Metadata } from "next";
import ConfirmationPage from "../../order-confirmation/[reference]/page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Order request", robots: { index: false, follow: false } };
export default ConfirmationPage;
