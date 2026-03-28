"use client";

import { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import type { AccuracyResult } from "@/lib/test/types";

interface WallComparisonChartProps {
  accuracy: AccuracyResult;
}

const CHART_MARGIN = { top: 5, right: 20, left: 10, bottom: 5 };
const AXIS_TICK = { fill: "hsl(var(--muted-foreground))", fontSize: 12 };
const Y_AXIS_LABEL = {
  value: "m²",
  angle: -90,
  position: "insideLeft" as const,
  style: { fill: "hsl(var(--muted-foreground))", fontSize: 12 },
};
const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: "6px",
  fontSize: 12,
};
const LEGEND_WRAPPER_STYLE = { fontSize: 12 };
const BAR_RADIUS: [number, number, number, number] = [4, 4, 0, 0];

export function WallComparisonChart({ accuracy }: WallComparisonChartProps) {
  const data = useMemo(
    () =>
      accuracy.wallAreas.map((wall) => ({
        name: wall.direction.charAt(0).toUpperCase() + wall.direction.slice(1),
        "Ground Truth (m²)": wall.grossArea.expected,
        "AI Result (m²)": wall.grossArea.actual,
      })),
    [accuracy.wallAreas]
  );

  return (
    <div className="w-full h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={CHART_MARGIN}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey="name" tick={AXIS_TICK} />
          <YAxis tick={AXIS_TICK} label={Y_AXIS_LABEL} />
          <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} />
          <Legend wrapperStyle={LEGEND_WRAPPER_STYLE} />
          <Bar dataKey="Ground Truth (m²)" fill="hsl(var(--primary))" radius={BAR_RADIUS} />
          <Bar dataKey="AI Result (m²)" fill="hsl(210 80% 60%)" radius={BAR_RADIUS} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
