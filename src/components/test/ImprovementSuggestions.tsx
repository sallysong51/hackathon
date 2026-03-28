"use client";

import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { E2EModelAnalysis, Suggestion, GroundTruth } from "@/lib/test/types";

// ─── Analyze errors and generate suggestions ──────────────────

function analyzeErrors(gt: GroundTruth, analysis: E2EModelAnalysis): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const calc = analysis.calculations;
  if (!calc) return suggestions;

  // 1. Perimeter error
  const expectedPerimeter = gt.officialPerimeter ?? gt.perimeter / 1000;
  if (expectedPerimeter > 0) {
    const pErr = Math.abs(expectedPerimeter - calc.perimeter) / expectedPerimeter * 100;
    if (pErr > 5) {
      const isUnder = calc.perimeter < expectedPerimeter;
      suggestions.push({
        issue: `Perimeter off by ${pErr.toFixed(1)}% (${isUnder ? "under" : "over"}-estimated: ${calc.perimeter.toFixed(2)}m vs ${expectedPerimeter.toFixed(2)}m)`,
        category: "wrong_perimeter",
        severity: pErr > 15 ? "high" : "medium",
        suggestedFix: isUnder
          ? "AI may be treating the building as a simple rectangle. Add prompt instruction: 'Check for protruding porches (kuisti), bay windows, or recesses that add to the perimeter. Trace the full exterior outline.'"
          : "AI may be counting interior walls or double-counting segments. Add: 'Only count exterior-facing wall segments. Do not include interior partition walls.'",
        affectedAccuracy: pErr / 3, // 1/3 weight
      });
    }
  }

  // 2. Gross wall area error
  const expectedArea = gt.officialSurfaceArea ?? gt.totalGrossWallArea;
  if (expectedArea > 0) {
    const aErr = Math.abs(expectedArea - calc.grossWallArea) / expectedArea * 100;
    if (aErr > 5) {
      suggestions.push({
        issue: `Gross wall area off by ${aErr.toFixed(1)}% (${calc.grossWallArea.toFixed(2)}m² vs ${expectedArea.toFixed(2)}m²)`,
        category: "wrong_area",
        severity: aErr > 15 ? "high" : "medium",
        suggestedFix:
          "Check if wall height is correctly read from elevation. Ensure all wall segments (including porch walls) are included. Verify socket height is excluded from cladding area.",
        affectedAccuracy: aErr / 3,
      });
    }
  }

  // 3. Cladding linear meters
  const expectedCladding = gt.officialCladdingLinearMeters ?? 0;
  if (expectedCladding > 0) {
    const cErr = Math.abs(expectedCladding - calc.cladding.linearMeters) / expectedCladding * 100;
    if (cErr > 5) {
      suggestions.push({
        issue: `Cladding linear meters off by ${cErr.toFixed(1)}% (${calc.cladding.linearMeters.toFixed(0)}m vs ${expectedCladding}m)`,
        category: "wrong_dimension",
        severity: cErr > 15 ? "high" : "medium",
        suggestedFix:
          "Linear meters = gross wall area / panel width. Check panel width is read correctly (should be 170mm for this building). Verify gross area includes gable triangles if applicable.",
        affectedAccuracy: cErr / 3,
      });
    }
  }

  // 4. Missing openings
  const gtOpeningCodes = gt.walls.flatMap((w) => w.openings.map((o) => o.code));
  const aiOpeningCodes = analysis.building?.floorPlan.openings.map((o) => o.code) ?? [];
  const missed = gtOpeningCodes.filter((code) => !aiOpeningCodes.includes(code));
  if (missed.length > 0) {
    suggestions.push({
      issue: `${missed.length} opening(s) not detected: ${missed.slice(0, 5).join(", ")}${missed.length > 5 ? "..." : ""}`,
      category: "missing_opening",
      severity: missed.length > 3 ? "high" : "medium",
      suggestedFix:
        "Add to prompt: 'List EVERY window and door visible in the floor plan. Check all four walls. Include small windows (e.g. bathroom, storage). Count symmetric openings on both units.'",
      affectedAccuracy: missed.length * 1.5,
    });
  }

  // 5. Wall height check
  if (gt.eaveHeight > 0 && analysis.building) {
    const aiFace = analysis.building.elevation.faces[0];
    if (aiFace) {
      const hErr = Math.abs(gt.eaveHeight - aiFace.eaveHeight) / gt.eaveHeight * 100;
      if (hErr > 5) {
        suggestions.push({
          issue: `Eave height off by ${hErr.toFixed(1)}% (${aiFace.eaveHeight}mm vs ${gt.eaveHeight}mm)`,
          category: "wrong_height",
          severity: hErr > 15 ? "high" : "medium",
          suggestedFix:
            "Verify the AI reads the correct height annotation. Finnish drawings use 'räystäs' for eave. Check if ground level offset (-0.400) is applied correctly.",
          affectedAccuracy: hErr / 5,
        });
      }
    }
  }

  // Sort by severity then impact
  const severityOrder = { high: 0, medium: 1, low: 2 };
  suggestions.sort((a, b) => {
    const diff = severityOrder[a.severity] - severityOrder[b.severity];
    if (diff !== 0) return diff;
    return b.affectedAccuracy - a.affectedAccuracy;
  });

  return suggestions;
}

// ─── Component ────────────────────────────────────────────────

interface ImprovementSuggestionsProps {
  analysis: E2EModelAnalysis;
  groundTruth: GroundTruth;
}

const SEVERITY_COLORS = {
  high: "bg-red-500/10 text-red-500 border-red-500/20",
  medium: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
  low: "bg-blue-500/10 text-blue-500 border-blue-500/20",
};

export function ImprovementSuggestions({ analysis, groundTruth }: ImprovementSuggestionsProps) {
  const suggestions = useMemo(
    () => analyzeErrors(groundTruth, analysis),
    [groundTruth, analysis]
  );

  if (suggestions.length === 0) {
    return (
      <Card className="p-4 bg-card border-border">
        <div className="flex items-center gap-2 text-sm text-green-500">
          <span>&#x2705;</span>
          <span>All metrics within acceptable range. No improvements needed.</span>
        </div>
      </Card>
    );
  }

  const totalImpact = suggestions.reduce((s, sg) => s + sg.affectedAccuracy, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h4 className="text-xs font-semibold text-foreground">
          {suggestions.length} Improvement{suggestions.length !== 1 ? "s" : ""} Found
        </h4>
        <span className="text-[10px] text-muted-foreground font-mono">
          Est. impact: +{totalImpact.toFixed(1)}% accuracy
        </span>
      </div>

      {suggestions.map((s, i) => (
        <Card key={i} className="p-3 bg-card border-border space-y-2">
          <div className="flex items-start gap-2">
            <Badge
              variant="outline"
              className={`text-[9px] shrink-0 ${SEVERITY_COLORS[s.severity]}`}
            >
              {s.severity.toUpperCase()}
            </Badge>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-foreground">{s.issue}</p>
            </div>
            <Badge variant="outline" className="text-[9px] font-mono shrink-0">
              {s.category}
            </Badge>
          </div>

          <div className="bg-muted/30 rounded p-2">
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground">Fix: </span>
              {s.suggestedFix}
            </p>
          </div>

          <div className="text-[9px] text-muted-foreground font-mono">
            Estimated accuracy impact: +{s.affectedAccuracy.toFixed(1)}%
          </div>
        </Card>
      ))}
    </div>
  );
}
