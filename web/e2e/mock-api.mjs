// Stand-in for the Ceteris `/v1` API used by the Playwright tests (no real data, no secrets).
// Numbers in the report fixtures are the worked examples of docs/business-rules.md section 10
// (Contoh 2 and Contoh 5), used here as illustration only.
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_API_PORT ?? 3199);
const TOKEN = "ctr_mock-session-token";
const PASSWORD = "kata-sandi-uji-12";
const CONDITION = "dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih";

/** Newest first, as the API lists them; IDs and roles only, never raw data (BR-75). */
const AUDIT_ACTOR = { user_id: "usr_1", email: "uji@example.com", token_id: "tok_1" };
const AUDIT_EVENTS = [
  { id: "aud_4", at: "2026-12-20T04:00:00Z", via: "api", actor: AUDIT_ACTOR, action: "gate_policy.update", target: "dataset:ds_1", before: { action: "warn", threshold: 0.02 }, after: { action: "block", threshold: 0.02, checks: ["delta"] } },
  { id: "aud_3", at: "2026-12-20T03:00:00Z", via: "api", actor: AUDIT_ACTOR, action: "scan.create", target: "scan:scn_1", before: null, after: { dataset_id: "ds_1" } },
  { id: "aud_2", at: "2026-12-20T02:00:00Z", via: "cli", actor: null, action: "user.update", target: "user:usr_1", before: { role: "editor", disabled: false }, after: { role: "admin", disabled: false } },
  { id: "aud_1", at: "2026-12-20T01:00:00Z", via: "cli", actor: null, action: "user.password_reset", target: "user:usr_2", before: null, after: null },
];

/** Phase 23 endpoints for admins (BR-74–BR-76). */
function handleAdmin(req, res, json, path, url) {
  if (state.role !== "admin") return send(res, 403, FORBIDDEN);
  if (req.method === "GET" && path === "/v1/users") {
    return send(res, 200, state.users.map((u) => (u.id === "usr_1" ? { ...u, role: state.role } : u)));
  }
  const m = /^\/v1\/users\/([^/]+)$/.exec(path);
  if (req.method === "PATCH" && m) {
    const user = state.users.find((u) => u.id === decodeURIComponent(m[1]));
    if (!user) return send(res, 404, err("not_found", "akun tidak ada"));
    if (state.failUserPatch > 0) {
      state.failUserPatch -= 1;
      return req.socket.destroy();
    }
    const body = json();
    // BR-76, as the server decides it: some active admin must remain after the change.
    const isAdmin = (u) => (u.id === "usr_1" ? state.role : u.role) === "admin" && !u.disabled_at;
    const loses = (body.role && body.role !== "admin") || body.disabled === true;
    if (isAdmin(user) && loses && !state.users.some((u) => u !== user && isAdmin(u))) {
      return send(res, 409, err("last_admin", "instans harus punya minimal satu admin aktif"));
    }
    if (body.role) {
      if (user.id === "usr_1") state.role = body.role;
      else user.role = body.role;
    }
    if (typeof body.disabled === "boolean") user.disabled_at = body.disabled ? iso() : null;
    return send(res, 200, { ...user, role: user.id === "usr_1" ? state.role : user.role });
  }
  if (req.method === "GET" && path === "/v1/audit-events") {
    const action = url.searchParams.get("action");
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const rows = state.auditEvents.filter((e) => !action || e.action === action);
    return send(res, 200, rows.slice(offset, offset + limit));
  }
  return send(res, 404, err("not_found", "tidak ada"));
}

/** Phase 26 endpoints (BR-57). Rows are full `FollowupDetailOut` objects. */
function handleFollowups(req, res, json, path, url) {
  const people = [...state.users].filter((u) => !u.disabled_at && (u.id === "usr_1" ? state.role : u.role) !== "viewer");
  const person = (userId) => people.map(({ id, email }) => ({ id, email })).find((u) => u.id === userId);
  if (req.method === "GET" && path === "/v1/followups/assignees") {
    if (state.role === "viewer") return send(res, 403, FORBIDDEN);
    return send(res, 200, people.map(({ id, email }) => ({ id, email })));
  }
  if (req.method === "GET" && path === "/v1/followups") {
    const q = url.searchParams;
    const mine = q.get("assignee");
    if (state.failFollowups > 0 && mine !== "me") {
      state.failFollowups -= 1;
      return send(res, 500, err("internal", "galat tiruan"));
    }
    if (mine !== "me" || q.get("limit") !== "1") state.lastFollowupQuery = url.search;
    const scan = q.get("scan_id") && state.scans.get(q.get("scan_id"));
    const rows = state.followups.filter(
      (f) =>
        (!q.get("source") || f.source === q.get("source")) &&
        (!q.get("dataset_id") || f.dataset_id === q.get("dataset_id")) &&
        (!q.get("scan_id") || (f.source === "scan" && f.dataset_id === scan?.dataset_id)) &&
        (!q.has("status") || q.getAll("status").includes(f.status)) &&
        (!q.has("kind") || q.getAll("kind").includes(f.kind)) &&
        (!mine || (mine === "none" ? !f.assignee : f.assignee?.id === (mine === "me" ? "usr_1" : mine))),
    );
    const offset = Number(q.get("offset") ?? 0);
    const items = rows.slice(offset, offset + Number(q.get("limit") ?? 50)).map((f) => ({ ...f, events: undefined }));
    return send(res, 200, { total: rows.length, items });
  }
  const f = state.followups.find((x) => path === `/v1/followups/${x.id}`);
  if (!f) return send(res, 404, err("not_found", "tindak lanjut tidak ada"));
  if (req.method === "GET") return send(res, 200, f);
  if (req.method !== "PATCH") return send(res, 404, err("not_found", "tidak ada"));
  const body = json();
  if (body.version !== f.version) return send(res, 409, err("followup_changed", "tindak lanjut sudah diubah; muat ulang dulu"));
  const before = { status: f.status, assignee: f.assignee };
  if ("assignee_id" in body) {
    if (body.assignee_id && !person(body.assignee_id)) return send(res, 422, err("assignee_invalid", "penanggung jawab harus akun editor atau admin yang aktif"));
    f.assignee = body.assignee_id ? { ...person(body.assignee_id), can_act: true } : null;
  }
  if (body.status && body.status !== f.status) Object.assign(f, { status: body.status, reopened: false });
  f.version += 1;
  f.updated_at = iso();
  f.events.unshift({ at: iso(), actor: { id: "usr_1", email: "uji@example.com" }, status_before: before.status, status_after: f.status, assignee_before: before.assignee, assignee_after: f.assignee, note: body.note ?? null });
  return send(res, 200, f);
}

