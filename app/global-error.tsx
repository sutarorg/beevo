"use client";

import "./globals.css";
import ErrorFallback from "@/components/ErrorFallback";

type Props = { error: Error & { digest?: string }; reset: () => void };

export default function GlobalError({ reset }: Props) {
  return (
    <html lang="en-IN">
      <body><ErrorFallback reset={reset} scope="application" /></body>
    </html>
  );
}
