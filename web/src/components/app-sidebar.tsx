"use client";

/**
 * App sidebar from the `dashboard-01` block (ui-design.md 3.1): brand, "Scan baru" as the main
 * action, "Daftar scan", "Token API" (Phase 16, K-19), "Dokumentasi", and `NavUser` in the footer. shadcn/ui `Sidebar` is used
 * whole so collapse and mobile `Sheet` behaviour is not rebuilt.
 */
import { BookOpen, CirclePlus, KeyRound, List, ScanSearch } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const DOCS_URL = "https://github.com/Trancend1/ceteris/blob/main/docs/self-host.md";

export function AppSidebar({ email, ...props }: { email: string | null } & React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  return (
    <Sidebar collapsible="offcanvas" variant="inset" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
              <Link href="/">
                <ScanSearch className="size-5!" aria-hidden />
                <span className="text-base font-semibold">Ceteris</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent className="flex flex-col gap-2">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip="Scan baru"
                  className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground max-md:min-h-11"
                >
                  <Link href="/">
                    <CirclePlus aria-hidden />
                    <span>Scan baru</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip="Daftar scan"
                  isActive={pathname.startsWith("/dataset")}
                  className="max-md:min-h-11"
                >
                  <Link href="/dataset">
                    <List aria-hidden />
                    <span>Daftar scan</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={pathname.startsWith("/token")} className="max-md:min-h-11">
                  <Link href="/token">
                    <KeyRound aria-hidden />
                    <span>Token API</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild className="max-md:min-h-11">
                  <a href={DOCS_URL} target="_blank" rel="noreferrer">
                    <BookOpen aria-hidden />
                    <span>Dokumentasi</span>
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <NavUser email={email} />
      </SidebarFooter>
    </Sidebar>
  );
}
