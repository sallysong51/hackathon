"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";
import { formatCost, parseModelId } from "@/lib/ai/cost-tracker";
import type { BatchTestResponse } from "@/app/api/batch-test/route";
import type { GroundTruth } from "@/lib/test/types";
import type { ExteriorCalculation } from "@/lib/ai/types";

// ─── Color palette for models ──────────────────────────────────

const MODEL_COLORS = [
  "#22d3ee", // cyan
  "#a78bfa", // violet
  "#f472b6", // pink
  "#fb923c", // orange
  "#4ade80", // green
  "#fbbf24", // amber
];

function getModelColor(index: number): string {
  return MODEL_COLORS[index % MODEL_COLORS.length];
}

function getModelShortName(modelId: string): string {
  const { model } = parseModelId(modelId);
  const nameMap: Record<string, string> = {
    "claude-sonnet-4.6": "Claude Sonnet",
    "claude-haiku-4.5": "Claude Haiku",
    "gpt-5.4": "GPT-5.4",
    "gpt-4o-mini": "GPT-4o Mini",
    "gemini-2.5-pro": "Gemini Pro",
    "gemini-3-flash": "Gemini Flash",
  };
  return nameMap[model] ?? model;
}

// ─── Scorecard ─────────────────────────────────────────────────

function Scorecard({ summary }: { summary: BatchTestResponse["summary"] }) {
  const medals = ["text-yellow-400", "text-zinc-400", "text-amber-600"];

  return (
    <Card className="p-4 bg-card border-border">
      <h3 className="text-sm font-semibold mb-3 text-foreground">Overall Scorecard</h3>
      <div className="space-y-2">
        {summary.map((s, i) => (
          <div
            key={s.modelId}
            className="flex items-center justify-between p-2.5 rounded-md bg-muted/30 border border-border/50"
          >
            <div className="flex items-center gap-2.5">
              <span className={`text-sm font-bold ${i < 3 ? medals[i] : "text-muted-foreground"}`}>
                {i < 3 ? ["1st", "2nd", "3rd"][i] : `${i + 1}th`}
              </span>
              <div
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: getModelColor(i) }}
              />
              <span className="text-sm font-medium text-foreground">
                {getModelShortName(s.modelId)}
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs">
              {s.avgAccuracy !== null && (
                <Badge
                  variant="outline"
                  className={`font-mono px-2 ${
                    s.avgAccuracy >= 90
                      ? "border-green-500/50 text-green-400"
                      : s.avgAccuracy >= 80
                        ? "border-yellow-500/50 text-yellow-400"
                        : "border-red-500/50 text-red-400"
                  }`}
                >
                  {s.avgAccuracy.toFixed(1)}%
                </Badge>
              )}
              <span className="text-muted-foreground font-mono">
                {formatCost(s.avgCost)}
              </span>
              <span className="text-muted-foreground font-mono">
                {(s.avgDuration / 1000).toFixed(1)}s
              </span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Radar Chart ───────────────────────────────────────────────

interface RadarDataPoint {
  metric: string;
  [modelKey: string]: string | number;
}

function ComparisonRadarChart({
  batchResponse,
  groundTruth,
}: {
  batchResponse: BatchTestResponse;
  groundTruth?: GroundTruth;
}) {
  // Build radar data from successful first-run results
  const firstRunResults = batchResponse.results.filter(
    (r) => r.runNumber === 1 && r.result !== null
  );

  if (firstRunResults.length === 0) return null;

  // Metrics for radar: perimeter, area, openings, cost-efficiency, speed
  const radarData: RadarDataPoint[] = [
    { metric: "Perimeter" },
    { metric: "Wall Area" },
    { metric: "Opening Detection" },
    { metric: "Cost Efficiency" },
    { metric: "Speed" },
  ];

  // Collect raw values for normalization
  const costs = firstRunResults.map((r) => r.result!.totalCost);
  const durations = firstRunResults.map((r) => r.result!.totalDurationMs);
  const maxCost = Math.max(...costs, 0.001);
  const minCost = Math.min(...costs);
  const maxDuration = Math.max(...durations, 1);

  // For relative comparison without ground truth, collect all values
  const perimeters = firstRunResults.map((r) => r.result!.calculations.perimeter);
  const wallAreas = firstRunResults.map((r) => r.result!.calculations.grossWallArea);
  const openingAreas = firstRunResults.map((r) => r.result!.calculations.totalOpeningArea);
  const sortedPerimeters = [...perimeters].sort((a, b) => a - b);
  const sortedWallAreas = [...wallAreas].sort((a, b) => a - b);
  const sortedOpenings = [...openingAreas].sort((a, b) => a - b);
  const medianPerimeter = sortedPerimeters[Math.floor(sortedPerimeters.length / 2)];
  const medianWallArea = sortedWallAreas[Math.floor(sortedWallAreas.length / 2)];
  const medianOpening = sortedOpenings[Math.floor(sortedOpenings.length / 2)];

  for (const r of firstRunResults) {
    const name = getModelShortName(r.modelId);
    const calc = r.result!.calculations;

    if (groundTruth) {
      // With ground truth: use accuracy-based metrics
      const perimeterAcc = Math.max(0, 100 - Math.abs((calc.perimeter - groundTruth.perimeter / 1000) / (groundTruth.perimeter / 1000)) * 100);
      const wallAreaAcc = Math.max(0, 100 - Math.abs((calc.grossWallArea - groundTruth.totalGrossWallArea) / groundTruth.totalGrossWallArea) * 100);
      const openingAcc = groundTruth.totalOpeningArea > 0
        ? Math.max(0, 100 - Math.abs((calc.totalOpeningArea - groundTruth.totalOpeningArea) / groundTruth.totalOpeningArea) * 100)
        : 100;

      radarData[0][name] = Math.round(perimeterAcc);
      radarData[1][name] = Math.round(wallAreaAcc);
      radarData[2][name] = Math.round(openingAcc);
    } else {
      // Without ground truth: closeness to median = higher score (consensus metric)
      const pScore = medianPerimeter > 0
        ? Math.max(0, Math.round(100 - Math.abs(calc.perimeter - medianPerimeter) / medianPerimeter * 100))
        : 50;
      const wScore = medianWallArea > 0
        ? Math.max(0, Math.round(100 - Math.abs(calc.grossWallArea - medianWallArea) / medianWallArea * 100))
        : 50;
      const oScore = medianOpening > 0
        ? Math.max(0, Math.round(100 - Math.abs(calc.totalOpeningArea - medianOpening) / medianOpening * 100))
        : 50;

      radarData[0][name] = pScore;
      radarData[1][name] = wScore;
      radarData[2][name] = oScore;
    }

    // Cost efficiency: lower cost = higher score (scale 20-100)
    const costRange = maxCost - minCost;
    radarData[3][name] = costRange > 0
      ? Math.round(20 + (1 - (r.result!.totalCost - minCost) / costRange) * 80)
      : 60;
    // Speed: lower time = higher score (scale 20-100)
    radarData[4][name] = Math.round(20 + (1 - r.result!.totalDurationMs / maxDuration) * 80);
  }

  const modelNames = firstRunResults.map((r) => getModelShortName(r.modelId));

  return (
    <Card className="p-4 bg-card border-border">
      <h3 className="text-sm font-semibold mb-3 text-foreground">Performance Comparison</h3>
      <ResponsiveContainer width="100%" height={320}>
        <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="75%">
          <PolarGrid stroke="#333" />
          <PolarAngleAxis dataKey="metric" tick={{ fill: "#999", fontSize: 11 }} />
          <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fill: "#666", fontSize: 10 }} />
          {modelNames.map((name, i) => (
            <Radar
              key={name}
              name={name}
              dataKey={name}
              stroke={getModelColor(i)}
              fill={getModelColor(i)}
              fillOpacity={0.15}
              strokeWidth={2}
            />
          ))}
          <Legend
            wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#1c1c1c",
              border: "1px solid #333",
              borderRadius: 6,
              fontSize: 12,
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </Card>
  );
}

// ─── Detailed Comparison Table ─────────────────────────────────

function ComparisonTable({
  batchResponse,
  groundTruth,
}: {
  batchResponse: BatchTestResponse;
  groundTruth?: GroundTruth;
}) {
  const firstRunResults = batchResponse.results.filter(
    (r) => r.runNumber === 1 && r.result !== null
  );

  if (firstRunResults.length === 0) return null;

  type Row = {
    label: string;
    unit: string;
    truth: number | null;
    values: { modelId: string; value: number; errorPercent: number | null }[];
  };

  function buildRow(
    label: string,
    unit: string,
    truthValue: number | null,
    extractor: (calc: ExteriorCalculation) => number
  ): Row {
    return {
      label,
      unit,
      truth: truthValue,
      values: firstRunResults.map((r) => {
        const value = extractor(r.result!.calculations);
        const errorPercent =
          truthValue !== null && truthValue !== 0
            ? Math.abs((value - truthValue) / truthValue) * 100
            : null;
        return { modelId: r.modelId, value, errorPercent };
      }),
    };
  }

  const rows: Row[] = [
    buildRow("Perimeter", "m", groundTruth ? groundTruth.perimeter / 1000 : null, (c) => c.perimeter),
    buildRow("Gross Wall Area", "m\u00B2", groundTruth?.totalGrossWallArea ?? null, (c) => c.grossWallArea),
    buildRow("Opening Area", "m\u00B2", groundTruth?.totalOpeningArea ?? null, (c) => c.totalOpeningArea),
    buildRow("Net Wall Area", "m\u00B2", groundTruth?.totalNetWallArea ?? null, (c) => c.netWallArea),
    buildRow("Cladding Area", "m\u00B2", groundTruth?.totalCladdingArea ?? null, (c) => c.claddingArea),
  ];

  // Per-direction wall rows
  if (groundTruth) {
    for (const gtWall of groundTruth.walls) {
      rows.push(
        buildRow(
          `${gtWall.direction.charAt(0).toUpperCase() + gtWall.direction.slice(1)} Gross`,
          "m\u00B2",
          gtWall.grossArea,
          (c) => {
            const w = c.wallBreakdown.find((wb) => wb.direction.toLowerCase() === gtWall.direction.toLowerCase());
            return w?.grossArea ?? 0;
          }
        )
      );
      rows.push(
        buildRow(
          `${gtWall.direction.charAt(0).toUpperCase() + gtWall.direction.slice(1)} Openings`,
          "m\u00B2",
          gtWall.openingArea,
          (c) => {
            const w = c.wallBreakdown.find((wb) => wb.direction.toLowerCase() === gtWall.direction.toLowerCase());
            return w?.openingArea ?? 0;
          }
        )
      );
      rows.push(
        buildRow(
          `${gtWall.direction.charAt(0).toUpperCase() + gtWall.direction.slice(1)} Net`,
          "m\u00B2",
          gtWall.netArea,
          (c) => {
            const w = c.wallBreakdown.find((wb) => wb.direction.toLowerCase() === gtWall.direction.toLowerCase());
            return w?.netArea ?? 0;
          }
        )
      );
    }
  }

  function cellColor(errorPercent: number | null): string {
    if (errorPercent === null) return "";
    if (errorPercent <= 1) return "bg-green-500/15 text-green-400";
    if (errorPercent <= 5) return "bg-yellow-500/10 text-yellow-400";
    if (errorPercent <= 10) return "bg-orange-500/10 text-orange-400";
    return "bg-red-500/15 text-red-400";
  }

  return (
    <Card className="p-4 bg-card border-border">
      <h3 className="text-sm font-semibold mb-3 text-foreground">Detailed Comparison</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left py-2 px-2 text-muted-foreground font-medium">Metric</th>
              <th className="text-right py-2 px-2 text-muted-foreground font-medium">Unit</th>
              {groundTruth && (
                <th className="text-right py-2 px-2 text-muted-foreground font-medium">
                  Ground Truth
                </th>
              )}
              {firstRunResults.map((r, i) => (
                <th
                  key={r.modelId}
                  className="text-right py-2 px-2 font-medium"
                  style={{ color: getModelColor(i) }}
                >
                  {getModelShortName(r.modelId)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-border/30 hover:bg-muted/20">
                <td className="py-1.5 px-2 text-foreground">{row.label}</td>
                <td className="py-1.5 px-2 text-right text-muted-foreground font-mono">
                  {row.unit}
                </td>
                {groundTruth && (
                  <td className="py-1.5 px-2 text-right font-mono text-foreground">
                    {row.truth !== null ? row.truth.toFixed(1) : "-"}
                  </td>
                )}
                {row.values.map((v) => (
                  <td
                    key={v.modelId}
                    className={`py-1.5 px-2 text-right font-mono ${cellColor(v.errorPercent)}`}
                  >
                    <span>{v.value.toFixed(1)}</span>
                    {v.errorPercent !== null && (
                      <span className="ml-1 text-[10px] opacity-70">
                        ({v.errorPercent.toFixed(1)}%)
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {/* Summary rows */}
            <tr className="border-t-2 border-border">
              <td className="py-2 px-2 font-semibold text-foreground">Accuracy</td>
              <td className="py-2 px-2 text-right text-muted-foreground font-mono">%</td>
              {groundTruth && <td className="py-2 px-2 text-right font-mono text-foreground">-</td>}
              {firstRunResults.map((r) => {
                const s = batchResponse.summary.find((sm) => sm.modelId === r.modelId);
                return (
                  <td key={r.modelId} className="py-2 px-2 text-right font-mono font-semibold text-foreground">
                    {s?.avgAccuracy !== null ? `${s?.avgAccuracy?.toFixed(1)}%` : "-"}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="py-1.5 px-2 text-foreground">Cost</td>
              <td className="py-1.5 px-2 text-right text-muted-foreground font-mono">USD</td>
              {groundTruth && <td className="py-1.5 px-2 text-right font-mono text-foreground">-</td>}
              {firstRunResults.map((r) => {
                const s = batchResponse.summary.find((sm) => sm.modelId === r.modelId);
                return (
                  <td key={r.modelId} className="py-1.5 px-2 text-right font-mono text-muted-foreground">
                    {formatCost(s?.avgCost ?? 0)}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="py-1.5 px-2 text-foreground">Time</td>
              <td className="py-1.5 px-2 text-right text-muted-foreground font-mono">s</td>
              {groundTruth && <td className="py-1.5 px-2 text-right font-mono text-foreground">-</td>}
              {firstRunResults.map((r) => {
                const s = batchResponse.summary.find((sm) => sm.modelId === r.modelId);
                return (
                  <td key={r.modelId} className="py-1.5 px-2 text-right font-mono text-muted-foreground">
                    {((s?.avgDuration ?? 0) / 1000).toFixed(1)}s
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ─── Consistency Test Results ──────────────────────────────────

function ConsistencyResults({ batchResponse }: { batchResponse: BatchTestResponse }) {
  const modelsWithMultipleRuns = batchResponse.summary.filter((s) => s.runs > 1);
  if (modelsWithMultipleRuns.length === 0) return null;

  return (
    <Card className="p-4 bg-card border-border">
      <h3 className="text-sm font-semibold mb-3 text-foreground">Consistency Test</h3>
      <div className="space-y-3">
        {modelsWithMultipleRuns.map((s) => {
          const runs = batchResponse.results.filter(
            (r) => r.modelId === s.modelId && r.result !== null
          );
          const perimeters = runs.map((r) => r.result!.calculations.perimeter);
          const netAreas = runs.map((r) => r.result!.calculations.netWallArea);

          const perimeterMean = perimeters.reduce((a, b) => a + b, 0) / perimeters.length;
          const perimeterStd = Math.sqrt(
            perimeters.reduce((sum, v) => sum + (v - perimeterMean) ** 2, 0) / perimeters.length
          );
          const perimeterConsistency = perimeterMean > 0 ? (1 - perimeterStd / perimeterMean) * 100 : 100;

          const areaMean = netAreas.reduce((a, b) => a + b, 0) / netAreas.length;
          const areaStd = Math.sqrt(
            netAreas.reduce((sum, v) => sum + (v - areaMean) ** 2, 0) / netAreas.length
          );
          const areaConsistency = areaMean > 0 ? (1 - areaStd / areaMean) * 100 : 100;

          return (
            <div key={s.modelId} className="p-3 rounded-md bg-muted/20 border border-border/50">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-semibold text-foreground">
                  {getModelShortName(s.modelId)}
                </span>
                <Badge variant="outline" className="text-[10px] border-border text-muted-foreground">
                  {s.runs} runs
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-muted-foreground mb-1">Perimeter</div>
                  <div className="font-mono text-foreground">
                    {perimeters.map((p) => p.toFixed(1)).join(", ")}
                  </div>
                  <div className="text-muted-foreground mt-0.5">
                    Avg: {perimeterMean.toFixed(1)} | Std: {perimeterStd.toFixed(2)} |{" "}
                    <span className={perimeterConsistency > 99 ? "text-green-400" : "text-yellow-400"}>
                      {perimeterConsistency.toFixed(2)}%
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-1">Net Wall Area</div>
                  <div className="font-mono text-foreground">
                    {netAreas.map((a) => a.toFixed(1)).join(", ")}
                  </div>
                  <div className="text-muted-foreground mt-0.5">
                    Avg: {areaMean.toFixed(1)} | Std: {areaStd.toFixed(2)} |{" "}
                    <span className={areaConsistency > 99 ? "text-green-400" : "text-yellow-400"}>
                      {areaConsistency.toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ─── Main Export ────────────────────────────────────────────────

export interface ModelComparisonProps {
  batchResponse: BatchTestResponse | null;
  groundTruth?: GroundTruth;
  progressMessages?: string[];
  isRunning?: boolean;
}

export function ModelComparison({
  batchResponse,
  groundTruth,
  progressMessages = [],
  isRunning = false,
}: ModelComparisonProps) {
  if (!batchResponse && !isRunning) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        <div className="text-center">
          <svg
            className="w-10 h-10 mx-auto mb-3 text-muted-foreground/40"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5"
            />
          </svg>
          <p className="text-sm">No comparison data yet</p>
          <p className="text-xs mt-1">
            Select multiple models and run batch analysis
          </p>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-4">
        {/* Progress log while running */}
        {isRunning && progressMessages.length > 0 && (
          <Card className="p-4 bg-card border-border">
            <h3 className="text-sm font-semibold mb-2 text-foreground flex items-center gap-2">
              <svg className="w-4 h-4 text-primary animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="60" strokeDashoffset="15" />
              </svg>
              Running Batch Analysis...
            </h3>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {progressMessages.map((msg, i) => (
                <p key={i} className="text-xs font-mono text-muted-foreground">
                  {msg}
                </p>
              ))}
            </div>
          </Card>
        )}

        {batchResponse && (
          <Tabs defaultValue="overview" className="w-full">
            <TabsList className="bg-muted/30 h-8 gap-1 mb-3">
              <TabsTrigger value="overview" className="text-xs px-3 h-7">
                Overview
              </TabsTrigger>
              <TabsTrigger value="detail" className="text-xs px-3 h-7">
                Detail Table
              </TabsTrigger>
              {batchResponse.summary.some((s) => s.runs > 1) && (
                <TabsTrigger value="consistency" className="text-xs px-3 h-7">
                  Consistency
                </TabsTrigger>
              )}
            </TabsList>

            <TabsContent value="overview" className="space-y-4 mt-0">
              <Scorecard summary={batchResponse.summary} />
              <ComparisonRadarChart
                batchResponse={batchResponse}
                groundTruth={groundTruth}
              />
            </TabsContent>

            <TabsContent value="detail" className="mt-0">
              <ComparisonTable
                batchResponse={batchResponse}
                groundTruth={groundTruth}
              />
            </TabsContent>

            <TabsContent value="consistency" className="mt-0">
              <ConsistencyResults batchResponse={batchResponse} />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </ScrollArea>
  );
}