/** Gate policy of a dataset (F-L06), with the server's refusals and its one-time secret. */
function handleGatePolicy(req, res, json, datasetId) {
  if (!state.datasets.has(datasetId)) return send(res, 404, err("not_found", `dataset ${datasetId} tidak ada`));
  const current = state.gatePolicies[datasetId];
  const base = { dataset_id: datasetId, threshold: null, on_rejected: "warn", webhook_url: null, notify_on: ["warn", "block"], updated_at: null, updated_by: null, webhook_secret: null };
  if (req.method === "GET") {
    if (state.failGateReads > 0) {
      state.failGateReads -= 1;
      return send(res, 500, err("internal", "galat tiruan"));
    }
    return send(res, 200, { ...base, ...current });
  }
  if (state.failGateSaves > 0) {
    state.failGateSaves -= 1;
    return req.socket.destroy();
  }
  const body = json();
  state.lastGatePolicy = body;
  const invalid = (field, msg) => send(res, 422, err("validation", "permintaan tidak sah", [{ loc: ["body", field], msg }]));
  if (body.threshold !== null && body.threshold < 0.01) return invalid("threshold", "Input should be greater than or equal to 0.01");
  if (body.threshold > 1) return invalid("threshold", "Input should be less than or equal to 1");
  if (body.webhook_url && !body.webhook_url.startsWith("https://")) return invalid("webhook_url", "Value error, webhook harus https (http hanya untuk localhost)");
  if (body.webhook_url?.includes("//10.")) return send(res, 422, err("webhook_blocked", "webhook tidak boleh mengarah ke alamat lokal atau privat"));
  const issued = body.webhook_url && !current?.webhook_url ? `rahasia-uji-${++state.seq}` : null;
  state.gatePolicies[datasetId] = { ...body, updated_at: iso(), updated_by: "usr_1" };
  return send(res, 200, { ...base, ...state.gatePolicies[datasetId], webhook_secret: issued });
}

/** Writes a viewer may not make (BR-74); own tokens, feedback and simulations stay open. */
function viewerRefused(method, path) {
  if (state.role !== "viewer" || method === "GET") return false;
  return !/^\/v1\/(auth\/logout|tokens(\/.*)?|scans\/[^/]+\/(feedback|simulate))$/.test(path);
}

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
    // Phase 20 time-series uploads (screens 07–09); each read of a dataset's upload list moves
    // queued uploads one step (queued → running → done or failed).
    assessments: new Map(),
    // G10 hooks for screens 07–09: next N reads of the catalogue / dataset view answer 500, next N
    // `POST /v1/assessments` answer 503, previews answer 413 `preview_too_large`, and whether the
    // instance has a source link template (`CETERIS_SOURCE_DATASET_URL`).
    tsFailCatalog: 0,
    tsFailDetail: 0,
    tsQueueDown: 0,
    tsPreviewTooLarge: false,
    tsSourceUrl: true,
    // G10-26: the export leaves `unit` empty for `sint-pdb`; the series is still assessed and
    // carries the `unit_missing` source signal.
    tsUnitMissing: false,
    // G10-27: fixed step between observations of `sint-ekspor` (`period_step`, report 1.2).
    tsPeriodStep: 1,
    // Phase 21 hooks: next N `GET /priorities` answer 500; next `POST /simulate` answers this
    // error code (503 `model_unavailable` or 409 `profile_unavailable`).
    failPriorities: 0,
    simulateError: null,
    // Phase 23 (screens 10 and 11): role of the test user, the other accounts and the audit events,
    // and the next N `GET /v1/me` or `PATCH /v1/users/{id}` calls that get no answer.
    role: "editor",
    users: [
      { id: "usr_1", email: "uji@example.com", created_at: "2026-12-01T02:00:00Z", disabled_at: null },
      { id: "usr_2", email: "analis@example.com", role: "editor", created_at: "2026-12-02T02:00:00Z", disabled_at: null },
      { id: "usr_3", email: "lama@example.com", role: "viewer", created_at: "2026-12-03T02:00:00Z", disabled_at: "2026-12-10T02:00:00Z" },
    ],
    auditEvents: AUDIT_EVENTS,
    failMe: 0,
    failUserPatch: 0,
    // Phase 24: next N reads of the explanation or the column profile answer 500;
    // `columnProfile: false` is a scan from before Phase 24; `sessions` are other web sessions.
    failExplanation: 0,
    failColumns: 0,
    columnProfile: true,
    // Phase 25: PII marks per column (`null` is a profile from before Phase 25), next N drift reads
    // that answer 500, and `drift: "none"` for two scans without a marked column.
    pii: { customer_id: [{ kind: "nik", basis: "content" }], wilayah: [{ kind: "address", basis: "name" }] },
    failDrift: 0,
    drift: "some",
    sessions: [],
    // Phase 26: follow-ups are set by the tests (see `followup` in helpers.ts); next N reads of the
    // list answer 500, and the filters of the last list read.
    followups: [],
    failFollowups: 0,
    lastFollowupQuery: null,
    // Phase 26, screen 13: stored gate policies by dataset, next N reads that answer 500, next N
    // saves that get no answer, and the body of the last save.
    gatePolicies: {},
    failGateReads: 0,
    failGateSaves: 0,
    lastGatePolicy: null,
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
const FORBIDDEN = err("forbidden", "peran akun tidak mengizinkan tindakan ini");

