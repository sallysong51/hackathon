import type { ExteriorCalculation, BuildingData } from "@/lib/ai/types";
import type { GroundTruth, AccuracyResult, FieldComparison, WallAccuracy } from "./types";

const WEIGHTS = {
  perimeter: 0.20,
  grossWallArea: 0.25,
  openingArea: 0.25,
  netWallArea: 0.30,
};

function compareField(expected: number, actual: number): FieldComparison {
  if (expected === 0 && actual === 0) {
    return { expected, actual, errorPercent: 0 };
  }
  if (expected === 0) {
    return { expected, actual, errorPercent: 100 };
  }
  const errorPercent = Math.abs(expected - actual) / Math.abs(expected) * 100;
  return {
    expected: round2(expected),
    actual: round2(actual),
    errorPercent: round2(errorPercent),
  };
}

function fieldAccuracy(comparison: FieldComparison): number {
  return Math.max(0, 100 - comparison.errorPercent);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateAccuracy(
  groundTruth: GroundTruth,
  calculations: ExteriorCalculation,
  building: BuildingData
): AccuracyResult {
  const perimeterComparison = compareField(
    groundTruth.perimeter / 1000,
    calculations.perimeter
  );

  const wallAreas: WallAccuracy[] = groundTruth.walls.map((gtWall) => {
    const aiWall = calculations.wallBreakdown.find(
      (w) => w.direction.toLowerCase() === gtWall.direction.toLowerCase()
    );

    if (!aiWall) {
      return {
        direction: gtWall.direction,
        grossArea: compareField(gtWall.grossArea, 0),
        openingArea: compareField(gtWall.openingArea, 0),
        netArea: compareField(gtWall.netArea, 0),
      };
    }

    return {
      direction: gtWall.direction,
      grossArea: compareField(gtWall.grossArea, aiWall.grossArea),
      openingArea: compareField(gtWall.openingArea, aiWall.openingArea),
      netArea: compareField(gtWall.netArea, aiWall.netArea),
    };
  });

  const totals = {
    grossWallArea: compareField(
      groundTruth.totalGrossWallArea,
      calculations.grossWallArea
    ),
    openingArea: compareField(
      groundTruth.totalOpeningArea,
      calculations.totalOpeningArea
    ),
    netWallArea: compareField(
      groundTruth.totalNetWallArea,
      calculations.netWallArea
    ),
    claddingArea: compareField(
      groundTruth.totalCladdingArea,
      calculations.claddingArea
    ),
  };

  const gtOpeningCodes = groundTruth.walls.flatMap((w) =>
    w.openings.map((o) => o.code)
  );
  const aiOpeningCodes = building.floorPlan.openings.map((o) => o.code);

  const missed = gtOpeningCodes.filter((code) => !aiOpeningCodes.includes(code));
  const extra = aiOpeningCodes.filter((code) => !gtOpeningCodes.includes(code));

  const openingsDetected = {
    expected: gtOpeningCodes.length,
    detected: aiOpeningCodes.length,
    missed,
    extra,
  };

  const overall = round2(
    WEIGHTS.perimeter * fieldAccuracy(perimeterComparison) +
    WEIGHTS.grossWallArea * fieldAccuracy(totals.grossWallArea) +
    WEIGHTS.openingArea * fieldAccuracy(totals.openingArea) +
    WEIGHTS.netWallArea * fieldAccuracy(totals.netWallArea)
  );

  return {
    overall,
    perimeter: perimeterComparison,
    wallAreas,
    totals,
    openingsDetected,
  };
}
