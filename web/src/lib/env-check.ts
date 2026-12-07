/**
 * Start-up environment check for the Node.js server (W-02), loaded only by `register` in
 * `src/instrumentation.ts` under the Node.js runtime.
 */
import { envProblems } from "@/lib/env";
import { logEvent } from "@/lib/log";

export function checkEnvironment(): void {
  const problems = envProblems();
  if (problems.length === 0) return;
  logEvent("error", "web.env_invalid", { problems: problems.join("; ") });
  if (process.env.NODE_ENV === "production") {
    // Throwing in `register` only fails each request while the process keeps listening; exit
    // instead so the container stops visibly and its health check never passes.
    process.exit(1);
  }
}