/** BR-46 effort table (`ceteris.recovery.EFFORT`). */
const EFFORT = { duplicate_exact: "rendah", missing: "sedang", duplicate_conflict: "sedang", outlier: "sedang", label_noise: "tinggi" };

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

/** `GET /columns` (BR-18): the numbers of Contoh 8 for `pendapatan`, the rest is illustrative. */
const NO_STATS = { mean: null, std: null, q1: null, median: null, q3: null };
const COLUMNS = [
  { name: "customer_id", role: "dropped", kind: "numeric", dropped_reason: "id_column_dropped", missing_pct: 0, n_unique: 60, outlier_pct: null, ...NO_STATS, stats_hidden: "dropped", leakage_suspected: false },
  { name: "pendapatan", role: "feature", kind: "numeric", dropped_reason: null, missing_pct: 16.666666666666668, n_unique: 25, outlier_pct: 4, mean: 16, std: 18.439088914585774, q1: 7, median: 13, q3: 19, stats_hidden: null, leakage_suspected: false },
  { name: "jumlah_anak", role: "feature", kind: "numeric", dropped_reason: null, missing_pct: 8.2, n_unique: 5, outlier_pct: 0, ...NO_STATS, stats_hidden: "too_few_unique", leakage_suspected: false },
  { name: "wilayah", role: "feature", kind: "categorical", dropped_reason: null, missing_pct: 0, n_unique: 34, outlier_pct: null, ...NO_STATS, stats_hidden: "not_numeric", leakage_suspected: false },
  { name: "class", role: "target", kind: "categorical", dropped_reason: null, missing_pct: 0, n_unique: 2, outlier_pct: null, ...NO_STATS, stats_hidden: "target", leakage_suspected: false },
];

const marks = (name) => (state.pii ? (state.pii[name] ?? []) : null);
const columnsWithPii = () =>
  COLUMNS.map((c) => {
    const pii = marks(c.name);
    return pii?.length && c.kind === "numeric" && c.role === "feature" ? { ...c, ...NO_STATS, stats_hidden: "pii", pii } : { ...c, pii };
  });

/** `GET /drift` (BR-68): Contoh 9 for `pendapatan`, the rest is illustrative; marked columns first. */
function drift(scan, before) {
  const of = (name, values = {}) => ({ ...COLUMNS.find((c) => c.name === name), name, pii: [], ...values });
  const row = (name, a, b, changes, notes = [], numbers = {}) => ({
    name, before: a, after: b, changes, notes, missing_diff: a && b ? b.missing_pct - a.missing_pct : null, median_shift: null, iqr_ratio: null, ...numbers,
  });
  const same = (name, notes) => row(name, of(name), of(name), [], notes);
  const base = { missing_pct: 10, q1: 4, median: 6, q3: 8 };
  const changed = state.drift === "some";
  const columns = changed
    ? [
        row("pendapatan", of("pendapatan", base), of("pendapatan", { missing_pct: 16, q1: 5, median: 9, q3: 10 }), ["missing_changed", "median_shifted"], [], { median_shift: 0.75, iqr_ratio: 1.25 }),
        row("kode_pos", null, of("wilayah", { name: "kode_pos", missing_pct: 0, n_unique: 12 }), ["column_added"]),
        same("customer_id", ["distribution_unavailable"]),
        same("jumlah_anak", ["distribution_unavailable"]),
        row("tanggal_daftar", of("wilayah", { name: "tanggal_daftar", kind: "datetime" }), of("wilayah", { name: "tanggal_daftar", kind: "datetime" }), [], ["missing_only"]),
        same("wilayah", []),
        same("class", []),
      ]
    : [same("customer_id", ["distribution_unavailable"]), same("pendapatan", []), same("wilayah", []), same("class", [])];
  const side = (s, n_rows) => ({ scan_id: s.id, created_at: s.created_at, n_rows, column_profile_version: "c2" });
  return { dataset_id: scan.dataset_id, drift_version: "d1", before: side(before, 2000), after: side(scan, 2100), n_changed: changed ? 2 : 0, columns };
}

