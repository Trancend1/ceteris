"use client";

/** Error states for screens 04 and 13 (ui-design.md 3.2): failed read and unknown dataset. */
import { FileX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { ApiAlert } from "@/components/api-alert";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { ApiFailure } from "@/lib/api/call";
import { API_ERRORS } from "@/lib/catalog";

const SCREEN_04 = "Daftar scan";

export function NetworkPage({
  title = SCREEN_04,
  failure = { kind: "network" },
}: {
  title?: string;
  failure?: ApiFailure;
}) {
  const router = useRouter();
  return (
    <>
      <SiteHeader title={title} />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <ApiAlert failure={failure} onRetry={() => router.refresh()} />
      </div>
    </>
  );
}

export function NotFoundPage({ title = SCREEN_04 }: { title?: string }) {
  return (
    <>
      <SiteHeader title={title} />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileX aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Dataset tidak ditemukan</EmptyTitle>
            <EmptyDescription>{API_ERRORS.notFound}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild className="max-md:min-h-11">
              <Link href="/dataset">Daftar scan</Link>
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    </>
  );
}
