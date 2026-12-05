// Minimal stand-in for the Ceteris `/v1` API used by the BFF tests (no real data, no secrets).
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_API_PORT ?? 3199);
const TOKEN = "ctr_mock-session-token";
const PASSWORD = "kata-sandi-uji-12";
const revoked = new Set();

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

const unauthorized = { error: { code: "unauthorized", message: "butuh token bearer", details: [] } };

createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    const auth = req.headers.authorization ?? "";
    const authed = auth === `Bearer ${TOKEN}` && !revoked.has(TOKEN);
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);

    if (url.pathname === "/v1/health") return send(res, 200, { status: "ok" });
    if (req.method === "POST" && url.pathname === "/v1/auth/login") {
      const body = raw ? JSON.parse(raw) : {};
      if (body.password !== PASSWORD) return send(res, 401, unauthorized);
      revoked.delete(TOKEN);
      const expires = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
      return send(res, 201, {
        id: "tok_1",
        token: TOKEN,
        prefix: "ctr_mock",
        kind: "session",
        expires_at: expires,
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/auth/logout") {
      if (!authed) return send(res, 401, unauthorized);
      revoked.add(TOKEN);
      res.writeHead(204);
      return res.end();
    }
    if (req.method === "GET" && url.pathname === "/v1/me") {
      if (!authed) return send(res, 401, unauthorized);
      return send(res, 200, { id: "usr_1", email: "uji@example.com" }, { "x-request-id": "mock" });
    }
    if (req.method === "GET" && url.pathname === "/v1/datasets") {
      if (!authed) return send(res, 401, unauthorized);
      return send(res, 200, [], { "x-query": url.search });
    }
    return send(res, 404, { error: { code: "not_found", message: "tidak ada", details: [] } });
  });
}).listen(PORT, "127.0.0.1");