/** `GET /explanation` (BR-66), same order and codes as `server/ceteris_server/explain.py`. */
function explanation(r, withColumns) {
  const empty = { interval_90: null, threshold: null, noise_floor: null, minimum: null, issue_type: null, rows_affected_pct: null, observed_or_estimated: null, recovery_potential: null, column: null, columns: null, count: null, details: null };
  const items = [];
  const add = (section, code, values = {}) => items.push({ section, code, values: { ...empty, ...values } });
  const warnings = r.input_warnings.map((w) => w.split(": "));
  const { threshold, noise_floor_estimated: noise_floor } = r.status;
  for (const code of r.status.reasons) {
    const column = code === "target_leakage" ? (warnings.find(([c]) => c === "target_leakage_suspected")?.[1] ?? null) : null;
    add("status", code, { interval_90: r.estimate.interval_90, threshold, column });
  }
  add("threshold", "threshold_minimum", { threshold, noise_floor, minimum: 0.01 });
  const [top] = r.findings;
  if (top) add("findings", "top_finding", { issue_type: top.issue_type, rows_affected_pct: top.rows_affected_pct, observed_or_estimated: top.observed_or_estimated, recovery_potential: top.recovery_potential });
  else add("findings", "no_findings");
  const share = (name, pct) => ({ name, pct, pii: state.pii ? Boolean(marks(name)?.length) : null });
  if (withColumns) {
    add("columns", "most_missing", { columns: [share("pendapatan", 16.666666666666668), share("jumlah_anak", 8.2)] });
    add("columns", "most_outliers", { columns: [share("pendapatan", 4)] });
  } else add("columns", "column_profile_unavailable");
  for (const [code, detail] of warnings) if (code !== "target_leakage_suspected") add("limits", code, { count: 1, details: [detail] });
  return { scan_id: r.scan_id, experimental: r.model.experimental, condition: r.condition, items };
}

const byName = (name) => (name.includes("anonim") ? null : name.includes("rekan") ? "analis@example.com" : "uji@example.com");

/** `GET /v1/catalog` (BR-67): scans and time series in one list, newest first. */
function catalogRows(params) {
  const level = params.get("level");
  const freshness = params.get("freshness");
  const status = params.get("status");
  const type = params.get("type");
  const rows = [];
  if (type !== "timeseries" && !level && !freshness) {
    for (const d of state.datasets.values()) {
      const scans = [...state.scans.values()].filter((s) => s.dataset_id === d.id).reverse();
      const scan = scans.find((s) => s.status === "done") ?? scans[0];
      if (!scan) continue;
      const r = scan.status === "done" ? report(scan.id, scan.scenario) : null;
      if (status && r?.status.value !== status) continue;
      rows.push({ type: "scan", id: d.id, name: d.name, uploaded_by: byName(d.name), updated_at: scan.created_at, experimental: r?.model.experimental ?? true, scan: { scan_id: scan.id, scan_status: scan.status, status_value: r?.status.value ?? null }, timeseries: null });
    }
  }
  if (type !== "scan" && !status) {
    const ids = new Set([...state.assessments.values()].filter((a) => a.status === "done").map((a) => a.dataset_id));
    for (const v of [...ids].map(datasetView)) {
      if (level && !v.series.some((x) => x.trust.level === level)) continue;
      if (freshness && !v.series.some((x) => x.freshness.value === freshness)) continue;
      rows.push({ type: "timeseries", id: v.dataset_id, name: v.name, uploaded_by: byName(v.dataset_id), updated_at: v.last_assessed_at, experimental: true, scan: null, timeseries: { n_series: v.n_series, n_terlambat: v.n_terlambat, levels: v.levels } });
    }
  }
  const q = (params.get("q") ?? "").toLowerCase();
  const offset = Number(params.get("offset") ?? 0);
  return rows
    .filter((x) => x.id.toLowerCase().includes(q) || (x.name ?? "").toLowerCase().includes(q))
    .filter((x) => params.get("mine") !== "true" || x.uploaded_by === "uji@example.com")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id.localeCompare(a.id))
    .slice(offset, offset + Number(params.get("limit") ?? 50));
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

// --- Phase 20: time-series uploads, catalogue and dataset view (illustrative, Contoh 6) ---

const PREVIEW_SERIES = [
  { series_key: { indicator_id: "sint-ekspor", geo_id: "IDN", commodity_id: null, unit: "juta USD" }, frequency: "quarterly", frequency_source: "period", n_obs: 12, n_missing: 0, first_period: "2022-Q1", last_period: "2024-Q4" },
  { series_key: { indicator_id: "sint-harga", geo_id: "ID-JB", commodity_id: "beras-medium", unit: "rupiah/kg" }, frequency: "monthly", frequency_source: "period", n_obs: 7, n_missing: 0, first_period: "2026-02", last_period: "2026-08" },
  { series_key: { indicator_id: "sint-pdb", geo_id: "IDN", commodity_id: null, unit: "persen" }, frequency: null, frequency_source: null, n_obs: 12, n_missing: 1, first_period: "2010-S1", last_period: "2015-S2" },
];

