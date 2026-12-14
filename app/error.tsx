"use client";

import ErrorFallback from "@/components/ErrorFallback";

type Props = { error: Error & { digest?: string }; reset: () => void };

export default function Error({ reset }: Props) {
  return <ErrorFallback reset={reset} scope="page" />;
}
