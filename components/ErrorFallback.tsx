"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconArrowRight, IconShield } from "@/components/Icons";

type Props = { reset?: () => void; scope: "page" | "application" };

function newClientErrorId() {
  return `ui-${Math.random().toString(36).slice(2, 10)}`;
}

export default function ErrorFallback({ reset, scope }: Props) {
  const [errorId] = useState(newClientErrorId);
  useEffect(() => {
    // Keep the browser log useful without printing the underlying error or
    // route data, which can contain customer-entered content.
    console.error("BEEVO UI recovery state", { scope, error_id: errorId });
  }, [errorId, scope]);

  return (
    <section className="section error-state" role="alert">
      <div className="wrap narrow">
        <div className="card error-state-card">
          <span className="feat-icon"><IconShield /></span>
          <span className="eyebrow">Something went wrong</span>
          <h1 className="h-lg">We could not finish loading this page.</h1>
          <p className="lead">Your data is not lost. Try again, or return to a safe page and continue from there.</p>
          <div className="hero-ctas">
            {reset && <button className="btn btn-lime" type="button" onClick={reset}>Try again</button>}
            <Link className="btn btn-ghost" href="/">Back to BEEVO <IconArrowRight /></Link>
          </div>
          <small>Reference {errorId}. Contact support if the problem continues.</small>
        </div>
      </div>
    </section>
  );
}