const UNIT_MISSING = { code: "unit_missing", detail: "satuan kosong di berkas ekspor; pencilan antarwilayah tidak dinilai" };

/** Applies the `tsUnitMissing` hook to a preview or assessed series. */
function unitHook(s) {
  if (!state.tsUnitMissing || s.series_key.indicator_id !== "sint-pdb") return s;
  const out = { ...s, series_key: { ...s.series_key, unit: "" } };
  if ("source_signals" in s) out.source_signals = [UNIT_MISSING];
  return out;
}

const PARAMETERS = { min_obs: 8, spike_window: 4, z_threshold: 3.5, min_segment: 4, shift_threshold: 3.0, min_regions: 5, recent_periods: 8 };

/** Freshness inputs the upload lacks, in the order the server reports them (BR-94, BR-96). */
function missingInputs(a, frequency) {
  return [
    frequency ? null : "frequency_unknown",
    a.release_lag_days === null ? "release_lag_unknown" : null,
    a.coverage_confirmed ? null : "coverage_unconfirmed",
  ].filter(Boolean);
}

/** Same rules as the server, on fixed illustrative series (Contoh 6). */
function assessedSeries(a) {
  return assessedSeriesRaw(a)
    .map((s) => ({ ...s, period_step: s.series_key.indicator_id === "sint-ekspor" ? state.tsPeriodStep : 1 }))
    .map(unitHook);
}

function assessedSeriesRaw(a) {
  const base = { source_signals: [], assessment_id: a.id, data_as_of: a.data_as_of, assessed_at: a.finished_at, rule_version: "ts-0.2", parameters: PARAMETERS };
  const freshness = (frequency, fresh) => {
    const missing = missingInputs(a, frequency);
    if (missing.length) return [{ value: "tidak_dinilai", lag_periods: null, source: "ceteris" }, missing];
    return [fresh, []];
  };
  const reasons = (codes) => codes.map((code) => ({ code, source: "ceteris", period: null }));
  const [f0, m0] = freshness("quarterly", { value: "segar", lag_periods: 0, source: "ceteris" });
  const [f1, m1] = freshness("monthly", { value: "terlambat", lag_periods: 2, source: "ceteris" });
  const [f2, m2] = freshness(a.frequency, { value: "segar", lag_periods: 0, source: "ceteris" });
  const stale = f1.value === "terlambat" ? [{ code: "stale", source: "ceteris", period: "2026-10" }] : [];
  return [
    { ...base, series_key: PREVIEW_SERIES[0].series_key, frequency: "quarterly", frequency_source: "period", n_obs: 12, n_missing: 0,
      first_period: "2022-Q1", last_period: "2024-Q4", freshness: f0,
      findings: [{ kind: "spike", period: "2024-Q3", score: 9.44, shift: null, region: null }],
      trust: { level: "perlu_ditinjau", reasons: [{ code: "spike", source: "ceteris", period: "2024-Q3" }, ...reasons(m0)] } },
    { ...base, series_key: PREVIEW_SERIES[1].series_key, frequency: "monthly", frequency_source: "period", n_obs: 7, n_missing: 0,
      first_period: "2026-02", last_period: "2026-08", freshness: f1, findings: [],
      trust: { level: "perlu_ditinjau", reasons: [...stale, { code: "too_short", source: "ceteris", period: null }, ...reasons(m1)] } },
    { ...base, series_key: PREVIEW_SERIES[2].series_key, frequency: a.frequency, frequency_source: a.frequency ? "uploader" : null, n_obs: 12, n_missing: 1,
      first_period: "2010-S1", last_period: "2015-S2", freshness: f2, findings: [],
      trust: m2.length ? { level: "tidak_dinilai", reasons: reasons(m2) } : { level: "tanpa_temuan", reasons: [] } },
  ];
}

function formField(text, name) {
  return new RegExp(`name="${name}"\r\n\r\n([^\r\n]*)`).exec(text)?.[1];
}
function fileNames(text) {
  return [...text.matchAll(/name="files"; filename="([^"]*)"/g)].map((m) => m[1]);
}
function rejectFiles(names) {
  if (names.length === 0) return [422, err("input_contract", "BR-90 no_files: unggahan tidak berisi berkas")];
  const bad = names.find((n) => !n.toLowerCase().endsWith(".csv"));
  if (bad) return [415, err("input_contract", "BR-90 format_unsupported", [bad])];
  const rejected = names.find((n) => n.includes("tolak"));
  if (rejected) {
    const reason = `BR-90 missing_columns: ${rejected}: observation_id, period, value`;
    return [422, err("input_contract", reason, [reason])];
  }
  return null;
}

