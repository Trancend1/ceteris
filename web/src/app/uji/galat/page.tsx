import { notFound } from "next/navigation";

/**
 * Test-only page that fails while rendering, so Playwright can check the error state (W-01). It
 * exists only when the server runs with `CETERIS_TEST_ROUTES=1`; otherwise it is a 404.
 */
export const dynamic = "force-dynamic";

export default function ErrorTestPage() {
  if (process.env.CETERIS_TEST_ROUTES !== "1") notFound();
  throw new Error("uji galat render");
}
