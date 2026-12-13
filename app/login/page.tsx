import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
export const metadata: Metadata = { title: "Login", description: "Securely log in to your BEEVO seller dashboard.", robots: { index: false, follow: false } };
export default function Page() { return <section className="section auth-section"><div className="wrap"><AuthForm mode="login" /></div></section>; }