function assessmentOut(a) {
  const done = a.status === "done";
  return {
    id: a.id,
    status: a.status,
    source: {
      system: "terusan", ingest: "manual_upload", dataset_id: a.dataset_id, data_as_of: a.data_as_of,
      release_lag_days: a.release_lag_days, coverage_confirmed: a.coverage_confirmed, uploaded_at: a.created_at,
      files: a.files.map((name) => ({ name, sha256: done ? "0".repeat(64) : null, rows: done ? 25 : null })),
      duplicates_dropped: done ? 3 : null,
    },
    frequency: a.frequency,
    series: done ? PREVIEW_SERIES.map(unitHook) : [],
    error: a.status === "failed" ? err("input_contract", "BR-90 duplicate_period", ["BR-90 duplicate_period: sint-harga/ID-JB 2026-05: o1, o2"]).error : null,
    created_at: a.created_at, started_at: a.started_at, finished_at: a.finished_at,
  };
}

function advanceAssessment(a) {
  if (a.status === "queued") Object.assign(a, { status: "running", started_at: iso() });
  else if (a.status === "running") Object.assign(a, { status: a.files.some((n) => n.includes("ganda")) ? "failed" : "done", finished_at: iso() });
}

function datasetView(datasetId) {
  const rows = [...state.assessments.values()].filter((a) => a.dataset_id === datasetId);
  if (rows.length === 0) return null;
  // Newest per series = newest data date, then newest upload (ADR 0035 K4, G10 decision).
  const done = rows
    .filter((a) => a.status === "done")
    .sort((x, y) => y.data_as_of.localeCompare(x.data_as_of) || y.created_at.localeCompare(x.created_at) || y.id.localeCompare(x.id));
  const latest = done[0];
  const seen = new Map();
  for (const a of done) for (const s of assessedSeries(a)) {
    const key = JSON.stringify(s.series_key);
    if (!seen.has(key)) seen.set(key, s);
  }
  const finished = [...done].sort((x, y) => (y.finished_at ?? "").localeCompare(x.finished_at ?? ""));
  const order = ["perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"];
  // Same order as the API: level, then series key.
  const key = (s) => [s.series_key.indicator_id, s.series_key.geo_id, s.series_key.commodity_id ?? "", s.series_key.unit].join("|");
  const series = [...seen.values()].sort(
    (x, y) => order.indexOf(x.trust.level) - order.indexOf(y.trust.level) || key(x).localeCompare(key(y)),
  );
  const levels = Object.fromEntries(order.map((l) => [l, series.filter((s) => s.trust.level === l).length]));
  return {
    dataset_id: datasetId,
    name: finished.find((a) => a.dataset_name)?.dataset_name ?? null,
    source_url: state.tsSourceUrl ? `https://sumber.contoh/dataset/${encodeURIComponent(datasetId)}` : null,
    n_uploads: new Set([...seen.values()].map((s) => s.assessment_id)).size,
    n_series: series.length,
    levels,
    n_terlambat: series.filter((s) => s.freshness.value === "terlambat").length,
    last_assessed_at: finished[0]?.finished_at ?? null,
    data_as_of: latest?.data_as_of ?? null,
    rule_version: latest ? "ts-0.2" : null,
    parameters: latest ? PARAMETERS : null,
    experimental: true,
    series,
  };
}

