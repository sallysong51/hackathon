"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { OfficialAccuracy } from "@/lib/test/types";

// ─── Metric row ───────────────────────────────────────────────

function MetricRow({
  label,
  expected,
  actual,
  errorPercent,
  unit,
}: {
  label: string;
  expected: number;
  actual: number;
  errorPercent: number;
  unit: string;
}) {
  const color =
    errorPercent <= 5 ? "text-green-500" :
    errorPercent <= 15 ? "text-yellow-500" :
    "text-red-500";

  const bgColor =
    errorPercent <= 5 ? "bg-green-500/5" :
    errorPercent <= 15 ? "bg-yellow-500/5" :
    "bg-red-500/5";

  return (
    <tr className={`border-b border-border ${bgColor}`}>
      <td className="py-3 px-4 text-sm text-foreground font-medium">{label}</td>
      <td className="py-3 px-4 text-sm font-mono text-right text-muted-foreground">
        {expected.toFixed(2)} {unit}
      </td>
      <td className="py-3 px-4 text-sm font-mono text-right text-foreground font-semibold">
        {actual.toFixed(2)} {unit}
      </td>
      <td className="py-3 px-4 text-sm font-mono text-right">
        <span className={color}>{errorPercent.toFixed(1)}%</span>
      </td>
    </tr>
  );
}

// ─── Main component ───────────────────────────────────────────

interface OfficialScorecardProps {
  modelId: string;
  officialAccuracy: OfficialAccuracy;
}

export function OfficialScorecard({ modelId, officialAccuracy: oa }: OfficialScorecardProps) {
  const shortName = modelId.split("/")[1] ?? modelId;
  const overallColor =
    oa.overallAccuracy >= 90 ? "text-green-500" :
    oa.overallAccuracy >= 70 ? "text-yellow-500" :
    "text-red-500";

  return (
    <Card className="bg-card border-border overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/50">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">{shortName}</Badge>
          <span className="text-xs text-muted-foreground">Official Answers vs AI Result</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Overall:</span>
          <span className={`text-xl font-bold font-mono ${overallColor}`}>
            {oa.overallAccuracy.toFixed(1)}%
          </span>
        </div>
      </div>

      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            <th className="text-left text-xs text-muted-foreground py-2 px-4 font-medium">Metric</th>
            <th className="text-right text-xs text-muted-foreground py-2 px-4 font-medium">Official</th>
            <th className="text-right text-xs text-muted-foreground py-2 px-4 font-medium">AI Result</th>
            <th className="text-right text-xs text-muted-foreground py-2 px-4 font-medium">Error</th>
          </tr>
        </thead>
        <tbody>
          <MetricRow
            label="Perimeter"
            expected={oa.perimeter.expected}
            actual={oa.perimeter.actual}
            errorPercent={oa.perimeter.errorPercent}
            unit="m"
          />
          <MetricRow
            label="Surface Area"
            expected={oa.wallArea.expected}
            actual={oa.wallArea.actual}
            errorPercent={oa.wallArea.errorPercent}
            unit="m²"
          />
          <MetricRow
            label="Cladding (linear)"
            expected={oa.claddingLinearMeters.expected}
            actual={oa.claddingLinearMeters.actual}
            errorPercent={oa.claddingLinearMeters.errorPercent}
            unit="m"
          />
        </tbody>
      </table>

      <div className="px-4 py-2 border-t border-border bg-muted/20 text-[10px] text-muted-foreground">
        Material: VAAKAULKOVERHOUSPANEELI 28×170 tumma harmaa &middot; Windows/doors not deducted
      </div>
    </Card>
  );
}

// ─── Multi-model comparison scorecard ─────────────────────────

interface MultiScorecardProps {
  results: {
    modelId: string;
    officialAccuracy: OfficialAccuracy | null;
    cost: number;
    timeMs: number;
  }[];
}

export function MultiModelScorecard({ results }: MultiScorecardProps) {
  const sorted = [...results]
    .filter((r) => r.officialAccuracy != null)
    .sort((a, b) => (b.officialAccuracy!.overallAccuracy) - (a.officialAccuracy!.overallAccuracy));

  if (sorted.length === 0) {
    return null;
  }

  return (
    <Card className="bg-card border-border overflow-hidden">
      <div className="px-4 py-3 border-b border-border">
        <h4 className="text-sm font-semibold text-foreground">Model Comparison</h4>
      </div>
      <table className="w-full">
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th className="text-left py-2 px-4 font-medium">#</th>
            <th className="text-left py-2 px-4 font-medium">Model</th>
            <th className="text-right py-2 px-4 font-medium">Accuracy</th>
            <th className="text-right py-2 px-4 font-medium">Perimeter Err</th>
            <th className="text-right py-2 px-4 font-medium">Area Err</th>
            <th className="text-right py-2 px-4 font-medium">Cladding Err</th>
            <th className="text-right py-2 px-4 font-medium">Cost</th>
            <th className="text-right py-2 px-4 font-medium">Time</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => {
            const oa = r.officialAccuracy!;
            const color =
              oa.overallAccuracy >= 90 ? "text-green-500" :
              oa.overallAccuracy >= 70 ? "text-yellow-500" :
              "text-red-500";

            return (
              <tr key={r.modelId} className="border-b border-border">
                <td className="py-2 px-4 text-xs text-muted-foreground">{i + 1}</td>
                <td className="py-2 px-4 text-xs font-medium text-foreground">
                  {r.modelId.split("/")[1] ?? r.modelId}
                </td>
                <td className={`py-2 px-4 text-xs font-mono text-right font-bold ${color}`}>
                  {oa.overallAccuracy.toFixed(1)}%
                </td>
                <td className="py-2 px-4 text-xs font-mono text-right text-muted-foreground">
                  {oa.perimeter.errorPercent.toFixed(1)}%
                </td>
                <td className="py-2 px-4 text-xs font-mono text-right text-muted-foreground">
                  {oa.wallArea.errorPercent.toFixed(1)}%
                </td>
                <td className="py-2 px-4 text-xs font-mono text-right text-muted-foreground">
                  {oa.claddingLinearMeters.errorPercent.toFixed(1)}%
                </td>
                <td className="py-2 px-4 text-xs font-mono text-right text-muted-foreground">
                  ${r.cost.toFixed(4)}
                </td>
                <td className="py-2 px-4 text-xs font-mono text-right text-muted-foreground">
                  {(r.timeMs / 1000).toFixed(1)}s
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
