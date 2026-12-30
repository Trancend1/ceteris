/**
 * `/dataset/{dataset_id}/kebijakan-gate`: screen 13 (ui-design.md 4.17). Loaded on the server with
 * the session cookie; saving runs in the browser through the BFF.
 */
import type { Metadata } from "next";

import { expireOn401, failureOf, serverSession } from "@/lib/server-session";

import { NetworkPage, NotFoundPage } from "../../network-page";
import { GatePolicyScreen } from "./gate-policy";

const TITLE = "Kebijakan gate";

export const metadata: Metadata = { title: `${TITLE} · Ceteris` };

export default async function GatePolicyPage({ params }: PageProps<"/dataset/[datasetId]/kebijakan-gate">) {
  const { datasetId } = await params;
  const { api, path } = await serverSession();
  const request = { params: { path: { dataset_id: datasetId } } };
  const [detail, policy] = await Promise.all([
    api.GET("/v1/datasets/{dataset_id}", request).catch(() => null),
    api.GET("/v1/datasets/{dataset_id}/gate-policy", request).catch(() => null),
  ]);
  expireOn401(path, detail, policy);
  if (detail?.response.status === 404) return <NotFoundPage title={TITLE} />;
  if (!detail?.data) return <NetworkPage title={TITLE} failure={failureOf(detail)} />;
  if (!policy?.data) return <NetworkPage title={TITLE} failure={failureOf(policy)} />;
  return <GatePolicyScreen dataset={detail.data} initial={policy.data} />;
}