function handleTimeSeries(req, res, text, path, url) {
  if (req.method === "POST" && path === "/v1/assessments/preview") {
    const names = fileNames(text);
    const rejected = rejectFiles(names);
    if (rejected) return send(res, ...rejected);
    if (state.tsPreviewTooLarge) return send(res, 413, err("preview_too_large", "pratinjau dibatasi 20 MB; unggahan tetap bisa dikirim"));
    const frequency = formField(text, "frequency") || null;
    const series = PREVIEW_SERIES.map(unitHook).map((s) => (s.frequency || !frequency ? s : { ...s, frequency, frequency_source: "uploader" }));
    return send(res, 200, { files: names.map((name) => ({ name, sha256: "0".repeat(64), rows: 25 })), duplicates_dropped: 3, series });
  }
  if (req.method === "POST" && path === "/v1/assessments") {
    if (state.tsQueueDown > 0) {
      state.tsQueueDown -= 1;
      return send(res, 503, err("unavailable", "antrian penilaian tidak tersedia; coba lagi"));
    }
    // Same order as the API: form fields are checked before the files (`_check_upload_fields`).
    const datasetId = formField(text, "dataset_id");
    const datasetName = formField(text, "dataset_name") ?? "";
    if (datasetId === "unggah" || (datasetId && datasetId.length > 64)) {
      return send(res, 422, err("validation", "permintaan tidak sah", [{ loc: ["body", "dataset_id"], msg: "ID dataset tidak diterima" }]));
    }
    if (datasetName.length > 200 || [...datasetName].some((c) => c.charCodeAt(0) < 32)) {
      return send(res, 422, err("validation", "permintaan tidak sah", [{ loc: ["body", "dataset_name"], msg: "nama dataset memuat karakter kendali" }]));
    }
    const names = fileNames(text);
    const rejected = rejectFiles(names);
    if (rejected) return send(res, ...rejected);
    const asOf = formField(text, "data_as_of");
    if (!datasetId || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(datasetId) || !asOf) {
      return send(res, 422, err("validation", "permintaan tidak sah", [{ loc: ["body", datasetId ? "data_as_of" : "dataset_id"], msg: "Field required" }]));
    }
    const lag = formField(text, "release_lag_days");
    const a = {
      id: id("asm"), dataset_id: datasetId, dataset_name: formField(text, "dataset_name") || null, data_as_of: asOf,
      release_lag_days: lag ? Number(lag) : null, coverage_confirmed: formField(text, "coverage_confirmed") === "true",
      frequency: formField(text, "frequency") || null, files: names, status: "queued",
      created_at: iso(), started_at: null, finished_at: null,
    };
    state.assessments.set(a.id, a);
    return send(res, 202, assessmentOut(a));
  }
  let m = /^\/v1\/assessments\/([^/]+)$/.exec(path);
  if (req.method === "GET" && m) {
    const a = state.assessments.get(decodeURIComponent(m[1]));
    return a ? send(res, 200, assessmentOut(a)) : send(res, 404, err("not_found", "penilaian tidak ada"));
  }
  if (req.method === "GET" && path === "/v1/source-datasets") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const level = url.searchParams.get("level");
    const freshness = url.searchParams.get("freshness");
    const ids = [...new Set([...state.assessments.values()].filter((a) => a.status === "done").map((a) => a.dataset_id))];
    let rows = ids.map(datasetView).filter(Boolean);
    if (q) rows = rows.filter((r) => r.dataset_id.toLowerCase().includes(q) || (r.name ?? "").toLowerCase().includes(q));
    if (level) rows = rows.filter((r) => r.series.some((s) => s.trust.level === level));
    if (freshness) rows = rows.filter((r) => r.series.some((s) => s.freshness.value === freshness));
    rows.sort((x, y) => (y.last_assessed_at ?? "").localeCompare(x.last_assessed_at ?? ""));
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? rows.length);
    return send(res, 200, rows.slice(offset, offset + limit).map((r) => {
      const row = { ...r };
      for (const key of ["rule_version", "parameters", "experimental", "series"]) delete row[key];
      return row;
    }));
  }
  m = /^\/v1\/source-datasets\/([^/]+)(\/assessments)?$/.exec(path);
  if (req.method === "GET" && m) {
    const datasetId = decodeURIComponent(m[1]);
    if (m[2]) {
      const rows = [...state.assessments.values()].filter((a) => a.dataset_id === datasetId).sort((x, y) => y.created_at.localeCompare(x.created_at) || y.id.localeCompare(x.id));
      const out = rows.map(assessmentOut);
      rows.forEach(advanceAssessment);
      return send(res, 200, out.slice(0, Number(url.searchParams.get("limit") ?? out.length)));
    }
    if (state.tsFailDetail > 0) {
      state.tsFailDetail -= 1;
      return send(res, 500, err("internal", "galat tiruan"));
    }
    const view = datasetView(datasetId);
    return view ? send(res, 200, view) : send(res, 404, err("not_found", "dataset sumber belum pernah diunggah"));
  }
  return false;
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
      lastFollowupQuery: state.lastFollowupQuery,
      lastGatePolicy: state.lastGatePolicy,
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
    if (state.failMe > 0) {
      state.failMe -= 1;
      return req.socket.destroy(); // no HTTP response: the role stays unknown
    }
    return send(res, 200, { id: "usr_1", email: "uji@example.com", role: state.role }, { "x-request-id": "mock" });
  }
  if (viewerRefused(req.method, path)) return send(res, 403, FORBIDDEN);
  if (path.startsWith("/v1/followups")) return handleFollowups(req, res, json, path, url);
  if (path.startsWith("/v1/users") || path === "/v1/audit-events") return handleAdmin(req, res, json, path, url);
  if (path === "/v1/tokens" && req.method === "GET") {
    const session = { id: "tok_1", name: "sesi web", prefix: "ctr_mock", kind: "session", created_at: iso(), expires_at: iso(12 * 3600 * 1000), last_used_at: iso(), current: true };
    return send(res, 200, [session, ...state.sessions, ...state.tokens]);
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
    state.tokens.push({ id: tokenId, name: body.name, prefix: secret.slice(0, 12), kind: "api", created_at: iso(), expires_at: null, last_used_at: null, current: false });
    return send(res, 201, { id: tokenId, token: secret, prefix: secret.slice(0, 12), kind: "api", expires_at: null });
  }
  let t = /^\/v1\/tokens\/([^/]+)$/.exec(path);
  if (t && req.method === "DELETE") {
    const kept = (rows) => rows.filter((tok) => tok.id !== decodeURIComponent(t[1]));
    const before = state.tokens.length + state.sessions.length;
    state.tokens = kept(state.tokens);
    state.sessions = kept(state.sessions);
    if (state.tokens.length + state.sessions.length === before) return send(res, 404, err("not_found", "token tidak ada"));
    res.writeHead(204);
    return res.end();
  }
  if (req.method === "GET" && path === "/v1/catalog") {
    if (state.tsFailCatalog > 0) {
      state.tsFailCatalog -= 1;
      return send(res, 500, err("internal", "galat tiruan"));
    }
    return send(res, 200, catalogRows(url.searchParams));
  }
  if (path.startsWith("/v1/assessments") || path.startsWith("/v1/source-datasets")) {
    if (handleTimeSeries(req, res, text, path, url) !== false) return;
    return send(res, 404, err("not_found", "tidak ada"));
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
  m = /^\/v1\/datasets\/([^/]+)\/gate-policy$/.exec(path);
  if (m && (req.method === "GET" || req.method === "PUT")) return handleGatePolicy(req, res, json, decodeURIComponent(m[1]));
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
  m = /^\/v1\/scans\/([^/]+)(\/report|\/feedback|\/priorities|\/simulate|\/columns|\/explanation|\/drift)?$/.exec(path);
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
    if ((m[2] === "/columns" || m[2] === "/explanation") && req.method === "GET") {
      if (scan.status !== "done") return send(res, 409, err("not_ready", `scan berstatus ${scan.status}`));
      const hook = m[2] === "/columns" ? "failColumns" : "failExplanation";
      if (state[hook] > 0) {
        state[hook] -= 1;
        return send(res, 500, err("internal", "galat tiruan"));
      }
      if (m[2] === "/explanation") return send(res, 200, explanation(report(scan.id, scan.scenario), state.columnProfile));
      if (!state.columnProfile) return send(res, 404, err("column_profile_unavailable", "profil kolom tidak tersedia untuk scan ini"));
      return send(res, 200, { scan_id: scan.id, version: state.pii ? "c2" : "c1", columns: columnsWithPii() });
    }
    if (m[2] === "/drift" && req.method === "GET") {
      if (scan.status !== "done") return send(res, 409, err("not_ready", `scan berstatus ${scan.status}`));
      if (state.failDrift > 0) {
        state.failDrift -= 1;
        return send(res, 500, err("internal", "galat tiruan"));
      }
      const against = url.searchParams.get("against");
      const done = [...state.scans.values()]
        .filter((s) => s.dataset_id === scan.dataset_id && s.status === "done" && s.id !== scan.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
      const before = against ? done.find((s) => s.id === against) : done[0];
      if (!before) return send(res, 404, err("drift_no_previous", "belum ada scan selesai sebelum scan ini"));
      if (!state.columnProfile) return send(res, 404, err("column_profile_unavailable", "profil kolom tidak tersedia"));
      return send(res, 200, drift(scan, before));
    }
    if (m[2] === "/priorities" && req.method === "GET") {
      if (scan.status !== "done") return send(res, 409, err("not_ready", `scan berstatus ${scan.status}`));
      if (state.failPriorities > 0) {
        state.failPriorities -= 1;
        return send(res, 500, err("internal", "galat tiruan"));
      }
      const efforts = url.searchParams.getAll("effort");
      if (efforts.some((e) => !Object.values(EFFORT).includes(e))) return send(res, 422, err("validation", "effort tidak dikenal"));
      const findings = report(scan.id, scan.scenario)
        .findings.map((f) => ({
          issue_type: f.issue_type,
          rows_affected_pct: f.rows_affected_pct,
          observed_or_estimated: f.observed_or_estimated,
          recovery_potential: f.recovery_potential,
          effort: EFFORT[f.issue_type],
        }))
        .filter((f) => !efforts.length || efforts.includes(f.effort));
      return send(res, 200, { scan_id: scan.id, effort_table_version: "effort-1", findings });
    }
    if (m[2] === "/simulate" && req.method === "POST") {
      if (scan.status !== "done") return send(res, 409, err("not_ready", `scan berstatus ${scan.status}`));
      if (state.simulateError) {
        const code = state.simulateError;
        state.simulateError = null;
        return send(res, code === "model_unavailable" ? 503 : 409, err(code, "galat tiruan"));
      }
      const base = report(scan.id, scan.scenario);
      const fixes = json().fixes ?? [];
      const present = new Set(base.findings.map((f) => f.issue_type));
      if (!fixes.length || fixes.some((f) => !present.has(f.issue_type) || f.fraction < 0 || f.fraction > 1)) {
        return send(res, 422, err("validation", "fixes tidak sah"));
      }
      // Stand-in numbers: every fixed share lowers the estimate a little (the real rule is BR-47).
      const delta = Math.round((base.estimate.delta - 0.02 * fixes.reduce((a, f) => a + f.fraction, 0)) * 1e6) / 1e6;
      const interval = [Math.round((delta - 0.019) * 1e6) / 1e6, Math.round((delta + 0.019) * 1e6) / 1e6];
      const ood = base.status.reasons.includes("ood_high");
      const [value, reasons] = ood
        ? ["tidak_yakin", ["ood_high"]]
        : interval[0] > 0.01
          ? ["material", ["interval_above_threshold"]]
          : interval[1] < 0.01
            ? ["tidak_material", ["interval_below_threshold"]]
            : ["tidak_yakin", ["interval_crosses_threshold"]];
      return send(res, 200, {
        scan_id: scan.id,
        label: "simulasi",
        experimental: true,
        model_version: base.model.version,
        fixes,
        estimate: { delta, interval_90: interval, ood_score: base.estimate.ood_score },
        status: { value, threshold: base.status.threshold, reasons },
        baseline: { delta: base.estimate.delta, interval_90: base.estimate.interval_90, status_value: base.status.value },
        condition: CONDITION,
      });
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
