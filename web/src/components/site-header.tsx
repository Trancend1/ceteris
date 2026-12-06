/**
 * `SiteHeader` from `dashboard-01` (ui-design.md 3.1): sidebar trigger, separator, page title and
 * page actions on the right. Below 768 px the trigger grows to a 44 px target (W5-A1).
 */
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function SiteHeader({
  title,
  titleId,
  actions,
}: {
  title: React.ReactNode;
  titleId?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full min-w-0 items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1 max-md:size-11" aria-label="Buka atau tutup sidebar" />
        <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
        <h1 id={titleId} tabIndex={-1} className="min-w-0 flex-1 truncate text-base font-medium outline-none">
          {title}
        </h1>
        {actions ? <div className="ml-auto flex items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
