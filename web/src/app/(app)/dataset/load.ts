/**
 * Data for screen 04 (ui-design.md 4.5): `GET /v1/datasets` for the picker, `GET /v1/datasets/{id}`
 * and `GET /v1/datasets/{id}/scans` for the list, all with the session cookie.
 */
import { serverSession, sessionExpired } from "@/lib/server-session";

export async function loadDatasets() {
  const { api, path } = await serverSession();
  const result = await api.GET("/v1/datasets").catch(() => null);
  if (result?.response.status === 401) sessionExpired(path);
  return { api, path, datasets: result?.data ?? null };
}

export async function loadScanList(datasetId: string) {
  const { api, path, datasets } = await loadDatasets();
  const params = { params: { path: { dataset_id: datasetId } } };
  const [detail, history] = await Promise.all([
    api.GET("/v1/datasets/{dataset_id}", params).catch(() => null),
    api.GET("/v1/datasets/{dataset_id}/scans", params).catch(() => null),
  ]);
  if (detail?.response.status === 401 || history?.response.status === 401) sessionExpired(path);
  return {
    datasets: datasets ?? [],
    dataset: detail?.data ?? null,
    scans: history?.data?.scans ?? [],
    network: !detail || !history || datasets === null,
    notFound: detail?.response.status === 404,
  };
}
