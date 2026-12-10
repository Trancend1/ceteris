/**
 * `/deret-waktu/{dataset_id}`: screen 08 Penilaian dataset (ui-design.md 4.11). The latest result
 * per series across all finished uploads comes from `GET /v1/source-datasets/{id}` (ADR 0035 K4);
 * the recent uploads list shows uploads still being assessed or rejected.
 */
import type { Metadata } from "next";

import { expireOn401, failureOf, serverSession } from "@/lib/server-session";

import { DatasetAssessment, DatasetNotFound, DatasetProblem } from "./dataset-assessment";

export const metadata: Metadata = { title: "Penilaian dataset · Ceteris" };

const RECENT_UPLOADS = 5;

export default async function DatasetAssessmentPage({ params, searchParams }: PageProps<"/deret-waktu/[datasetId]">) {
  const { datasetId } = await params;
  const upload = (await searchParams).unggahan;
  const { api, path } = await serverSession();
  const scope = { params: { path: { dataset_id: datasetId } } };
  const [detail, uploads] = await Promise.all([
    api.GET("/v1/source-datasets/{dataset_id}", scope).catch(() => null),
    api
      .GET("/v1/source-datasets/{dataset_id}/assessments", {
        params: { ...scope.params, query: { limit: RECENT_UPLOADS } },
      })
      .catch(() => null),
  ]);
  expireOn401(path, detail, uploads);
  if (detail?.response.status === 404) return <DatasetNotFound />;
  if (!detail?.data) return <DatasetProblem failure={failureOf(detail)} />;
  // A failed uploads list does not hide the assessment already loaded (ui-design.md 3.2).
  return (
    <DatasetAssessment
      detail={detail.data}
      uploads={uploads?.data ?? null}
      uploadsFailure={uploads?.data ? null : failureOf(uploads)}
      highlight={typeof upload === "string" ? upload : null}
    />
  );
}
