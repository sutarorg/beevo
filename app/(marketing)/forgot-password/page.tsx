import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
export const metadata: Metadata = { title: "Forgot password", description: "Recover access to your BEEVO seller account.", robots: { index: false, follow: false } };
export default function Page() { return <section className="section auth-section"><div className="wrap"><AuthForm mode="forgot" /></div></section>; }
