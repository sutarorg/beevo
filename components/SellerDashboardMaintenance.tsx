import Link from "next/link";
import { IconArrowRight, IconShield } from "@/components/Icons";

type Props = { result?: string };

function PaymentResult({ result }: Props) {
  if (result === "success") return <div className="form-message success" role="status"><IconShield /> Payment verified and subscription access was activated by the server.</div>;
  if (result === "pending") return <div className="form-message success" role="status"><IconShield /> Payment is awaiting provider capture or webhook reconciliation. Seller access was not assumed from the browser callback.</div>;
  if (result === "expired") return <div className="form-message" role="status"><IconShield /> Your previous subscription has expired. Seller data is preserved; use onboarding to renew.</div>;
  if (result === "access_unavailable") return <div className="form-message error" role="alert"><IconShield /> Subscription access could not be verified. No seller workspace access was granted.</div>;
  if (result === "failed") return <div className="form-message error" role="alert"><IconShield /> The payment was not activated. Use onboarding to check the subscription state or start a new renewal.</div>;
  return null;
}

/** Temporary boundary shown while the retired seller dashboard frontend is offline. */
export default function SellerDashboardMaintenance({ result }: Props) {
  return (
    <section id="main" className="section auth-section">
      <div className="wrap">
        <div className="auth-config-notice card">
          <span className="eyebrow"><IconShield /> Seller workspace</span>
          <h1 className="h-md">Seller workspace temporarily unavailable</h1>
          <p className="lead">The previous seller dashboard frontend has been retired. Storefronts, authentication, onboarding and the server-side seller APIs remain separate and unchanged.</p>
          <PaymentResult result={result} />
          <p className="note">This is a temporary protected boundary, not a replacement dashboard. No seller data or account settings are changed here.</p>
          <div className="hero-ctas">
            <Link className="btn btn-dark" href="/onboarding/?next=/"><IconArrowRight /> Open onboarding</Link>
            <Link className="btn btn-ghost" href="/"><IconArrowRight /> Return to BEEVO</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
