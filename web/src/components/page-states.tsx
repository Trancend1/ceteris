/**
 * Global page states (W-01, ui-design.md 3.2): page not found and an unexpected render error.
 * Both use shadcn `Empty` with a `Button`, like the other empty and not-found states.
 */
import { CircleAlert, FileQuestion, RotateCcw } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PAGE_STATES } from "@/lib/catalog";

export function NotFoundState() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestion aria-hidden />
        </EmptyMedia>
        <EmptyTitle role="heading" aria-level={1}>
          {PAGE_STATES.notFoundTitle}
        </EmptyTitle>
        <EmptyDescription>{PAGE_STATES.notFoundText}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild className="max-md:min-h-11">
          <Link href="/">{PAGE_STATES.home}</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}

/** `digest` is the server-side error code; it matches the `web.request_error` log line. */
export function ErrorState({ digest, onRetry }: { digest?: string; onRetry: () => void }) {
  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CircleAlert aria-hidden />
        </EmptyMedia>
        <EmptyTitle role="heading" aria-level={1}>
          {PAGE_STATES.errorTitle}
        </EmptyTitle>
        <EmptyDescription>{PAGE_STATES.errorText}</EmptyDescription>
        {digest ? (
          <EmptyDescription>
            {PAGE_STATES.errorCode} <code className="font-mono break-all">{digest}</code>
          </EmptyDescription>
        ) : null}
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" className="max-md:min-h-11" onClick={onRetry}>
          <RotateCcw aria-hidden /> Coba lagi
        </Button>
      </EmptyContent>
    </Empty>
  );
}

/** Digest of an error passed to an error boundary, when there is one. */
export function errorDigest(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string"
    ? error.digest
    : undefined;
}
