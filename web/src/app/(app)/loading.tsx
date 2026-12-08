/**
 * Loading state inside the app frame while a server page loads (W-01): shadcn `Skeleton` blocks
 * and a status text for screen readers, like the report skeleton on screen 02.
 */
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      <p className="sr-only" role="status">
        Memuat
      </p>
      <div aria-hidden className="flex flex-col gap-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40" />
        <Skeleton className="h-48" />
      </div>
    </div>
  );
}
