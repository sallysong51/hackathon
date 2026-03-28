"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WallComparisonChart } from "./wall-comparison-chart";
import type { TestRunResult } from "@/lib/test/types";

interface AccuracyDashboardProps {
  results: TestRunResult[];
}

function AccuracyBar({ label, value }: { label: string; value: number }) {
  const color =
    value >= 90 ? "bg-green-500" : value >= 70 ? "bg-yellow-500" : "bg-red-500";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold text-foreground">
          {value.toFixed(1)}%
        </span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${color}`}
          style={{ width: `${Math.min(100, value)}%` }}
        />
      </div>
    </div>
  );
}

function FieldRow({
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
  return (
    <tr className="border-b border-border">
      <td className="py-2 text-xs text-foreground">{label}</td>
      <td className="py-2 text-xs font-mono text-right text-muted-foreground">
        {expected.toFixed(2)} {unit}
      </td>
      <td className="py-2 text-xs font-mono text-right text-foreground">
        {actual.toFixed(2)} {unit}
      </td>
      <td className="py-2 text-xs font-mono text-right">
        <span
          className={
            errorPercent <= 5
              ? "text-green-500"
              : errorPercent <= 15
                ? "text-yellow-500"
                : "text-red-500"
          }
        >
          {errorPercent.toFixed(1)}%
        </span>
      </td>
    </tr>
  );
}

function SingleResult({ result }: { result: TestRunResult }) {
  const { accuracy } = result;
  const [, modelName] = result.model.split("/");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="text-xs">
          {modelName}
        </Badge>
        <Badge variant="outline" className="text-xs font-mono">
          {result.promptVersion}
        </Badge>
        <Badge variant="outline" className="text-xs font-mono">
          {(result.processingTimeMs / 1000).toFixed(1)}s
        </Badge>
        <Badge variant="outline" className="text-xs font-mono">
          {result.tokensUsed.input + result.tokensUsed.output} tokens
        </Badge>
      </div>

      <Card className="p-4 bg-card border-border">
        <div className="flex items-center gap-4 mb-4">
          <div className="text-3xl font-bold font-mono text-foreground">
            {accuracy.overall.toFixed(1)}%
          </div>
          <div className="text-xs text-muted-foreground">Overall Accuracy</div>
        </div>
        <div className="space-y-3">
          <AccuracyBar
            label="Perimeter"
            value={Math.max(0, 100 - accuracy.perimeter.errorPercent)}
          />
          <AccuracyBar
            label="Gross Wall Area"
            value={Math.max(0, 100 - accuracy.totals.grossWallArea.errorPercent)}
          />
          <AccuracyBar
            label="Opening Area"
            value={Math.max(0, 100 - accuracy.totals.openingArea.errorPercent)}
          />
          <AccuracyBar
            label="Net Wall Area"
            value={Math.max(0, 100 - accuracy.totals.netWallArea.errorPercent)}
          />
        </div>
      </Card>

      <Tabs defaultValue="summary">
        <TabsList className="bg-transparent h-9 gap-1">
          <TabsTrigger value="summary" className="text-xs rounded px-3">
            Summary
          </TabsTrigger>
          <TabsTrigger value="walls" className="text-xs rounded px-3">
            Wall Comparison
          </TabsTrigger>
          <TabsTrigger value="openings" className="text-xs rounded px-3">
            Openings
          </TabsTrigger>
          <TabsTrigger value="raw" className="text-xs rounded px-3">
            Raw Data
          </TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left text-xs text-muted-foreground py-2">Metric</th>
                  <th className="text-right text-xs text-muted-foreground py-2">Expected</th>
                  <th className="text-right text-xs text-muted-foreground py-2">Actual</th>
                  <th className="text-right text-xs text-muted-foreground py-2">Error</th>
                </tr>
              </thead>
              <tbody>
                <FieldRow label="Perimeter" expected={accuracy.perimeter.expected} actual={accuracy.perimeter.actual} errorPercent={accuracy.perimeter.errorPercent} unit="m" />
                <FieldRow label="Gross Wall Area" expected={accuracy.totals.grossWallArea.expected} actual={accuracy.totals.grossWallArea.actual} errorPercent={accuracy.totals.grossWallArea.errorPercent} unit="m²" />
                <FieldRow label="Opening Area" expected={accuracy.totals.openingArea.expected} actual={accuracy.totals.openingArea.actual} errorPercent={accuracy.totals.openingArea.errorPercent} unit="m²" />
                <FieldRow label="Net Wall Area" expected={accuracy.totals.netWallArea.expected} actual={accuracy.totals.netWallArea.actual} errorPercent={accuracy.totals.netWallArea.errorPercent} unit="m²" />
                <FieldRow label="Cladding Area" expected={accuracy.totals.claddingArea.expected} actual={accuracy.totals.claddingArea.actual} errorPercent={accuracy.totals.claddingArea.errorPercent} unit="m²" />
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="walls" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <WallComparisonChart accuracy={accuracy} />
          </Card>
        </TabsContent>

        <TabsContent value="openings" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="text-center">
                <div className="text-2xl font-bold font-mono text-foreground">
                  {accuracy.openingsDetected.expected}
                </div>
                <div className="text-xs text-muted-foreground">Expected</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold font-mono text-foreground">
                  {accuracy.openingsDetected.detected}
                </div>
                <div className="text-xs text-muted-foreground">Detected</div>
              </div>
            </div>
            {accuracy.openingsDetected.missed.length > 0 && (
              <div className="mb-3">
                <div className="text-xs font-semibold text-red-500 mb-1">
                  Missed ({accuracy.openingsDetected.missed.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {accuracy.openingsDetected.missed.map((code, i) => (
                    <Badge key={i} variant="outline" className="text-xs text-red-500 border-red-500/30">
                      {code}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {accuracy.openingsDetected.extra.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-yellow-500 mb-1">
                  Extra ({accuracy.openingsDetected.extra.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {accuracy.openingsDetected.extra.map((code, i) => (
                    <Badge key={i} variant="outline" className="text-xs text-yellow-500 border-yellow-500/30">
                      {code}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="raw" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <pre className="text-xs font-mono text-muted-foreground overflow-auto max-h-[400px]">
              {JSON.stringify(result, null, 2)}
            </pre>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function AccuracyDashboard({ results }: AccuracyDashboardProps) {
  if (results.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
        Run tests to see accuracy results
      </div>
    );
  }

  if (results.length > 1) {
    return (
      <div className="space-y-6">
        <Card className="p-4 bg-card border-border">
          <h3 className="text-sm font-semibold mb-3 text-foreground">
            Model Comparison
          </h3>
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left text-xs text-muted-foreground py-2">Model</th>
                <th className="text-right text-xs text-muted-foreground py-2">Accuracy</th>
                <th className="text-right text-xs text-muted-foreground py-2">Time</th>
                <th className="text-right text-xs text-muted-foreground py-2">Tokens</th>
              </tr>
            </thead>
            <tbody>
              {results
                .sort((a, b) => b.accuracy.overall - a.accuracy.overall)
                .map((r, i) => (
                  <tr key={i} className="border-b border-border">
                    <td className="py-2 text-xs text-foreground">
                      {r.model.split("/")[1]}
                    </td>
                    <td className="py-2 text-xs font-mono text-right">
                      <span
                        className={
                          r.accuracy.overall >= 90
                            ? "text-green-500"
                            : r.accuracy.overall >= 70
                              ? "text-yellow-500"
                              : "text-red-500"
                        }
                      >
                        {r.accuracy.overall.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-2 text-xs font-mono text-right text-muted-foreground">
                      {(r.processingTimeMs / 1000).toFixed(1)}s
                    </td>
                    <td className="py-2 text-xs font-mono text-right text-muted-foreground">
                      {r.tokensUsed.input + r.tokensUsed.output}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>

        {results.map((r, i) => (
          <div key={i}>
            <SingleResult result={r} />
          </div>
        ))}
      </div>
    );
  }

  return <SingleResult result={results[0]} />;
}
