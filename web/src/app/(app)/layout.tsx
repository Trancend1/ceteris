/**
 * App frame for screens 01–04 (`dashboard-01`, ui-design.md 3.1): inset sidebar, `SidebarInset`
 * with the page, and a "Lewati ke konten" link (W5-A12). The email comes from `GET /v1/me`; a 401
 * means the session is over (3.2). The role decides which actions show (4.15).
 */
import { AppSidebar } from "@/components/app-sidebar";
import { RoleProvider } from "@/components/role-context";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { loadMe } from "@/lib/server-session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // An unreachable API leaves the email empty; each screen shows its own network alert.
  const me = await loadMe();

  return (
    <RoleProvider role={me?.role ?? null}>
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 72)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <a
          href="#konten"
          className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2 focus:ring-ring"
        >
          Lewati ke konten
        </a>
        <AppSidebar email={me?.email ?? null} />
        <SidebarInset id="konten" tabIndex={-1} className="min-w-0 outline-none">
          {children}
        </SidebarInset>
      </SidebarProvider>
    </RoleProvider>
  );
}
