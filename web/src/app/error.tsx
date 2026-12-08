"use client";

/**
 * Error boundary for pages outside the app frame, e.g. the login screen (W-01). The server logs
 * the error with the same digest (`src/instrumentation.ts`).
 */
import { ErrorState, errorDigest } from "@/components/page-states";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center p-6 md:p-10">
      <ErrorState digest={errorDigest(error)} onRetry={retry} />
    </main>
  );
}
