"use client";

/**
 * Number of unfinished tasks of the signed-in account in the sidebar (F-L27, ui-design.md 4.9).
 * Read again on every page change and after a follow-up changes. A failure hides the number; it
 * never ends the session, because the page itself already handles a 401.
 */
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { SidebarMenuBadge } from "@/components/ui/sidebar";
import { browserApi } from "@/lib/api/client";
import { FOLLOWUP_CHANGED, UNFINISHED } from "@/lib/followups";

export function MyTaskCount() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let latest = 0;
    const read = () => {
      latest += 1;
      const mine = latest;
      browserApi()
        .GET("/v1/followups", { params: { query: { assignee: "me", status: UNFINISHED, limit: 1 } } })
        .then(({ data }) => mine === latest && setCount(data?.total ?? 0))
        .catch(() => mine === latest && setCount(0));
    };
    read();
    window.addEventListener(FOLLOWUP_CHANGED, read);
    return () => {
      latest = -1;
      window.removeEventListener(FOLLOWUP_CHANGED, read);
    };
  }, [pathname]);

  if (!count) return null;
  return (
    <SidebarMenuBadge data-testid="tugas-saya">
      <span aria-hidden>{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{count} tugas untuk Anda</span>
    </SidebarMenuBadge>
  );
}
