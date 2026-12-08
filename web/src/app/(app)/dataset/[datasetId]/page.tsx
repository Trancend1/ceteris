/**
 * `/dataset/{dataset_id}`: screen 04 (ui-design.md 4.5).
 */
import type { Metadata } from "next";

import { NetworkPage, NotFoundPage } from "../network-page";
import { loadScanList } from "../load";
import { ScanList } from "../scan-list";

export const metadata: Metadata = { title: "Daftar scan · Ceteris" };

export default async function DatasetPage({ params, searchParams }: PageProps<"/dataset/[datasetId]">) {
  const { datasetId } = await params;
  const deleted = (await searchParams).dihapus === "1"; // after "Hapus scan" (ui-design.md 4.8)
  const data = await loadScanList(datasetId);
  if (data.notFound) return <NotFoundPage />;
  if (!data.dataset || data.network) return <NetworkPage />;
  return <ScanList key={data.dataset.id} datasets={data.datasets} dataset={data.dataset} scans={data.scans} comparison={data.comparison} deleted={deleted} />;
}
