import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
export const metadata: Metadata = { title: "Reset password", description: "Choose a new password for your BEEVO account.", robots: { index: false, follow: false } };
export default function Page() { return <section className="section auth-section"><div className="wrap"><AuthForm mode="reset" /></div></section>; }
