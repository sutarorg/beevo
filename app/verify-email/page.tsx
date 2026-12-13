import type { Metadata } from "next";
import VerificationPanel from "@/components/VerificationPanel";
export const metadata: Metadata = { title: "Verify your email", description: "Verify your BEEVO seller account email.", robots: { index: false, follow: false } };
export default function Page() { return <section className="section auth-section"><div className="wrap"><VerificationPanel /></div></section>; }
