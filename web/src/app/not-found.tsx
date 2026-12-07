/**
 * Page not found (W-01): unknown URLs and `notFound()` calls. Rendered in the root layout, so it
 * works with or without a session.
 */
import type { Metadata } from "next";

import { NotFoundState } from "@/components/page-states";

export const metadata: Metadata = { title: "Halaman tidak ditemukan · Ceteris" };

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center p-6 md:p-10">
      <NotFoundState />
    </main>
  );
}
