"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { E2EModelAnalysis } from "@/lib/test/types";
import type { GroundTruth } from "@/lib/test/types";

// ─── Accuracy indicator helpers ───────────────────────────────

type AccuracyLevel = "match" | "close" | "off" | "unknown";

function getAccuracyLevel(expected: number, actual: number): AccuracyLevel {
  if (expected === 0 && actual === 0) return "match";
  if (expected === 0) return "unknown";
  const err = Math.abs(expected - actual) / Math.abs(expected) * 100;
  if (err < 2) return "match";
  if (err < 10) return "close";
  return "off";
}

const LEVEL_STYLES: Record<AccuracyLevel, { icon: string; color: string }> = {
  match:   { icon: "\u2705", color: "text-green-500" },
  close:   { icon: "\u26A0\uFE0F", color: "text-yellow-500" },
  off:     { icon: "\u274C", color: "text-red-500" },
  unknown: { icon: "\u2753", color: "text-muted-foreground" },
};

function AccuracyIcon({ level }: { level: AccuracyLevel }) {
  const style = LEVEL_STYLES[level];
  return <span className={`text-xs ${style.color}`}>{style.icon}</span>;
}

function ErrorBadge({ expected, actual }: { expected: number; actual: number }) {
  if (expected === 0) return null;
  const err = ((actual - expected) / expected) * 100;
  const sign = err >= 0 ? "+" : "";
  const color =
    Math.abs(err) < 2 ? "bg-green-500/10 text-green-500 border-green-500/20" :
    Math.abs(err) < 10 ? "bg-yellow-500/10 text-yellow-500 border-yellow-500/20" :
    "bg-red-500/10 text-red-500 border-red-500/20";
  return (
    <Badge variant="outline" className={`text-[9px] font-mono ${color}`}>
      {sign}{err.toFixed(1)}%
    </Badge>
  );
}

// ─── Value Row ────────────────────────────────────────────────

function ValueRow({
  label,
  expected,
  actual,
  unit,
}: {
  label: string;
  expected: number;
  actual: number;
  unit: string;
}) {
  const level = getAccuracyLevel(expected, actual);
  return (
    <div className="flex items-center gap-2 py-1.5 px-2 hover:bg-muted/30 rounded text-xs">
      <AccuracyIcon level={level} />
      <span className="flex-1 text-foreground">{label}</span>
      <span className="font-mono text-muted-foreground w-24 text-right">
        {expected !== 0 ? `${expected.toFixed(2)} ${unit}` : "—"}
      </span>
      <span className="font-mono text-foreground w-24 text-right">
        {actual.toFixed(2)} {unit}
      </span>
      <div className="w-16 text-right">
        <ErrorBadge expected={expected} actual={actual} />
      </div>
    </div>
  );
}

// ─── Section Header ───────────────────────────────────────────

function SectionHeader({
  title,
  expanded,
  onToggle,
}: {
  title: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className="flex items-center gap-2 w-full py-2 px-2 text-xs font-semibold text-foreground hover:bg-muted/30 rounded"
    >
      <span className="text-muted-foreground">{expanded ? "▼" : "▶"}</span>
      {title}
    </button>
  );
}

// ─── Main DebugView Component ─────────────────────────────────

interface DebugViewProps {
  analysis: E2EModelAnalysis;
  groundTruth: GroundTruth;
}

