/** Page opened without permission (ui-design.md 4.15): shadcn `Empty`, like the not-found states. */
import { Lock } from "lucide-react";
import Link from "next/link";

import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ADMIN_TEXT } from "@/lib/admin-catalog";

export function NoAccess({ title }: { title: string }) {
  return (
    <>
      <SiteHeader title={title} />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Lock aria-hidden />
            </EmptyMedia>
            <EmptyTitle role="heading" aria-level={2}>
              {ADMIN_TEXT.noAccessTitle}
            </EmptyTitle>
            <EmptyDescription>{ADMIN_TEXT.noAccessText}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild className="max-md:min-h-11">
              <Link href="/deret-waktu">Katalog dataset</Link>
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    </>
  );
}
