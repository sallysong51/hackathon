import type { ExteriorCalculation, BuildingData } from "@/lib/ai/types";

// ─── Ground Truth ──────────────────────────────────────────────

export interface GroundTruthOpening {
  code: string;       // e.g. "O 9x21", "UO 10x21"
  width: number;      // mm
  height: number;     // mm
}

export interface GroundTruthWall {
  direction: string;
  length: number;         // mm
  grossArea: number;      // m²
  openingArea: number;    // m²
  netArea: number;        // m²
  openings: GroundTruthOpening[];
}

export interface GroundTruth {
  buildingWidth: number;    // mm
  buildingDepth: number;    // mm
  perimeter: number;        // mm
  groundLevel: number;      // mm (e.g. -400)
  socketTopLevel: number;   // mm (e.g. 0)
  eaveHeight: number;       // mm
  ridgeHeight: number;      // mm
  floorToFloor: number;     // mm
  wallThickness: number;    // mm
  claddingSpec: string;
  walls: GroundTruthWall[];
  totalGrossWallArea: number;   // m²
  totalOpeningArea: number;     // m²
  totalNetWallArea: number;     // m²
  totalCladdingArea: number;    // m² (with waste factor)

  // Official answer fields (from Answers.pdf)
  officialPerimeter?: number;          // m (e.g. 59.43)
  officialSurfaceArea?: number;        // m² (e.g. 238.53)
  officialCladdingLinearMeters?: number; // m (e.g. 1509)
  officialCladdingPanelWidth?: number;   // mm (e.g. 170)
  officialCladdingPanelThickness?: number; // mm (e.g. 28)
}

// ─── Test Case ─────────────────────────────────────────────────

export interface TestCase {
  id: string;
  name: string;
  description: string;
  difficulty: "easy" | "hard";
  files: {
    floorPlan: string;
    elevation: string;
    crossSection: string;
  };
  groundTruth: GroundTruth;
}

// ─── Accuracy Result ───────────────────────────────────────────

export interface FieldComparison {
  expected: number;
  actual: number;
  errorPercent: number;
}

export interface WallAccuracy {
  direction: string;
  grossArea: FieldComparison;
  openingArea: FieldComparison;
  netArea: FieldComparison;
}

export interface AccuracyResult {
  overall: number;
  perimeter: FieldComparison;
  wallAreas: WallAccuracy[];
  totals: {
    grossWallArea: FieldComparison;
    openingArea: FieldComparison;
    netWallArea: FieldComparison;
    claddingArea: FieldComparison;
  };
  openingsDetected: {
    expected: number;
    detected: number;
    missed: string[];
    extra: string[];
  };
}

// ─── Test Run Result ───────────────────────────────────────────

export interface TestRunResult {
  testCaseId: string;
  model: string;
  promptVersion: string;
  building: BuildingData;
  calculations: ExteriorCalculation;
  accuracy: AccuracyResult;
  tokensUsed: { input: number; output: number };
  processingTimeMs: number;
  cost: number;
  timestamp: string;
}

// ─── Official Accuracy (3 key metrics from Answers.pdf) ───────

export interface OfficialAccuracy {
  perimeter: {
    expected: number;    // m
    actual: number;
    errorPercent: number;
  };
  wallArea: {
    expected: number;    // m²
    actual: number;
    errorPercent: number;
  };
  claddingLinearMeters: {
    expected: number;    // m
    actual: number;
    errorPercent: number;
  };
  overallAccuracy: number; // weighted average of 3 metrics
}

// ─── E2E Test Types ───────────────────────────────────────────

export interface E2ETestConfig {
  testCaseId: string;
  models: string[];          // AI Gateway model IDs
  promptVersion: string;
  temperature?: number;
  runs?: number;             // repeat for consistency
}

export interface E2EModelAnalysis {
  modelId: string;
  runNumber: number;
  building: BuildingData | null;
  calculations: ExteriorCalculation | null;
  accuracy: AccuracyResult | null;
  officialAccuracy: OfficialAccuracy | null;
  cost: number;
  timeMs: number;
  tokensUsed: { input: number; output: number };
  error: string | null;
}

export interface E2EStepProgress {
  modelId: string;
  step: "floor-plan" | "elevation" | "section" | "calculating";
  status: "pending" | "running" | "done" | "error";
  timeMs?: number;
  message?: string;
}

export interface E2ETestResult {
  testCaseId: string;
  analyses: E2EModelAnalysis[];
  comparison: {
    bestModel: string;
    bestAccuracy: number;
    cheapestModel: string;
    cheapestCost: number;
    fastestModel: string;
    fastestTime: number;
    recommendation: string;
  } | null;
  totalTimeMs: number;
}

// ─── Improvement Suggestions ──────────────────────────────────

export interface Suggestion {
  issue: string;
  category: "missing_opening" | "wrong_dimension" | "wrong_height" | "wrong_count" | "wrong_perimeter" | "wrong_area";
  severity: "low" | "medium" | "high";
  suggestedFix: string;
  affectedAccuracy: number; // impact on overall accuracy (%)
}
