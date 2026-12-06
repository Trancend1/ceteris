/**
 * Chart G1 option (ui-design.md 5): one row with a horizontal whisker for `interval_90`, a point
 * for `delta` (not drawn when `tidak_yakin`), and a vertical line "T" at `status.threshold`.
 * Built from contract fields only; used by `<CeterisChart>` on screen 03 and by the server-side
 * SVG render for the HTML export (K-9).
 */
import type { EChartsCoreOption } from "echarts/core";

import { formatDelta, formatThreshold } from "@/lib/format";
import { isUncertain, type ScanReport } from "@/lib/report-display";

type RenderApi = {
  value: (dim: number) => number;
  coord: (point: [number, number]) => [number, number];
  style: (extra?: Record<string, unknown>) => Record<string, unknown>;
};

export function g1Option(report: ScanReport, colors?: { line: string; point: string; threshold: string }): EChartsCoreOption {
  const [lo, hi] = report.estimate.interval_90;
  const threshold = report.status.threshold;
  const uncertain = isUncertain(report);
  // Axis range covers the interval, the threshold and 0 (5), with a small margin.
  const low = Math.min(lo, threshold, 0);
  const high = Math.max(hi, threshold, 0);
  const pad = Math.max((high - low) * 0.1, 0.005);
  const line = colors?.line;

  return {
    animation: false,
    grid: { left: 16, right: 24, top: 28, bottom: 32, containLabel: true },
    xAxis: {
      type: "value",
      min: Number((low - pad).toFixed(4)),
      max: Number((high + pad).toFixed(4)),
      axisLabel: { formatter: (v: number) => formatDelta(v) },
      splitLine: { show: false },
    },
    yAxis: { type: "category", data: ["ΔAUC"], show: false },
    tooltip: { show: false },
    series: [
      {
        type: "custom",
        name: "Interval 90%",
        data: [[lo, hi, 0]],
        encode: { x: [0, 1], y: 2 },
        renderItem: (_params: unknown, api: RenderApi) => {
          const start = api.coord([api.value(0), 0]);
          const end = api.coord([api.value(1), 0]);
          const cap = 8;
          const stroke = { stroke: line ?? api.style().fill, lineWidth: 2, lineDash: uncertain ? [6, 4] : undefined };
          return {
            type: "group",
            children: [
              { type: "line", shape: { x1: start[0], y1: start[1], x2: end[0], y2: end[1] }, style: stroke },
              { type: "line", shape: { x1: start[0], y1: start[1] - cap, x2: start[0], y2: start[1] + cap }, style: stroke },
              { type: "line", shape: { x1: end[0], y1: end[1] - cap, x2: end[0], y2: end[1] + cap }, style: stroke },
            ],
          };
        },
        markLine: {
          symbol: "none",
          silent: true,
          label: { formatter: `T ${formatThreshold(threshold)}`, position: "end" },
          lineStyle: { type: "solid", width: 1, ...(colors ? { color: colors.threshold } : {}) },
          data: [{ xAxis: threshold }],
        },
      },
      ...(uncertain
        ? []
        : [
            {
              type: "scatter",
              name: "Estimasi titik",
              symbolSize: 12,
              data: [[report.estimate.delta, "ΔAUC"]],
              ...(colors ? { itemStyle: { color: colors.point } } : {}),
            },
          ]),
    ],
  };
}
