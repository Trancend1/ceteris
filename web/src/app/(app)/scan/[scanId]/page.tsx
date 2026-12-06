/**
 * `/scan/{scan_id}`: 02 Status scan, which turns into 03 Laporan on the same route when the scan
 * is `done` (ui-design.md 3, 4.3, 4.4).
 */
import type { Metadata } from "next";

import { ScanView } from "./scan-view";

export const metadata: Metadata = { title: "Scan · Ceteris" };

export default async function ScanPage({ params }: PageProps<"/scan/[scanId]">) {
  const { scanId } = await params;
  return <ScanView key={scanId} scanId={scanId} />;
}
