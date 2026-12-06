/**
 * Status badges (ui-design.md 1 K-1 and 6.1): icon and text always together, never colour alone
 * (ADR 0003 guideline 6). Values come from the API as-is.
 */
import {
  CircleCheck,
  CircleHelp,
  CircleX,
  Clock,
  LoaderCircle,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EXEC_STATUS, STATUS_VALUE, type ExecStatus, type StatusValue } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const EXEC_ICONS: Record<ExecStatus, LucideIcon> = {
  queued: Clock,
  running: LoaderCircle,
  done: CircleCheck,
  failed: CircleX,
};

const VALUE_ICONS: Record<StatusValue, LucideIcon> = {
  material: TriangleAlert,
  tidak_material: CircleCheck,
  tidak_yakin: CircleHelp,
};

export function ExecStatusBadge({ status }: { status: ExecStatus }) {
  const { label, variant } = EXEC_STATUS[status];
  const Icon = EXEC_ICONS[status];
  return (
    <Badge variant={variant} data-exec-status={status}>
      <Icon aria-hidden className={cn(status === "running" && "motion-safe:animate-spin")} />
      {label}
    </Badge>
  );
}

export function StatusValueBadge({ value }: { value: StatusValue | string }) {
  const known = STATUS_VALUE[value as StatusValue];
  if (!known) return <Badge variant="outline">{value}</Badge>;
  const Icon = VALUE_ICONS[value as StatusValue];
  return (
    <Badge
      variant={known.variant}
      data-status-value={value}
      // `tidak_yakin`: dashed border at ≥ 3:1 contrast (W5-A5).
      className={cn(value === "tidak_yakin" && "border-dashed border-muted-foreground")}
    >
      <Icon aria-hidden />
      {known.label}
    </Badge>
  );
}
