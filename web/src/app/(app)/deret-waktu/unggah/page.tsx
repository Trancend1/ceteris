/**
 * `/deret-waktu/unggah`: screen 09 Unggah data seri (ui-design.md 4.12). `?dataset=<id>` fills the
 * source dataset ID when the user comes from screen 08.
 */
import type { Metadata } from "next";

import { NoAccess } from "@/components/no-access";
import { SiteHeader } from "@/components/site-header";
import { loadMe } from "@/lib/server-session";

import { SeriesUploadForm } from "./series-upload-form";

export const metadata: Metadata = { title: "Unggah data seri · Ceteris" };

export default async function SeriesUploadPage({ searchParams }: PageProps<"/deret-waktu/unggah">) {
  if ((await loadMe())?.role === "viewer") return <NoAccess title="Unggah data seri" />;
  const dataset = (await searchParams).dataset;
  return (
    <>
      <SiteHeader title="Unggah data seri" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <SeriesUploadForm initialDatasetId={typeof dataset === "string" ? dataset.slice(0, 64) : ""} />
      </div>
    </>
  );
}
