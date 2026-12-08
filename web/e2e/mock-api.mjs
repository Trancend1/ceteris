// Stand-in for the Ceteris `/v1` API used by the Playwright tests (no real data, no secrets).
// Numbers in the report fixtures are the worked examples of docs/business-rules.md section 10
// (Contoh 2 and Contoh 5), used here as illustration only.
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_API_PORT ?? 3199);
const TOKEN = "ctr_mock-session-token";
const PASSWORD = "kata-sandi-uji-12";
const CONDITION = "dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih";

let state;
function reset() {
  state = {
    revoked: new Set(),
    datasets: new Map(),
    scans: new Map(),
    feedback: new Map(),
    seq: 0,
    // Test hooks: fail the next N `POST /v1/scans` or `GET /v1/scans/{id}` with 500.
    failScanUploads: 0,
    failScanReads: 0,
    // Next N `POST /v1/scans` answer 503 `unavailable` (scan queue down).
    queueDown: 0,
    // Next N `POST /v1/auth/login` answer 429 `rate_limited` (S-01).
    loginRateLimited: 0,
    // Reads of `GET /v1/datasets/{id}` (the export must not need one, U-3).
    datasetReads: 0,
    // Last `x-request-id` and `x-forwarded-for` the BFF sent (W-03, S-01).
    lastRequestId: null,
    lastForwardedFor: null,
    reportNotReady: 0,
    expireSession: false,
    modelVersion: "learned-2026.11",
    // Scenario for the next uploads regardless of the dataset name (Phase 15 history tests).
    scenario: null,
    // Different model versions: re-estimate the previous scan ("reestimated", with this scenario
    // or the scan's own) or report "unavailable".
    reestimate: true,
    reestimateScenario: null,
    // API tokens of the test user (Phase 16, screen 06); the session token is listed too, as the API does.
    tokens: [],
  };
}
reset();

const id = (prefix) => `${prefix}_${String(++state.seq).padStart(4, "0")}`;
const iso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
const err = (code, message, details = []) => ({ error: { code, message, details } });
const unauthorized = err("unauthorized", "butuh token bearer");

/** `ScanReport` 1.0 for scenario names; see docs/business-rules.md Contoh 2 and Contoh 5. */
function report(scanId, scenario) {
  const base = {
    schema_version: "1.0",
    scan_id: scanId,
    condition: CONDITION,
    model: { version: "learned-2026.11", experimental: true, profile_schema_version: "1.0" },
    estimate: { metric: "auc", delta: 0.031, delta_relative: 0.04, interval_90: [0.012, 0.05], ood_score: 0.4 },
    status: {
      value: "material",
      threshold: 0.01,
      noise_floor_estimated: 0.004,
      reasons: ["interval_above_threshold"],
    },
    findings: [
      { issue_type: "label_noise", column: null, rows_affected_pct: 7, observed_or_estimated: "estimated", recovery_potential: 0.022 },
      { issue_type: "missing", column: null, rows_affected_pct: 18, observed_or_estimated: "observed", recovery_potential: 0.006 },
      { issue_type: "duplicate_exact", column: null, rows_affected_pct: 1.25, observed_or_estimated: "observed", recovery_potential: null },
    ],
    input_warnings: ["id_column_dropped: customer_id"],
  };
  if (scenario === "ragu") {
    // Contoh 2 kasus B: interval crosses T.
    base.estimate.interval_90 = [0.006, 0.056];
    base.status = { ...base.status, value: "tidak_yakin", reasons: ["interval_crosses_threshold"] };
  }
  if (scenario === "ood") {
    // Contoh 2 kasus E: OOD forces tidak_yakin.
    base.estimate.ood_score = 0.97;
    base.status = { ...base.status, value: "tidak_yakin", reasons: ["ood_high"] };
  }
  if (scenario === "bocor") {
    base.status = { ...base.status, value: "tidak_yakin", reasons: ["target_leakage"] };
    base.input_warnings = ["target_leakage_suspected: churn_flag", "kode_baru_tak_dikenal: x"];
  }
  if (scenario === "bersih") {
    // Contoh 2 kasus D.
    base.estimate = { ...base.estimate, delta: 0.004, interval_90: [0.0, 0.008] };
    base.status = { ...base.status, value: "tidak_material", reasons: ["interval_below_threshold"] };
    base.findings = [];
    base.input_warnings = [];
    base.model.experimental = false;
  }
  return base;
}

