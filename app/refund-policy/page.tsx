import type { Metadata } from "next";
import { IconZap } from "@/components/Icons";
export const metadata: Metadata = { title: { absolute: "Refund Policy" }, description: "Check when BEEVO subscription fees can be refunded and how to send a refund request.", keywords: ["BEEVO refund policy", "subscription refund", "billing support"] };
export default function Page() {
  return (<><section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow"><IconZap /> Legal</span><h1 className="h-xl" style={{ marginTop: 16 }}>Refund Policy</h1><p className="lead">When BEEVO subscription fees can be refunded. Effective 2026.</p></div></section>
  <section className="section"><div className="wrap prose">
    <h2 className="h-md">Subscription fees</h2><p>Subscription fees are generally non-refundable once a billing period has started, because the service is provided immediately. If you were charged in error, charged twice, or the service was unavailable for a material period, contact tejassutar.business@gmail.com and we will review your case.</p>
    <h2 className="h-md">How to request</h2><p>Email tejassutar.business@gmail.com with your account email and Razorpay payment ID. Approved refunds are processed to the original payment method within 5–10 business days.</p>
    <h2 className="h-md">What is not refundable</h2><p>Partial-period usage, change of mind after the billing period has started, and fees for periods already consumed are not refundable. There is no free trial, so no trial-conversion refunds apply.</p>
    <h2 className="h-md">Seller orders</h2><p>Refunds for products sold through your store are between you and your customer. BEEVO does not process them and is not a party to those transactions.</p>
    <h2 className="h-md">Contact</h2><p>Refund enquiries: tejassutar.business@gmail.com</p>
  </div></section></>);
}
