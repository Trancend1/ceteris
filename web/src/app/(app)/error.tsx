"use client";

/**
 * Error boundary inside the app frame (W-01): the sidebar stays, the page shows the error state
 * with "Coba lagi". The server logs the error with the same digest (`src/instrumentation.ts`).
 */
import { ErrorState, errorDigest } from "@/components/page-states";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      <ErrorState digest={errorDigest(error)} onRetry={retry} />
    </div>
  );
}