function finalScan(scan) {
  const name = state.datasets.get(scan.dataset_id)?.name ?? "";
  if (name.includes("tolak")) {
    return {
      status: "failed",
      error: err("input_contract", "kontrak input dilanggar", [
        "target_missing: kolom 'class' tidak ada",
        "kode_tak_dikenal: 3",
      ]).error,
    };
  }
  if (name.includes("takterbaca")) {
    // U-4: the worker's own code; message is the error class only. `details` stays empty because the
    // reader's text can contain raw cell values (AC-6).
    return { status: "failed", error: err("unreadable", "ParserError").error };
  }
  // Scans failed before U-4 carry the error class under `internal` (W5-K4).
  if (name.includes("rusak")) return { status: "failed", error: err("internal", "ParserError").error };
  if (name.includes("lambat")) return { status: "running", error: null };
  return { status: "done", error: null };
}

function scanOut(scan) {
  return {
    id: scan.id,
    dataset_id: scan.dataset_id,
    dataset_name: state.datasets.get(scan.dataset_id)?.name ?? "",
    status: scan.status,
    model_version: scan.status === "done" ? scan.model_version : null,
    report_schema_version: "1.0",
    error: scan.error,
    created_at: scan.created_at,
    started_at: scan.started_at,
    finished_at: scan.status === "done" || scan.status === "failed" ? iso() : null,
  };
}

function lastScanAt(datasetId) {
  const times = [...state.scans.values()].filter((s) => s.dataset_id === datasetId).map((s) => s.created_at);
  return times.length ? times.sort().at(-1) : null;
}
const summary = (d) => ({ ...d, last_scan_at: lastScanAt(d.id) });

/** `ScanPoint` from a scenario report (ADR 0031: with `status_reasons`). */
function point(scan, scenario, modelVersion) {
  const r = report(scan.id, scenario);
  return {
    scan_id: scan.id,
    model_version: modelVersion,
    delta: r.estimate.delta,
    interval_90: r.estimate.interval_90,
    status_value: r.status.value,
    status_reasons: r.status.reasons,
  };
}

/** Latest finished scan against the previous one, as `server/ceteris_server/history.py` does. */
function comparison(done) {
  if (done.length < 2) return null;
  const [latest, previous] = done;
  const now = point(latest, latest.scenario, latest.model_version);
  if (latest.model_version === previous.model_version) {
    const prev = point(previous, previous.scenario, previous.model_version);
    return {
      basis: "same_model",
      latest: now,
      previous: prev,
      previous_model_version: previous.model_version,
      delta_change: now.delta - prev.delta,
      status_changed: now.status_value !== prev.status_value,
      note: `kedua scan memakai model ${latest.model_version}`,
    };
  }
  if (!state.reestimate) {
    return {
      basis: "unavailable",
      latest: now,
      previous: null,
      previous_model_version: previous.model_version,
      delta_change: null,
      status_changed: null,
      note: "profil scan sebelumnya tidak tersimpan",
    };
  }
  const prev = point(previous, state.reestimateScenario ?? previous.scenario, latest.model_version);
  return {
    basis: "reestimated",
    latest: now,
    previous: prev,
    previous_model_version: previous.model_version,
    delta_change: now.delta - prev.delta,
    status_changed: now.status_value !== prev.status_value,
    note: `versi model berbeda: scan sebelumnya dibuat dengan ${previous.model_version}, diestimasi ulang dengan ${latest.model_version} dari profil tersimpan (BR-62); laporan aslinya tidak diubah (BR-61)`,
  };
}

