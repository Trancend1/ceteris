"use client";

/**
 * "Hapus scan" in the `SiteHeader` of screens 02 and 03 (ui-design.md 4.8, K-20, K-21; ADR 0032):
 * `AlertDialog` confirmation, then `DELETE /v1/scans/{id}` (soft delete, U-1). Afterwards, or on
 * 404 (already gone), the user lands on the dataset history with a one-time "Scan dihapus." note.
 */
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { browserApi } from "@/lib/api/client";
import { call, type ApiFailure } from "@/lib/api/call";
import { FIXED_TEXT } from "@/lib/catalog";

export function DeleteScanButton({
  scanId,
  datasetId,
  running,
}: {
  scanId: string;
  datasetId: string;
  running: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  async function remove(event: React.MouseEvent) {
    event.preventDefault(); // keep the dialog open until the API answers
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const result = await call(browserApi().DELETE("/v1/scans/{scan_id}", { params: { path: { scan_id: scanId } } }));
    const gone = !result.ok && result.failure.kind === "http" && result.failure.status === 404;
    if (result.ok || gone) {
      router.push(`/dataset/${encodeURIComponent(datasetId)}?dihapus=1`);
      return;
    }
    setBusy(false);
    setFailure(result.failure);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        if (!next) setFailure(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="max-md:size-11 max-md:px-0">
          <Trash2 aria-hidden />
          <span className="max-md:sr-only">Hapus scan</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent data-testid="dialog-hapus">
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus scan ini?</AlertDialogTitle>
          <AlertDialogDescription>
            {FIXED_TEXT.deleteScan}
            {running ? ` ${FIXED_TEXT.deleteScanRunning}` : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failure ? <ApiAlert failure={failure} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus className="max-md:min-h-11">
            Batal
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={(e) => void remove(e)}
            aria-busy={busy || undefined}
            className="bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:text-neutral-950 dark:hover:bg-destructive/90 max-md:min-h-11"
          >
            Hapus scan
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
