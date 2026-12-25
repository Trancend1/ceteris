/**
 * `/pengguna`: screen 10 Pengguna (ui-design.md 4.13), admin only. The API decides who may read the
 * accounts: a 403 becomes the no-access page.
 */
import type { Metadata } from "next";

import { NoAccess } from "@/components/no-access";
import { expireOn401, failureOf, loadMe, serverSession } from "@/lib/server-session";

import { UserManager } from "./user-manager";

export const metadata: Metadata = { title: "Pengguna · Ceteris" };

export default async function UsersPage() {
  const { api, path } = await serverSession();
  const [me, result] = await Promise.all([loadMe(), api.GET("/v1/users").catch(() => null)]);
  expireOn401(path, result);
  if (result?.response.status === 403) return <NoAccess title="Pengguna" />;
  const users = result?.data ?? null;
  return <UserManager users={users} ownId={me?.id ?? null} failure={users ? null : failureOf(result)} />;
}