export function DebugView({ analysis, groundTruth: gt }: DebugViewProps) {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(["official", "dimensions", "heights"])
  );

  const calc = analysis.calculations;
  if (!calc) {
    return (
      <Card className="p-4 bg-card border-border">
        <p className="text-sm text-muted-foreground">No analysis data available.</p>
      </Card>
    );
  }

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-2">
      {/* Header with legend */}
      <div className="flex items-center gap-4 text-[10px] text-muted-foreground px-2">
        <span className="flex items-center gap-1">
          <AccuracyIcon level="match" /> {"< 2% error"}
        </span>
        <span className="flex items-center gap-1">
          <AccuracyIcon level="close" /> 2-10% error
        </span>
        <span className="flex items-center gap-1">
          <AccuracyIcon level="off" /> {">"} 10% error
        </span>
        <span className="flex items-center gap-1">
          <AccuracyIcon level="unknown" /> No reference
        </span>
      </div>

      {/* Column headers */}
      <div className="flex items-center gap-2 py-1 px-2 text-[10px] font-medium text-muted-foreground border-b border-border">
        <span className="w-4" />
        <span className="flex-1">Field</span>
        <span className="w-24 text-right">Expected</span>
        <span className="w-24 text-right">AI Result</span>
        <span className="w-16 text-right">Error</span>
      </div>

      {/* Official Answers */}
      <Card className="bg-card border-border overflow-hidden">
        <SectionHeader
          title="Official Answers (Answers.pdf)"
          expanded={expandedSections.has("official")}
          onToggle={() => toggleSection("official")}
        />
        {expandedSections.has("official") && (
          <div className="border-t border-border">
            <ValueRow
              label="Perimeter"
              expected={gt.officialPerimeter ?? gt.perimeter / 1000}
              actual={calc.perimeter}
              unit="m"
            />
            <ValueRow
              label="Surface Area (gross)"
              expected={gt.officialSurfaceArea ?? gt.totalGrossWallArea}
              actual={calc.grossWallArea}
              unit="m²"
            />
            <ValueRow
              label="Cladding (linear meters)"
              expected={gt.officialCladdingLinearMeters ?? 0}
              actual={calc.cladding.linearMeters}
              unit="m"
            />
          </div>
        )}
      </Card>

      {/* Building Dimensions */}
      <Card className="bg-card border-border overflow-hidden">
        <SectionHeader
          title="Building Dimensions"
          expanded={expandedSections.has("dimensions")}
          onToggle={() => toggleSection("dimensions")}
        />
        {expandedSections.has("dimensions") && (
          <div className="border-t border-border">
            <ValueRow
              label="Building Width"
              expected={gt.buildingWidth}
              actual={analysis.building?.floorPlan.buildingWidth ?? 0}
              unit="mm"
            />
            <ValueRow
              label="Building Depth"
              expected={gt.buildingDepth}
              actual={analysis.building?.floorPlan.buildingDepth ?? 0}
              unit="mm"
            />
            <ValueRow
              label="Wall Thickness"
              expected={gt.wallThickness}
              actual={analysis.building?.section.wallThickness ?? 0}
              unit="mm"
            />
          </div>
        )}
      </Card>

      {/* Heights */}
      <Card className="bg-card border-border overflow-hidden">
        <SectionHeader
          title="Heights"
          expanded={expandedSections.has("heights")}
          onToggle={() => toggleSection("heights")}
        />
        {expandedSections.has("heights") && (
          <div className="border-t border-border">
            <ValueRow
              label="Eave Height"
              expected={gt.eaveHeight}
              actual={analysis.building?.elevation.faces[0]?.eaveHeight ?? 0}
              unit="mm"
            />
            <ValueRow
              label="Ridge Height"
              expected={gt.ridgeHeight}
              actual={analysis.building?.elevation.faces[0]?.ridgeHeight ?? 0}
              unit="mm"
            />
            <ValueRow
              label="Floor to Floor"
              expected={gt.floorToFloor}
              actual={analysis.building?.section.floorToFloorHeight ?? 0}
              unit="mm"
            />
            <ValueRow
              label="Ground Level"
              expected={gt.groundLevel}
              actual={analysis.building?.elevation.groundLevel ?? 0}
              unit="mm"
            />
          </div>
        )}
      </Card>

      {/* Wall Breakdown */}
      <Card className="bg-card border-border overflow-hidden">
        <SectionHeader
          title="Wall Breakdown"
          expanded={expandedSections.has("walls")}
          onToggle={() => toggleSection("walls")}
        />
        {expandedSections.has("walls") && (
          <div className="border-t border-border">
            {gt.walls.map((gtWall) => {
              const aiWall = calc.wallBreakdown.find(
                (w) => w.direction.toLowerCase() === gtWall.direction.toLowerCase()
              );
              return (
                <div key={gtWall.direction}>
                  <div className="px-2 py-1 text-[10px] font-semibold text-primary capitalize bg-primary/5">
                    {gtWall.direction} Wall
                  </div>
                  <ValueRow
                    label="  Gross Area"
                    expected={gtWall.grossArea}
                    actual={aiWall?.grossArea ?? 0}
                    unit="m²"
                  />
                  <ValueRow
                    label="  Opening Area"
                    expected={gtWall.openingArea}
                    actual={aiWall?.openingArea ?? 0}
                    unit="m²"
                  />
                  <ValueRow
                    label="  Net Area"
                    expected={gtWall.netArea}
                    actual={aiWall?.netArea ?? 0}
                    unit="m²"
                  />
                </div>
              );
            })}

            {/* Totals */}
            <div className="px-2 py-1 text-[10px] font-semibold text-foreground bg-muted/50 border-t border-border">
              Totals
            </div>
            <ValueRow
              label="  Total Gross Area"
              expected={gt.totalGrossWallArea}
              actual={calc.grossWallArea}
              unit="m²"
            />
            <ValueRow
              label="  Total Opening Area"
              expected={gt.totalOpeningArea}
              actual={calc.totalOpeningArea}
              unit="m²"
            />
            <ValueRow
              label="  Total Net Area"
              expected={gt.totalNetWallArea}
              actual={calc.netWallArea}
              unit="m²"
            />
          </div>
        )}
      </Card>

      {/* Openings detected */}
      <Card className="bg-card border-border overflow-hidden">
        <SectionHeader
          title="Openings Detected"
          expanded={expandedSections.has("openings")}
          onToggle={() => toggleSection("openings")}
        />
        {expandedSections.has("openings") && (
          <div className="border-t border-border p-2">
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div className="text-center p-2 bg-muted/30 rounded">
                <div className="text-lg font-bold font-mono">
                  {gt.walls.flatMap((w) => w.openings).length}
                </div>
                <div className="text-[10px] text-muted-foreground">Expected</div>
              </div>
              <div className="text-center p-2 bg-muted/30 rounded">
                <div className="text-lg font-bold font-mono">
                  {analysis.building?.floorPlan.openings.length ?? 0}
                </div>
                <div className="text-[10px] text-muted-foreground">Detected</div>
              </div>
            </div>

            {/* List AI-detected openings */}
            <div className="space-y-1">
              {(analysis.building?.floorPlan.openings ?? []).map((op, i) => {
                const gtCodes = gt.walls.flatMap((w) => w.openings.map((o) => o.code));
                const matched = gtCodes.includes(op.code);
                return (
                  <div
                    key={i}
                    className={`flex items-center gap-2 text-xs px-2 py-1 rounded ${
                      matched ? "bg-green-500/5" : "bg-yellow-500/5"
                    }`}
                  >
                    <span>{matched ? "\u2705" : "\u26A0\uFE0F"}</span>
                    <span className="font-mono text-foreground">{op.code}</span>
                    <span className="text-muted-foreground">
                      {op.width}×{op.height}mm
                    </span>
                    <span className="text-muted-foreground capitalize">{op.wallDirection}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
