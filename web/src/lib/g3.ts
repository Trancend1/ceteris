/**
 * Chart G3 option (ui-design.md 5, revisi Phase 15): ΔAUC trend for ONE model version (BR-62).
 * One vertical whisker per scan for `interval_90` (dashed when `tidak_yakin`), a point for `delta`
 * except when `tidak_yakin` (BR-33), and the label "OOD" above scans flagged `ood_high` (BR-65).
 * No line between scans and no threshold line (K-16): the chart draws the API values and decides
 * nothing. The value axis keeps 0 in range on its own (`scale: false`), so no clamping is needed.
 */
import type { EChartsCoreOption } from "echarts/core";

import { STATUS_VALUE, type StatusValue } from "@/lib/catalog";
import { formatDate, formatDateTime, formatDelta, formatInterval } from "@/lib/format";

export type TrendPoint = {
  id: string;
  createdAt: string;
  delta: number;
  interval: [number, number];
  statusValue: string;
  ood: boolean;
};

type RenderApi = {
  value: (dim: number) => number;
  coord: (point: [number, number]) => [number, number];
  style: (extra?: Record<string, unknown>) => Record<string, unknown>;
};

const uncertain = (p: TrendPoint) => p.statusValue === "tidak_yakin";
const label = (p: TrendPoint) => STATUS_VALUE[p.statusValue as StatusValue]?.label ?? p.statusValue;

/** One-line text for a scan, used by the tooltip (5). */
export function trendPointText(p: TrendPoint): string {
  const estimate = uncertain(p) ? "tanpa titik estimasi" : `estimasi ${formatDelta(p.delta)}`;
  const ood = p.ood ? "OOD tinggi" : "tanpa flag OOD";
  return `${formatDateTime(p.createdAt)}: ${estimate}, interval 90% ${formatInterval(p.interval)}, ${label(p)}, ${ood}.`;
}

/** Text equivalent and `aria` description (5): the numbers themselves are in the scan table. */
export function g3Description(points: TrendPoint[], version: string): string {
  const dates = points.map((p) => formatDate(p.createdAt));
  return `${points.length} scan selesai dengan model ${version}, ${dates.at(-1)} sampai ${dates[0]}. Angka tiap scan ada di tabel daftar scan.`;
}

/** `points` in API order (newest first); x is the scan time, so no reordering is needed. */
export function g3Option(points: TrendPoint[]): EChartsCoreOption {
  const time = (p: TrendPoint) => new Date(p.createdAt).getTime();
  return {
    animation: false,
    grid: { left: 16, right: 24, top: 32, bottom: 32, containLabel: true },
    xAxis: {
      type: "time",
      // Margin so the first and last whiskers are not cut at the plot edge; time shown because a
      // dataset is often scanned again on the same day.
      boundaryGap: ["5%", "5%"],
      axisLabel: { formatter: (v: number) => formatDateTime(new Date(v).toISOString()), hideOverlap: true },
      splitLine: { show: false },
    },
    yAxis: { type: "value", axisLabel: { formatter: (v: number) => formatDelta(v) } },
    tooltip: {
      trigger: "item",
      formatter: (params: { dataIndex: number }) => trendPointText(points[params.dataIndex]),
    },
    series: [
      {
        type: "custom",
        name: "Interval 90%",
        data: points.map((p) => [time(p), p.interval[0], p.interval[1], uncertain(p) ? 1 : 0, p.ood ? 1 : 0]),
        encode: { x: 0, y: [1, 2] },
        renderItem: (_params: unknown, api: RenderApi) => {
          const low = api.coord([api.value(0), api.value(1)]);
          const high = api.coord([api.value(0), api.value(2)]);
          const cap = 6;
          const stroke = {
            stroke: api.style().fill,
            lineWidth: 2,
            lineDash: api.value(3) ? [6, 4] : undefined,
          };
          const children: Record<string, unknown>[] = [
            { type: "line", shape: { x1: low[0], y1: low[1], x2: high[0], y2: high[1] }, style: stroke },
            { type: "line", shape: { x1: low[0] - cap, y1: low[1], x2: low[0] + cap, y2: low[1] }, style: stroke },
            { type: "line", shape: { x1: high[0] - cap, y1: high[1], x2: high[0] + cap, y2: high[1] }, style: stroke },
          ];
          if (api.value(4)) {
            children.push({
              type: "text",
              x: high[0],
              y: high[1] - 6,
              style: { text: "OOD", textAlign: "center", textVerticalAlign: "bottom", fill: api.style().fill, fontSize: 11 },
            });
          }
          return { type: "group", children };
        },
      },
      {
        type: "scatter",
        name: "Estimasi titik",
        symbolSize: 10,
        tooltip: { show: false },
        data: points.filter((p) => !uncertain(p)).map((p) => [time(p), p.delta]),
      },
    ],
  };
}
