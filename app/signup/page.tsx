import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
export const metadata: Metadata = { title: "Create your store", description: "Create a secure BEEVO seller account and start your storefront.", robots: { index: false, follow: false } };
export default function Page() { return <section className="section auth-section"><div className="wrap"><AuthForm mode="signup" /></div></section>; }
