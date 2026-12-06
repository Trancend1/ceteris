/**
 * Server-side access to `/v1` with the session cookie (ADR 0028 K3). Used by server components
 * and the export route; the token never reaches browser code.
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { serverApi } from "@/lib/api/client";
import { loginUrl, SESSION_COOKIE } from "@/lib/session";

const PATH_HEADER = "x-ceteris-path"; // set by src/proxy.ts

export async function serverSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const path = (await headers()).get(PATH_HEADER) ?? "/";
  return { api: serverApi(token), path };
}

/** 401 from the API: the session is over; come back to `path` after login (ui-design.md 3.2). */
export function sessionExpired(path: string): never {
  redirect(loginUrl(path));
}
