"use client";

/**
 * Role of the signed-in account for the UI (ui-design.md 4.15). The server enforces every
 * permission (BR-74); this only hides actions it would refuse. `null` means the role is unknown
 * (`GET /v1/me` got no answer): write actions stay visible and the admin menu does not show.
 */
import { createContext, useContext } from "react";

import type { Role } from "@/lib/admin-catalog";

const RoleContext = createContext<Role | null>(null);

export function RoleProvider({ role, children }: { role: Role | null; children: React.ReactNode }) {
  return <RoleContext value={role}>{children}</RoleContext>;
}

export function useRole(): Role | null {
  return useContext(RoleContext);
}

/** Renders its children unless the account is a viewer. */
export function CanWrite({ children }: { children: React.ReactNode }) {
  return useRole() === "viewer" ? null : children;
}
