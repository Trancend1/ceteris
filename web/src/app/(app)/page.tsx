/**
 * 01 Unggah (ui-design.md 4.2), the first screen after login. `/?dataset={id}` starts a new scan
 * for an existing dataset with name and target locked (K-13); `?nama=&target=` refills the form
 * after an input-contract rejection (4.3). A viewer cannot scan and lands on the catalogue (4.15).
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SiteHeader } from "@/components/site-header";
import { retentionDays } from "@/lib/env";
import { expireOn401, loadMe, serverSession } from "@/lib/server-session";

import { UploadForm, type LockedDataset } from "./upload-form";

export const metadata: Metadata = { title: "Scan baru · Ceteris" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function UploadPage({ searchParams }: PageProps<"/">) {
  if ((await loadMe())?.role === "viewer") redirect("/deret-waktu");
  const params = await searchParams;
  const datasetId = first(params.dataset);
  let locked: LockedDataset | null = null;
  let lookup: "none" | "not_found" | "network" = "none";

  if (datasetId) {
    const { api, path } = await serverSession();
    const result = await api
      .GET("/v1/datasets/{dataset_id}", { params: { path: { dataset_id: datasetId } } })
      .catch(() => null);
    expireOn401(path, result);
    if (result?.data) locked = { id: result.data.id, name: result.data.name, target: result.data.target };
    else lookup = result ? "not_found" : "network";
  }

  return (
    <>
      <SiteHeader title={locked ? `Scan baru untuk ${locked.name}` : "Scan baru"} />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <UploadForm
          locked={locked}
          lookup={lookup}
          initialName={first(params.nama) ?? ""}
          initialTarget={first(params.target) ?? ""}
          retentionDays={retentionDays()}
        />
      </div>
    </>
  );
}
