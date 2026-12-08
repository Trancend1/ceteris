"use client";

/**
 * Last-resort error page when the root layout itself fails (W-01). It replaces the root layout,
 * so it brings its own <html>, <body> and styles; the theme script is not available here.
 */
import { ErrorState, errorDigest } from "@/components/page-states";

import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="id">
      <body className="flex min-h-svh flex-col items-center justify-center bg-background p-6 font-sans antialiased md:p-10">
        <title>Galat · Ceteris</title>
        <main className="w-full max-w-lg">
          <ErrorState digest={errorDigest(error)} onRetry={retry} />
        </main>
      </body>
    </html>
  );
}
