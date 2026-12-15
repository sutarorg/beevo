import type { Metadata } from "next";
import AdminLoginForm from "@/components/AdminLoginForm";

export const metadata: Metadata = {
  title: "Admin login",
  description: "Restricted BEEVO administrator login.",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return <section className="section auth-section admin-login-section"><div className="wrap"><AdminLoginForm /></div></section>;
}
