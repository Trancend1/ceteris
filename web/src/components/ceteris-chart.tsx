"use client";

/**
 * <CeterisChart>: the single ECharts wrapper (ADR 0003, ui-design.md 5).
 *
 * - Modular import: only the chart types and components Ceteris uses; never the full bundle.
 * - Theme from shadcn/ui CSS variables via getComputedStyle; the chart is re-initialised when the
 *   `dark` class on <html> changes (ADR 0003).
 * - Resizes with its container (ResizeObserver), e.g. when the sidebar collapses.
 * - Loading uses shadcn/ui `Skeleton`; empty data uses shadcn/ui `Empty`.
 * - Accessibility: `aria` is enabled with an explicit Indonesian description, and the container
 *   is `role="img"` with the same label; `decal` patterns can be turned on (ADR 0003, W5-A7).
 * The wrapper draws what it is given and computes no status, threshold or order (AGENTS.md 12).
 */
import { useEffect, useRef, useState } from "react";
import type { EChartsCoreOption } from "echarts/core";
import * as echarts from "echarts/core";
import { CustomChart, LineChart, ScatterChart } from "echarts/charts";
import {
  AriaComponent,
  DatasetComponent,
  GridComponent,
  MarkLineComponent,
  TooltipComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

echarts.use([
  CustomChart,
  LineChart,
  ScatterChart,
  AriaComponent,
  DatasetComponent,
  GridComponent,
  MarkLineComponent,
  TooltipComponent,
  SVGRenderer,
]);

export type ChartTheme = {
  foreground: string;
  muted: string;
  border: string;
  background: string;
  palette: string[];
};

const PALETTE_VARS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5"];

/** Resolve any CSS colour (including oklch) to `rgb(r, g, b)`, which ECharts can parse. */
function toRgb(color: string, ctx: CanvasRenderingContext2D | null): string {
  if (!ctx || !color) return color;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#000";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
}

export function readChartTheme(root: HTMLElement = document.documentElement): ChartTheme {
  const style = getComputedStyle(root);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const read = (name: string) => toRgb(style.getPropertyValue(name).trim(), ctx);
  return {
    foreground: read("--foreground"),
    muted: read("--muted-foreground"),
    border: read("--border"),
    background: read("--background"),
    palette: PALETTE_VARS.map(read),
  };
}

function themeObject(theme: ChartTheme) {
  const axis = {
    axisLine: { lineStyle: { color: theme.border } },
    axisTick: { lineStyle: { color: theme.border } },
    axisLabel: { color: theme.muted },
    splitLine: { lineStyle: { color: theme.border } },
  };
  return {
    color: theme.palette,
    backgroundColor: "transparent",
    textStyle: { color: theme.foreground },
    categoryAxis: axis,
    valueAxis: axis,
    tooltip: {
      backgroundColor: theme.background,
      borderColor: theme.border,
      textStyle: { color: theme.foreground },
    },
  };
}

export type CeterisChartProps = {
  /** ECharts option built from contract fields only (ui-design.md 5). */
  option: EChartsCoreOption | null;
  /** Indonesian description for screen readers; required (W5-A7). */
  ariaLabel: string;
  /** Id of a visible text equivalent; when set the container is labelled by it (ui-design.md 5). */
  labelledBy?: string;
  loading?: boolean;
  /** Shown instead of the chart when there is nothing to draw. */
  emptyTitle?: string;
  emptyDescription?: string;
  /** Turn on ECharts `decal` patterns so series differ without colour (ADR 0003). */
  decal?: boolean;
  height?: number;
  className?: string;
};

export function CeterisChart({
  option,
  ariaLabel,
  labelledBy,
  loading = false,
  emptyTitle = "Belum ada data",
  emptyDescription,
  decal = false,
  height = 240,
  className,
}: CeterisChartProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [themeKey, setThemeKey] = useState(0);
  const isEmpty = !loading && option == null;

  // Re-initialise when the `dark` class on <html> flips (ADR 0003).
  useEffect(() => {
    const root = document.documentElement;
    let dark = root.classList.contains("dark");
    const observer = new MutationObserver(() => {
      const next = root.classList.contains("dark");
      if (next !== dark) {
        dark = next;
        setThemeKey((k) => k + 1);
      }
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || loading || option == null) return;
    const theme = readChartTheme();
    host.dataset.chartForeground = theme.foreground;
    const chart = echarts.init(host, themeObject(theme), { renderer: "svg" });
    chart.setOption({
      ...option,
      aria: {
        enabled: true,
        label: { enabled: true, description: ariaLabel },
        decal: { show: decal },
      },
    });
    const resize = new ResizeObserver(() => chart.resize());
    resize.observe(host);
    return () => {
      resize.disconnect();
      chart.dispose();
    };
  }, [option, ariaLabel, decal, loading, themeKey]);

  if (loading) {
    return (
      <Skeleton
        data-slot="ceteris-chart"
        data-state="loading"
        aria-busy="true"
        aria-label={ariaLabel}
        className={cn("w-full", className)}
        style={{ height }}
      />
    );
  }

  if (isEmpty) {
    return (
      <Empty
        data-slot="ceteris-chart"
        data-state="empty"
        className={cn("border", className)}
        style={{ minHeight: height }}
      >
        <EmptyHeader>
          <EmptyTitle>{emptyTitle}</EmptyTitle>
          {emptyDescription ? <EmptyDescription>{emptyDescription}</EmptyDescription> : null}
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div
      ref={hostRef}
      data-slot="ceteris-chart"
      data-state="ready"
      role="img"
      aria-label={labelledBy ? undefined : ariaLabel}
      aria-labelledby={labelledBy}
      className={cn("w-full min-w-0", className)}
      style={{ height }}
    />
  );
}
