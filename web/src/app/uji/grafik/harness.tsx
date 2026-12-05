"use client";

import { useState } from "react";
import type { EChartsCoreOption } from "echarts/core";

import { CeterisChart } from "@/components/ceteris-chart";
import { Button } from "@/components/ui/button";
import { setTheme } from "@/lib/theme";

// Illustration values only (not experiment results): an interval with a threshold line.
const OPTION: EChartsCoreOption = {
  grid: { left: 40, right: 16, top: 16, bottom: 32 },
  xAxis: { type: "value", min: -0.05, max: 0.1 },
  yAxis: { type: "category", data: ["ΔAUC"], show: false },
  series: [
    {
      type: "line",
      data: [
        [0.01, "ΔAUC"],
        [0.06, "ΔAUC"],
      ],
      symbol: "none",
      markLine: { symbol: "none", data: [{ xAxis: 0.01 }] },
    },
  ],
};

export function ChartHarness() {
  const [width, setWidth] = useState(640);
  return (
    <main className="flex flex-col gap-4 p-6">
      <div className="flex gap-2">
        <Button type="button" variant="outline" data-testid="dark" onClick={() => setTheme("dark")}>
          gelap
        </Button>
        <Button type="button" variant="outline" data-testid="light" onClick={() => setTheme("light")}>
          terang
        </Button>
        <Button type="button" variant="outline" data-testid="narrow" onClick={() => setWidth(320)}>
          sempit
        </Button>
      </div>
      <div data-testid="frame" style={{ width }}>
        <CeterisChart option={OPTION} ariaLabel="Interval ΔAUC 90% (ilustrasi)" />
      </div>
      <div data-testid="empty-frame" style={{ width: 320 }}>
        <CeterisChart option={null} ariaLabel="Grafik kosong" emptyTitle="Belum ada data" />
      </div>
      <div data-testid="loading-frame" style={{ width: 320 }}>
        <CeterisChart option={OPTION} ariaLabel="Grafik memuat" loading />
      </div>
    </main>
  );
}
