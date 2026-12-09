/**
 * Badges for the time-series screens (ui-design.md 4.10–4.11): shadcn `Badge` with a lucide icon
 * and text together, never colour alone (ADR 0003 guideline 6). `destructive` is not used here so
 * it is not mistaken for the impact module's `material` status. Values come from the API as-is.
 */
import { CircleDashed, CircleMinus, Clock, Flag, CircleCheck, CircleHelp, type LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FRESHNESS, TRUST_LEVEL, type FreshnessValue, type TrustLevel } from "@/lib/timeseries-catalog";

const LEVEL_ICONS: Record<TrustLevel, LucideIcon> = {
  perlu_ditinjau: Flag,
  tanpa_temuan: CircleMinus,
  tidak_dinilai: CircleDashed,
};

const FRESHNESS_ICONS: Record<FreshnessValue, LucideIcon> = {
  segar: CircleCheck,
  terlambat: Clock,
  tidak_dinilai: CircleHelp,
};

export function TrustLevelBadge({ level }: { level: TrustLevel | string }) {
  const known = TRUST_LEVEL[level as TrustLevel];
  if (!known) return <Badge variant="outline">{level}</Badge>;
  const Icon = LEVEL_ICONS[level as TrustLevel];
  return (
    <Badge
      variant={known.variant}
      data-trust-level={level}
      className={cn(
        level === "perlu_ditinjau" && "border-foreground",
        level === "tidak_dinilai" && "border-dashed border-muted-foreground",
      )}
    >
      <Icon aria-hidden />
      {known.label}
    </Badge>
  );
}

export function FreshnessBadge({ value, lag }: { value: FreshnessValue | string; lag?: number | null }) {
  const label = FRESHNESS[value as FreshnessValue] ?? value;
  const Icon = FRESHNESS_ICONS[value as FreshnessValue] ?? CircleHelp;
  return (
    <Badge
      variant="outline"
      data-freshness={value}
      className={cn(value === "tidak_dinilai" && "border-dashed border-muted-foreground")}
    >
      <Icon aria-hidden />
      {label}
      {value === "terlambat" && lag ? ` ${lag} periode` : null}
    </Badge>
  );
}
