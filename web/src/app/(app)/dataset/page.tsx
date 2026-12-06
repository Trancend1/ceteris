/**
 * `/dataset`: screen 04 for the dataset with the latest scan (K-15); `Empty` when there is none.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { NetworkPage } from "./network-page";
import { loadDatasets } from "./load";
import { NoDatasets } from "./scan-list";

export const metadata: Metadata = { title: "Daftar scan · Ceteris" };

export default async function DatasetIndexPage() {
  const { datasets } = await loadDatasets();
  if (datasets === null) return <NetworkPage />;
  if (datasets.length === 0) return <NoDatasets />;
  redirect(`/dataset/${encodeURIComponent(datasets[0].id)}`);
}
