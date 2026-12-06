/**
 * App frame for screens 01–04 (`dashboard-01`, ui-design.md 3.1): inset sidebar, `SidebarInset`
 * with the page, and a "Lewati ke konten" link (W5-A12). The email comes from `GET /v1/me`; a 401
 * means the session is over (3.2).
 */
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { serverSession, sessionExpired } from "@/lib/server-session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { api, path } = await serverSession();
  // An unreachable API leaves the email empty; each screen shows its own network alert.
  const me = await api.GET("/v1/me").catch(() => null);
  if (me?.response.status === 401) sessionExpired(path);
  const email = me?.data?.email ?? null;

  return (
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
      <AppSidebar email={email} />
      <SidebarInset id="konten" tabIndex={-1} className="outline-none">
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
