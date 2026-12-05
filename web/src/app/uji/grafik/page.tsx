import { notFound } from "next/navigation";

import { ChartHarness } from "./harness";

/**
 * Test-only page for the `<CeterisChart>` checks (execution-plan.md Phase 10). It exists only
 * when the server runs with `CETERIS_TEST_ROUTES=1`; otherwise it is a 404.
 */
export const dynamic = "force-dynamic";

export default function ChartTestPage() {
  if (process.env.CETERIS_TEST_ROUTES !== "1") notFound();
  return <ChartHarness />;
}
