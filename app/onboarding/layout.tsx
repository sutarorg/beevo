import Link from "next/link";
import { BrandMark, IconShield } from "@/components/Icons";

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="onboarding-app">
      <header className="onboarding-topbar">
        <Link className="workspace-brand onboarding-brand" href="/" aria-label="BEEVO home"><BrandMark size={34} /><span>BEEVO</span></Link>
        <div className="onboarding-topbar-note"><IconShield /> Private setup · progress saves automatically</div>
      </header>
      <main id="main" className="onboarding-main">{children}</main>
    </div>
  );
}
