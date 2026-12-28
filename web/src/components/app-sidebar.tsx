"use client";

/**
 * App sidebar from the `dashboard-01` block (ui-design.md 3.1, 4.9): brand, "Katalog dataset" for
 * both types (Phase 24), "Tindak lanjut" with the number of own tasks (Phase 26), the groups "Scan" ("Scan baru", "Daftar scan") and "Deret waktu" ("Unggah data seri"),
 * "Administrasi" ("Pengguna", "Audit") for admins (4.15), "Dokumentasi", and `NavUser` in the footer, which now holds "Token API" because it serves both
 * groups. shadcn/ui `Sidebar`, `SidebarGroup` and `SidebarGroupLabel` are used whole so collapse
 * and mobile `Sheet` behaviour is not rebuilt. Labels never name a source system (ADR 0035 K5).
 */
import { BookOpen, CirclePlus, FileUp, LibraryBig, List, ListChecks, ScanSearch, ScrollText, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { MyTaskCount } from "@/components/followup/my-task-count";
import { NavUser } from "@/components/nav-user";
import { CanWrite, useRole } from "@/components/role-context";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const DOCS_URL = "https://github.com/Trancend1/ceteris/blob/main/docs/self-host.md";

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  children,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  children?: React.ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild tooltip={label} isActive={active} className="max-md:min-h-11">
        <Link href={href}>
          <Icon aria-hidden />
          <span>{label}</span>
        </Link>
      </SidebarMenuButton>
      {children}
    </SidebarMenuItem>
  );
}

export function AppSidebar({ email, ...props }: { email: string | null } & React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const role = useRole();
  const upload = pathname === "/deret-waktu/unggah";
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
        <SidebarGroup className="pb-0">
          <SidebarGroupContent>
            <SidebarMenu>
              <NavLink
                href="/katalog"
                label="Katalog dataset"
                icon={LibraryBig}
                active={pathname === "/katalog" || (pathname.startsWith("/deret-waktu/") && !upload)}
              />
              <NavLink href="/tindak-lanjut" label="Tindak lanjut" icon={ListChecks} active={pathname === "/tindak-lanjut"}>
                <MyTaskCount />
              </NavLink>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Scan</SidebarGroupLabel>
          <SidebarGroupContent className="flex flex-col gap-2">
            <CanWrite>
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
            </CanWrite>
            <SidebarMenu>
              <NavLink href="/dataset" label="Daftar scan" icon={List} active={pathname.startsWith("/dataset")} />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {/* The group holds only an upload, so a viewer would see an empty label. */}
        <CanWrite>
          <SidebarGroup>
            <SidebarGroupLabel>Deret waktu</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <NavLink href="/deret-waktu/unggah" label="Unggah data seri" icon={FileUp} active={upload} />
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </CanWrite>
        {role === "admin" ? (
          <SidebarGroup>
            <SidebarGroupLabel>Administrasi</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <NavLink href="/pengguna" label="Pengguna" icon={Users} active={pathname === "/pengguna"} />
                <NavLink href="/audit" label="Audit" icon={ScrollText} active={pathname === "/audit"} />
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu>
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