function handle(req, res, raw) {
  const text = raw.toString("latin1");
  const auth = req.headers.authorization ?? "";
  const authed = auth === `Bearer ${TOKEN}` && !state.revoked.has(TOKEN) && !state.expireSession;
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  const json = () => (text ? JSON.parse(text) : {});

  // Test controls (not part of /v1).
  if (path === "/__reset") return reset(), send(res, 204);
  if (path.startsWith("/v1/")) {
    state.lastRequestId = req.headers["x-request-id"] ?? null;
    state.lastForwardedFor = req.headers["x-forwarded-for"] ?? null;
  }
  if (path === "/__control" && req.method === "POST") return Object.assign(state, json()), send(res, 204);
  if (path === "/__state") {
    return send(res, 200, {
      datasets: state.datasets.size,
      scans: state.scans.size,
      datasetReads: state.datasetReads,
      lastRequestId: state.lastRequestId,
      lastForwardedFor: state.lastForwardedFor,
    });
  }

  if (path === "/v1/health") return send(res, 200, { status: "ok", report_schema_version: "1.0" });
  if (req.method === "POST" && path === "/v1/auth/login") {
    if (state.loginRateLimited > 0) {
      state.loginRateLimited -= 1;
      return send(res, 429, err("rate_limited", "terlalu banyak percobaan login gagal; coba lagi nanti", ["retry_after=120"]));
    }
    if (json().password !== PASSWORD) return send(res, 401, err("unauthorized", "kredensial salah"));
    state.revoked.delete(TOKEN);
    state.expireSession = false;
    return send(res, 201, {
      id: "tok_1",
      token: TOKEN,
      prefix: "ctr_mock",
      kind: "session",
      expires_at: iso(12 * 3600 * 1000),
    });
  }
  if (!authed) return send(res, 401, unauthorized);

  if (req.method === "POST" && path === "/v1/auth/logout") {
    state.revoked.add(TOKEN);
    res.writeHead(204);
    return res.end();
  }
  if (req.method === "GET" && path === "/v1/me") {
    return send(res, 200, { id: "usr_1", email: "uji@example.com" }, { "x-request-id": "mock" });
  }
  if (path === "/v1/tokens" && req.method === "GET") {
    const session = { id: "tok_1", name: "sesi web", prefix: "ctr_mock", kind: "session", created_at: iso(), expires_at: iso(12 * 3600 * 1000), last_used_at: iso() };
    return send(res, 200, [session, ...state.tokens]);
  }
  if (path === "/v1/tokens" && req.method === "POST") {
    const body = json();
    if (!body.name || body.name.length > 200) {
      return send(res, 422, err("validation", "permintaan tidak sah", [
        { loc: ["body", "name"], msg: "String should have at least 1 character" },
      ]));
    }
    const tokenId = id("tok");
    const secret = `ctr_${tokenId}_rahasia-uji`;
    state.tokens.push({ id: tokenId, name: body.name, prefix: secret.slice(0, 12), kind: "api", created_at: iso(), expires_at: null, last_used_at: null });
    return send(res, 201, { id: tokenId, token: secret, prefix: secret.slice(0, 12), kind: "api", expires_at: null });
  }
  let t = /^\/v1\/tokens\/([^/]+)$/.exec(path);
  if (t && req.method === "DELETE") {
    const before = state.tokens.length;
    state.tokens = state.tokens.filter((tok) => tok.id !== decodeURIComponent(t[1]));
    if (state.tokens.length === before) return send(res, 404, err("not_found", "token tidak ada"));
    res.writeHead(204);
    return res.end();
  }
  if (req.method === "GET" && path === "/v1/datasets") {
    const rows = [...state.datasets.values()]
      .map(summary)
      .filter((d) => d.last_scan_at)
      .sort((a, b) => b.last_scan_at.localeCompare(a.last_scan_at));
    return send(res, 200, rows);
  }
  if (req.method === "POST" && path === "/v1/datasets") {
    const body = json();
    if (!body.name || !body.target) {
      return send(res, 422, err("validation", "permintaan tidak sah", [
        { loc: ["body", body.name ? "target" : "name"], msg: "String should have at least 1 character" },
      ]));
    }
    const dataset = { id: id("ds"), name: body.name, target: body.target, created_at: iso() };
    state.datasets.set(dataset.id, dataset);
    return send(res, 201, dataset);
  }
  let m = /^\/v1\/datasets\/([^/]+)$/.exec(path);
  if (req.method === "GET" && m) {
    state.datasetReads += 1;
    const dataset = state.datasets.get(decodeURIComponent(m[1]));
    return dataset ? send(res, 200, summary(dataset)) : send(res, 404, err("not_found", "dataset tidak ada"));
  }
  m = /^\/v1\/datasets\/([^/]+)\/scans$/.exec(path);
  if (req.method === "GET" && m) {
    const datasetId = decodeURIComponent(m[1]);
    if (!state.datasets.has(datasetId)) return send(res, 404, err("not_found", "dataset tidak ada"));
    const rows = [...state.scans.values()]
      .filter((s) => s.dataset_id === datasetId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
    const scans = rows.map((s) => {
      const r = s.status === "done" ? report(s.id, s.scenario) : null;
      return {
        id: s.id,
        created_at: s.created_at,
        finished_at: null,
        status: s.status,
        model_version: r ? s.model_version : null,
        status_value: r ? r.status.value : null,
        status_reasons: r ? r.status.reasons : null,
        delta: r ? r.estimate.delta : null,
        interval_90: r ? r.estimate.interval_90 : null,
      };
    });
    const done = rows.filter((s) => s.status === "done");
    return send(res, 200, { dataset_id: datasetId, scans, comparison: comparison(done) });
  }
  if (req.method === "POST" && path === "/v1/scans") {
    if (state.failScanUploads > 0) {
      state.failScanUploads -= 1;
      return send(res, 500, err("internal", "galat tiruan"));
    }
    if (state.queueDown > 0) {
      state.queueDown -= 1;
      return send(res, 503, err("unavailable", "antrian scan tidak tersedia; coba lagi"));
    }
    const datasetId = /name="dataset_id"\r\n\r\n([^\r\n]+)/.exec(text)?.[1];
    const filename = /filename="([^"]*)"/.exec(text)?.[1] ?? "";
    const dataset = datasetId && state.datasets.get(datasetId);
    if (!dataset) return send(res, 404, err("not_found", `dataset ${datasetId} tidak ada`));
    const suffix = (/\.[^.]+$/.exec(filename)?.[0] ?? "").toLowerCase();
    if (![".csv", ".parquet", ".pq"].includes(suffix)) {
      return send(res, 415, err("input_contract", "BR-10 format_unsupported", [suffix || "?"]));
    }
    const scenario =
      state.scenario ?? ["ragu", "ood", "bocor", "bersih"].find((s) => dataset.name.includes(s)) ?? "material";
    const scan = {
      id: id("scn"),
      dataset_id: dataset.id,
      status: "queued",
      error: null,
      created_at: iso(),
      started_at: null,
      reads: 0,
      scenario,
      model_version: state.modelVersion,
    };
    state.scans.set(scan.id, scan);
    return send(res, 202, scanOut(scan));
  }
  m = /^\/v1\/scans\/([^/]+)(\/report|\/feedback)?$/.exec(path);
  if (m) {
    const scan = state.scans.get(decodeURIComponent(m[1]));
    if (!scan) return send(res, 404, err("not_found", "scan tidak ada"));
    if (!m[2] && req.method === "DELETE") {
      // U-1 soft delete: the scan leaves every endpoint and the history.
      state.scans.delete(scan.id);
      res.writeHead(204);
      return res.end();
    }
    if (!m[2] && req.method === "GET") {
      if (state.failScanReads > 0) {
        state.failScanReads -= 1;
        return send(res, 500, err("internal", "galat tiruan"));
      }
      // queued → running → final on successive reads.
      scan.reads += 1;
      if (scan.reads === 2) Object.assign(scan, { status: "running", started_at: iso() });
      if (scan.reads >= 3 && (scan.status === "queued" || scan.status === "running")) {
        Object.assign(scan, finalScan(scan));
      }
      return send(res, 200, scanOut(scan));
    }
    if (m[2] === "/report" && req.method === "GET") {
      if (scan.status !== "done") return send(res, 409, err("not_ready", `scan berstatus ${scan.status}`));
      if (state.reportNotReady > 0) {
        state.reportNotReady -= 1;
        return send(res, 409, err("not_ready", "scan berstatus running"));
      }
      return send(res, 200, report(scan.id, scan.scenario));
    }
    if (m[2] === "/feedback") {
      if (req.method === "GET") {
        const answer = state.feedback.get(scan.id);
        return answer ? send(res, 200, answer) : send(res, 404, err("not_found", "belum dijawab"));
      }
      if (req.method === "POST") {
        if (scan.status !== "done") return send(res, 409, err("not_ready", "scan belum selesai"));
        const answer = { changed_decision: Boolean(json().changed_decision), answered_at: iso() };
        state.feedback.set(scan.id, answer);
        return send(res, 200, answer);
      }
    }
  }
  return send(res, 404, err("not_found", "tidak ada"));
}

createServer((req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => handle(req, res, Buffer.concat(chunks)));
}).listen(PORT, "127.0.0.1");
