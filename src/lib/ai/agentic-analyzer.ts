import { generateText, Output } from "ai";
import { z } from "zod";
import type {
  FloorPlanResult,
  ElevationResult,
  SectionResult,
  BuildingData,
  AILogEntry,
  AgenticConfig,
  AgentStep,
  AgentStepStatus,
  CrossValidationCheck,
  SanityCheckResult,
  AgenticAnalysisResult,
  AnalysisStepName,
} from "./types";
import {
  floorPlanResultSchema,
  elevationResultSchema,
  sectionResultSchema,
  DEFAULT_AGENTIC_CONFIG,
} from "./types";
import {
  FLOOR_PLAN_PROMPT,
  ELEVATION_PROMPT,
  SECTION_PROMPT,
  SELF_VALIDATION_PROMPT,
  COMPREHENSIVE_PROMPT,
} from "./prompts";
import { calculateExterior } from "./calculations";
import { calculateCost } from "./cost-tracker";

// ─── Validation Schemas ────────────────────────────────────────

const selfValidationSchema = z.object({
  checks: z.array(
    z.object({
      name: z.string(),
      passed: z.boolean(),
      valueA: z.number(),
      valueB: z.number(),
      sourceA: z.string(),
      sourceB: z.string(),
      trustedSource: z.string(),
      correctedValue: z.number().nullable(),
      note: z.string(),
    })
  ),
  overallConsistent: z.boolean(),
  confidence: z.number(),
  corrections: z
    .object({
      floorPlan: z.record(z.string(), z.unknown()).optional(),
      elevation: z.record(z.string(), z.unknown()).optional(),
      section: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

const comprehensiveSchema = z.object({
  perimeter: z.object({
    segments: z.array(
      z.object({ direction: z.string(), lengthMm: z.number() })
    ),
    totalMm: z.number(),
  }),
  wallArea: z.object({
    faces: z.array(
      z.object({
        direction: z.string(),
        length: z.number(),
        height: z.number(),
        area: z.number(),
      })
    ),
    gableArea: z.number(),
    totalGrossArea: z.number(),
  }),
  cladding: z.object({
    material: z.string(),
    linearMeters: z.number(),
    linearMetersWithWaste: z.number(),
  }),
  crossCheck: z.object({
    perimeterTimesHeight: z.number(),
    calculatedArea: z.number(),
    match: z.boolean(),
  }),
  confidence: z.number(),
});

// ─── Helper: single drawing analysis step ──────────────────────

async function analyzeStep<T>(
  step: AnalysisStepName,
  prompt: string,
  schema: Parameters<typeof Output.object>[0]["schema"],
  imageBase64: string,
  modelId: string,
  temperature: number
): Promise<{ data: T | null; log: AILogEntry }> {
  const startTime = Date.now();
  try {
    const result = await generateText({
      model: modelId,
      temperature,
      output: Output.object({ schema }),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image", image: imageBase64 },
          ],
        },
      ],
    });
    const durationMs = Date.now() - startTime;
    return {
      data: result.output as T,
      log: {
        step,
        prompt,
        rawResponse: result.text ?? JSON.stringify(result.output, null, 2),
        parsedData: result.output as FloorPlanResult | ElevationResult | SectionResult,
        tokensUsed: {
          input: result.usage?.inputTokens ?? 0,
          output: result.usage?.outputTokens ?? 0,
        },
        durationMs,
        model: modelId,
        success: true,
      },
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      data: null,
      log: {
        step,
        prompt,
        rawResponse: errorMessage,
        parsedData: null,
        tokensUsed: { input: 0, output: 0 },
        durationMs,
        model: modelId,
        success: false,
        error: errorMessage,
      },
    };
  }
}

// ─── Helper: text-based validation (no image) ──────────────────

async function analyzeText<T>(
  step: AnalysisStepName,
  prompt: string,
  schema: Parameters<typeof Output.object>[0]["schema"],
  modelId: string,
  temperature: number
): Promise<{ data: T | null; log: AILogEntry }> {
  const startTime = Date.now();
  try {
    const result = await generateText({
      model: modelId,
      temperature,
      output: Output.object({ schema }),
      messages: [{ role: "user", content: prompt }],
    });
    const durationMs = Date.now() - startTime;
    return {
      data: result.output as T,
      log: {
        step,
        prompt,
        rawResponse: result.text ?? JSON.stringify(result.output, null, 2),
        parsedData: null,
        tokensUsed: {
          input: result.usage?.inputTokens ?? 0,
          output: result.usage?.outputTokens ?? 0,
        },
        durationMs,
        model: modelId,
        success: true,
      },
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      data: null,
      log: {
        step,
        prompt,
        rawResponse: errorMessage,
        parsedData: null,
        tokensUsed: { input: 0, output: 0 },
        durationMs,
        model: modelId,
        success: false,
        error: errorMessage,
      },
    };
  }
}

// ─── Helper: multi-image analysis ──────────────────────────────

async function analyzeMultiImage<T>(
  step: AnalysisStepName,
  prompt: string,
  schema: Parameters<typeof Output.object>[0]["schema"],
  images: string[],
  modelId: string,
  temperature: number
): Promise<{ data: T | null; log: AILogEntry }> {
  const startTime = Date.now();
  try {
    const content: Array<{ type: "text"; text: string } | { type: "image"; image: string }> = [
      { type: "text", text: prompt },
      ...images.map((img) => ({ type: "image" as const, image: img })),
    ];
    const result = await generateText({
      model: modelId,
      temperature,
      output: Output.object({ schema }),
      messages: [{ role: "user", content }],
    });
    const durationMs = Date.now() - startTime;
    return {
      data: result.output as T,
      log: {
        step,
        prompt,
        rawResponse: result.text ?? JSON.stringify(result.output, null, 2),
        parsedData: null,
        tokensUsed: {
          input: result.usage?.inputTokens ?? 0,
          output: result.usage?.outputTokens ?? 0,
        },
        durationMs,
        model: modelId,
        success: true,
      },
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      data: null,
      log: {
        step,
        prompt,
        rawResponse: errorMessage,
        parsedData: null,
        tokensUsed: { input: 0, output: 0 },
        durationMs,
        model: modelId,
        success: false,
        error: errorMessage,
      },
    };
  }
}

// ─── Cross-Validation Logic (deterministic, no AI call) ────────

function crossValidate(
  fp: FloorPlanResult,
  el: ElevationResult,
  sec: SectionResult
): CrossValidationCheck[] {
  const checks: CrossValidationCheck[] = [];

  // 1. Building width: floor plan dimension vs longest north/south wall segment
  const northSouthSegments = fp.wallSegments.filter((s) =>
    ["north", "south"].includes(s.direction.toLowerCase())
  );
  if (northSouthSegments.length > 0) {
    const longestNS = Math.max(...northSouthSegments.map((s) => s.length));
    const widthDiff = Math.abs(fp.buildingWidth - longestNS);
    checks.push({
      name: "building_width_consistency",
      label: "Building Width (floor plan dim vs wall segment)",
      valueA: fp.buildingWidth,
      valueB: longestNS,
      sourceA: "floor-plan dimensions",
      sourceB: "floor-plan wall segments",
      toleranceMm: 200,
      passed: widthDiff <= 200,
      discrepancyMm: widthDiff,
    });
  }

  // 2. Building depth: floor plan dimension vs longest east/west wall segment
  const eastWestSegments = fp.wallSegments.filter((s) =>
    ["east", "west"].includes(s.direction.toLowerCase())
  );
  if (eastWestSegments.length > 0) {
    const longestEW = Math.max(...eastWestSegments.map((s) => s.length));
    const depthDiff = Math.abs(fp.buildingDepth - longestEW);
    checks.push({
      name: "building_depth_consistency",
      label: "Building Depth (floor plan dim vs wall segment)",
      valueA: fp.buildingDepth,
      valueB: longestEW,
      sourceA: "floor-plan dimensions",
      sourceB: "floor-plan wall segments",
      toleranceMm: 200,
      passed: depthDiff <= 200,
      discrepancyMm: depthDiff,
    });
  }

  // 3. Wall height: section vs elevation
  const southFace = el.faces.find(
    (f) => f.direction.toLowerCase() === "south"
  );
  if (southFace) {
    const elevationWallHeight = southFace.wallHeight;
    const sectionWallHeight = sec.roomHeight; // approximate comparison
    const heightDiff = Math.abs(elevationWallHeight - sectionWallHeight);
    checks.push({
      name: "wall_height",
      label: "Wall Height (elevation vs section room height)",
      valueA: elevationWallHeight,
      valueB: sectionWallHeight,
      sourceA: "elevation",
      sourceB: "section",
      toleranceMm: 300,
      passed: heightDiff <= 300,
      discrepancyMm: heightDiff,
    });
  }

  // 4. Opening count: floor plan vs total
  const fpOpeningCount = fp.openings.length;
  // Check that each opening has a valid wall direction matching a wall segment
  const validDirections = new Set(
    fp.wallSegments.map((s) => s.direction.toLowerCase())
  );
  const orphanedOpenings = fp.openings.filter(
    (o) => !validDirections.has(o.wallDirection.toLowerCase())
  );
  checks.push({
    name: "opening_assignment",
    label: "Openings assigned to valid walls",
    valueA: fpOpeningCount,
    valueB: fpOpeningCount - orphanedOpenings.length,
    sourceA: "floor-plan total openings",
    sourceB: "floor-plan assigned openings",
    toleranceMm: 0,
    passed: orphanedOpenings.length === 0,
    discrepancyMm: orphanedOpenings.length,
  });

  // 5. Floor count consistency
  checks.push({
    name: "floor_count",
    label: "Floor Count (section)",
    valueA: sec.numberOfFloors,
    valueB: sec.numberOfFloors,
    sourceA: "section",
    sourceB: "section",
    toleranceMm: 0,
    passed: sec.numberOfFloors >= 1 && sec.numberOfFloors <= 4,
    discrepancyMm: 0,
  });

  return checks;
}

// ─── Sanity Check (deterministic) ──────────────────────────────

function performSanityCheck(
  building: BuildingData,
  calculations: ReturnType<typeof calculateExterior>
): SanityCheckResult {
  const checks: SanityCheckResult["checks"] = [];

  // Perimeter: typical Finnish residential 20-120m
  checks.push({
    name: "perimeter",
    value: calculations.perimeter,
    unit: "m",
    min: 20,
    max: 120,
    passed: calculations.perimeter >= 20 && calculations.perimeter <= 120,
    description: `Perimeter ${calculations.perimeter}m (expected 20-120m for residential)`,
  });

  // Gross wall area: typical 50-600m²
  checks.push({
    name: "gross_wall_area",
    value: calculations.grossWallArea,
    unit: "m²",
    min: 50,
    max: 600,
    passed: calculations.grossWallArea >= 50 && calculations.grossWallArea <= 600,
    description: `Gross wall area ${calculations.grossWallArea}m² (expected 50-600m²)`,
  });

  // Wall height: 2.4-4.5m per floor
  checks.push({
    name: "wall_height",
    value: calculations.floorHeight,
    unit: "m",
    min: 2.0,
    max: 5.0,
    passed: calculations.floorHeight >= 2.0 && calculations.floorHeight <= 5.0,
    description: `Wall height ${calculations.floorHeight}m (expected 2.0-5.0m)`,
  });

  // Opening ratio: 5-50% of gross wall area
  const openingRatio =
    calculations.grossWallArea > 0
      ? calculations.totalOpeningArea / calculations.grossWallArea
      : 0;
  checks.push({
    name: "opening_ratio",
    value: Math.round(openingRatio * 100),
    unit: "%",
    min: 0,
    max: 50,
    passed: openingRatio >= 0 && openingRatio <= 0.5,
    description: `Opening ratio ${(openingRatio * 100).toFixed(1)}% (expected 0-50%)`,
  });

  // Cross-check: perimeter × height ≈ gross area (within 15%)
  const expectedArea = calculations.perimeter * calculations.floorHeight;
  const areaDiff =
    calculations.grossWallArea > 0
      ? Math.abs(expectedArea - calculations.grossWallArea) / calculations.grossWallArea
      : 0;
  checks.push({
    name: "area_cross_check",
    value: Math.round(areaDiff * 100),
    unit: "%",
    min: 0,
    max: 15,
    passed: areaDiff <= 0.15,
    description: `Perimeter×Height=${expectedArea.toFixed(1)}m² vs GrossArea=${calculations.grossWallArea}m² (${(areaDiff * 100).toFixed(1)}% diff)`,
  });

  // Linear meters sanity: should be > gross area / 0.17 * 0.8 (within 40% of expected)
  const expectedLM = calculations.grossWallArea / 0.17;
  const lmDiff =
    expectedLM > 0
      ? Math.abs(calculations.cladding.linearMeters - expectedLM) / expectedLM
      : 0;
  checks.push({
    name: "linear_meters",
    value: calculations.cladding.linearMeters,
    unit: "m",
    min: expectedLM * 0.6,
    max: expectedLM * 1.4,
    passed: lmDiff <= 0.4,
    description: `Linear meters ${calculations.cladding.linearMeters}m (expected ~${expectedLM.toFixed(0)}m)`,
  });

  return {
    passed: checks.every((c) => c.passed),
    checks,
  };
}

// ─── Cost Tracking Helper ──────────────────────────────────────

function sumTokens(logs: AILogEntry[]): { input: number; output: number } {
  return logs.reduce(
    (acc, l) => ({
      input: acc.input + l.tokensUsed.input,
      output: acc.output + l.tokensUsed.output,
    }),
    { input: 0, output: 0 }
  );
}

function sumCost(logs: AILogEntry[], modelId: string): number {
  return logs.reduce((acc, l) => acc + calculateCost(modelId, l.tokensUsed), 0);
}

// ─── Fallback Building Data ────────────────────────────────────

const FALLBACK_FLOOR_PLAN: FloorPlanResult = {
  buildingWidth: 12000,
  buildingDepth: 8000,
  wallSegments: [
    { direction: "north", length: 12000 },
    { direction: "east", length: 8000 },
    { direction: "south", length: 12000 },
    { direction: "west", length: 8000 },
  ],
  openings: [],
  buildingShape: "rectangular (estimated)",
  symmetry: "unknown",
};

const FALLBACK_ELEVATION: ElevationResult = {
  faces: [
    {
      direction: "south",
      totalHeight: 6000,
      socketHeight: 400,
      wallHeight: 2700,
      eaveHeight: 3100,
      ridgeHeight: 6000,
    },
  ],
  roofType: "gable",
  roofSlope: 27,
  groundLevel: -400,
  claddingType: "Wood panel (estimated)",
  claddingDimensions: "28x170mm",
};

const FALLBACK_SECTION: SectionResult = {
  floorToFloorHeight: 3000,
  roomHeight: 2500,
  totalBuildingHeight: 6500,
  foundationDepth: 800,
  wallThickness: 300,
  insulationThickness: 250,
  numberOfFloors: 1,
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MAIN: Agentic Analysis Pipeline
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export async function agenticAnalyze(
  drawings: { "floor-plan"?: string; elevation?: string; section?: string },
  modelId: string,
  temperature: number = 0.2,
  config: AgenticConfig = DEFAULT_AGENTIC_CONFIG,
  onStep?: (step: AgentStep) => void
): Promise<AgenticAnalysisResult> {
  const totalStart = Date.now();
  const logs: AILogEntry[] = [];
  const agentSteps: AgentStep[] = [];
  let stepId = 0;
  let retryCount = 0;

  function emitStep(
    name: string,
    status: AgentStepStatus,
    durationMs: number,
    detail?: string,
    substeps?: string[]
  ): AgentStep {
    const step: AgentStep = { id: ++stepId, name, status, durationMs, detail, substeps };
    agentSteps.push(step);
    onStep?.(step);
    return step;
  }

  // Helper to check cost ceiling
  function isCostExceeded(): boolean {
    return sumCost(logs, modelId) >= config.maxCostUSD;
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 1: Initial 3-step analysis (same as existing pipeline)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  let floorPlanData: FloorPlanResult | null = null;
  if (drawings["floor-plan"]) {
    const s = Date.now();
    const result = await analyzeStep<FloorPlanResult>(
      "floor-plan",
      FLOOR_PLAN_PROMPT,
      floorPlanResultSchema,
      drawings["floor-plan"],
      modelId,
      temperature
    );
    floorPlanData = result.data;
    logs.push(result.log);
    emitStep(
      "Floor Plan Analysis",
      result.data ? "success" : "error",
      Date.now() - s,
      result.data
        ? `${result.data.wallSegments.length} walls, ${result.data.openings.length} openings`
        : result.log.error
    );
  }

  let elevationData: ElevationResult | null = null;
  if (drawings.elevation && isCostExceeded()) {
    emitStep("Elevation Analysis", "skipped", 0, "Cost ceiling reached");
  } else if (drawings.elevation) {
    const s = Date.now();
    const result = await analyzeStep<ElevationResult>(
      "elevation",
      ELEVATION_PROMPT,
      elevationResultSchema,
      drawings.elevation,
      modelId,
      temperature
    );
    elevationData = result.data;
    logs.push(result.log);
    emitStep(
      "Elevation Analysis",
      result.data ? "success" : "error",
      Date.now() - s,
      result.data
        ? `${result.data.faces.length} faces, roof: ${result.data.roofType}`
        : result.log.error
    );
  }

  let sectionData: SectionResult | null = null;
  if (drawings.section && isCostExceeded()) {
    emitStep("Section Analysis", "skipped", 0, "Cost ceiling reached");
  } else if (drawings.section) {
    const s = Date.now();
    const result = await analyzeStep<SectionResult>(
      "section",
      SECTION_PROMPT,
      sectionResultSchema,
      drawings.section,
      modelId,
      temperature
    );
    sectionData = result.data;
    logs.push(result.log);
    emitStep(
      "Section Analysis",
      result.data ? "success" : "error",
      Date.now() - s,
      result.data
        ? `${result.data.numberOfFloors} floor(s), room height: ${result.data.roomHeight}mm`
        : result.log.error
    );
  }

  // Use fallbacks for any missing data — spread-copy to avoid mutating module constants
  const fp: FloorPlanResult = floorPlanData
    ? { ...floorPlanData, wallSegments: [...floorPlanData.wallSegments], openings: [...floorPlanData.openings] }
    : { ...FALLBACK_FLOOR_PLAN, wallSegments: [...FALLBACK_FLOOR_PLAN.wallSegments], openings: [] };
  const el: ElevationResult = elevationData
    ? { ...elevationData, faces: [...elevationData.faces] }
    : { ...FALLBACK_ELEVATION, faces: [...FALLBACK_ELEVATION.faces] };
  const sec: SectionResult = sectionData
    ? { ...sectionData }
    : { ...FALLBACK_SECTION };

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 2: Self-Validation (AI reviews its own results)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  let selfValConfidence = 1.0;

  if (config.crossValidate && !isCostExceeded()) {
    const s = Date.now();
    const validationPrompt = SELF_VALIDATION_PROMPT
      .replace("{floorPlanResult}", JSON.stringify(fp, null, 2))
      .replace("{elevationResult}", JSON.stringify(el, null, 2))
      .replace("{sectionResult}", JSON.stringify(sec, null, 2));

    const valResult = await analyzeText<z.infer<typeof selfValidationSchema>>(
      "self-validation",
      validationPrompt,
      selfValidationSchema,
      modelId,
      temperature
    );
    logs.push(valResult.log);

    if (valResult.data) {
      selfValConfidence = valResult.data.confidence;
      const failedChecks = valResult.data.checks.filter((c) => !c.passed);
      const substeps = valResult.data.checks.map(
        (c) => `${c.name}: ${c.passed ? "✅" : "⚠️"} ${c.note}`
      );

      // Apply corrections from AI if any
      if (valResult.data.corrections) {
        const corr = valResult.data.corrections;
        if (corr.floorPlan && floorPlanData) {
          Object.assign(fp, corr.floorPlan);
        }
        if (corr.elevation && elevationData) {
          Object.assign(el, corr.elevation);
        }
        if (corr.section && sectionData) {
          Object.assign(sec, corr.section);
        }
      }

      emitStep(
        "Self-Validation",
        failedChecks.length > 0 ? "warning" : "success",
        Date.now() - s,
        failedChecks.length > 0
          ? `${failedChecks.length} discrepancies found`
          : `All checks passed (confidence: ${(selfValConfidence * 100).toFixed(0)}%)`,
        substeps
      );
    } else {
      emitStep("Self-Validation", "error", Date.now() - s, valResult.log.error);
    }
  } else if (!config.crossValidate) {
    emitStep("Self-Validation", "skipped", 0, "Cross-validation disabled");
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 3: Cross-Validation (deterministic comparison)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const crossValStart = Date.now();
  const crossValidationResults = crossValidate(fp, el, sec);
  const crossValFailed = crossValidationResults.filter((c) => !c.passed);

  emitStep(
    "Cross-Validation",
    crossValFailed.length > 0 ? "warning" : "success",
    Date.now() - crossValStart,
    crossValFailed.length > 0
      ? crossValFailed.map((c) => `${c.label}: ${c.valueA} vs ${c.valueB}`).join("; ")
      : `All ${crossValidationResults.length} checks passed`,
    crossValidationResults.map(
      (c) =>
        `${c.label}: ${c.passed ? "✅" : "⚠️"} (${c.valueA} vs ${c.valueB}, diff: ${c.discrepancyMm})`
    )
  );

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 4: Re-analysis on discrepancies
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  if (crossValFailed.length > 0 && !isCostExceeded()) {
    for (const discrepancy of crossValFailed) {
      if (retryCount >= config.maxRetries || isCostExceeded()) break;
      retryCount++;

      // Determine which drawing to re-analyze
      const drawingKey =
        discrepancy.sourceA.includes("floor-plan") ? "floor-plan" :
        discrepancy.sourceA.includes("elevation") ? "elevation" : "section";
      const drawingImage = drawings[drawingKey as keyof typeof drawings];

      if (!drawingImage) continue;

      const s = Date.now();
      const focusPrompt = `Previous analysis found a discrepancy in ${discrepancy.name}.
Value from ${discrepancy.sourceA}: ${discrepancy.valueA}mm
Value from ${discrepancy.sourceB}: ${discrepancy.valueB}mm
Difference: ${discrepancy.discrepancyMm}mm (tolerance: ${discrepancy.toleranceMm}mm)

Please re-examine this drawing carefully and determine the correct value.
Focus on dimension lines, annotations, and measurement markings related to ${discrepancy.label}.`;

      // Re-analyze with the appropriate schema
      const schema =
        drawingKey === "floor-plan" ? floorPlanResultSchema :
        drawingKey === "elevation" ? elevationResultSchema : sectionResultSchema;

      const prompt =
        drawingKey === "floor-plan" ? FLOOR_PLAN_PROMPT :
        drawingKey === "elevation" ? ELEVATION_PROMPT : SECTION_PROMPT;

      const reResult = await analyzeStep(
        "reanalysis",
        `${prompt}\n\nADDITIONAL FOCUS:\n${focusPrompt}`,
        schema,
        drawingImage,
        modelId,
        temperature
      );
      logs.push(reResult.log);

      if (reResult.data) {
        // Update the relevant data
        if (drawingKey === "floor-plan") {
          Object.assign(fp, reResult.data);
        } else if (drawingKey === "elevation") {
          Object.assign(el, reResult.data);
        } else {
          Object.assign(sec, reResult.data);
        }
        emitStep(
          `Re-analysis: ${discrepancy.label}`,
          "success",
          Date.now() - s,
          `Updated from ${drawingKey} re-analysis`
        );
      } else {
        emitStep(
          `Re-analysis: ${discrepancy.label}`,
          "error",
          Date.now() - s,
          reResult.log.error
        );
      }
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 5: Build merged data and calculate
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const building: BuildingData = {
    floorPlan: fp,
    elevation: el,
    section: sec,
  };
  let calculations = calculateExterior(building);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 6: Sanity Check
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const sanityStart = Date.now();
  let sanityCheck = performSanityCheck(building, calculations);

  const failedSanity = sanityCheck.checks.filter((c) => !c.passed);
  emitStep(
    "Sanity Check",
    failedSanity.length > 0 ? "warning" : "success",
    Date.now() - sanityStart,
    failedSanity.length > 0
      ? failedSanity.map((c) => c.description).join("; ")
      : "All values within expected ranges",
    sanityCheck.checks.map((c) => `${c.passed ? "✅" : "⚠️"} ${c.description}`)
  );

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 7: Comprehensive Final Verification (all 3 drawings)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const allImages = [
    drawings["floor-plan"],
    drawings.elevation,
    drawings.section,
  ].filter(Boolean) as string[];

  if (
    allImages.length >= 2 &&
    !isCostExceeded() &&
    (failedSanity.length > 0 || selfValConfidence < config.confidenceThreshold)
  ) {
    const s = Date.now();
    const compPrompt = COMPREHENSIVE_PROMPT.replace(
      "{previousResults}",
      JSON.stringify({ floorPlan: fp, elevation: el, section: sec }, null, 2)
    );

    const compResult = await analyzeMultiImage<z.infer<typeof comprehensiveSchema>>(
      "comprehensive",
      compPrompt,
      comprehensiveSchema,
      allImages,
      modelId,
      temperature
    );
    logs.push(compResult.log);

    if (compResult.data) {
      // Use comprehensive result to override calculations if more confident
      const comp = compResult.data;

      if (comp.confidence > selfValConfidence) {
        // Update wall segments from comprehensive analysis
        const newSegments = comp.perimeter.segments.map((seg) => ({
          direction: seg.direction,
          length: seg.lengthMm,
        }));
        if (newSegments.length > 0) {
          fp.wallSegments = newSegments;
          // Derive width/depth from segments by axis rather than simple max/min
          const nsLengths = newSegments
            .filter((s) => ["north", "south"].includes(s.direction.toLowerCase()))
            .map((s) => s.length);
          const ewLengths = newSegments
            .filter((s) => ["east", "west"].includes(s.direction.toLowerCase()))
            .map((s) => s.length);
          if (nsLengths.length > 0) fp.buildingWidth = Math.max(...nsLengths);
          if (ewLengths.length > 0) fp.buildingDepth = Math.max(...ewLengths);
        }

        // Recalculate
        building.floorPlan = fp;
        calculations = calculateExterior(building);
        sanityCheck = performSanityCheck(building, calculations);
      }

      emitStep(
        "Comprehensive Verification",
        comp.crossCheck.match ? "success" : "warning",
        Date.now() - s,
        `Confidence: ${(comp.confidence * 100).toFixed(0)}%, cross-check: perimeter×height=${comp.crossCheck.perimeterTimesHeight.toFixed(1)}m² vs area=${comp.crossCheck.calculatedArea.toFixed(1)}m²`,
        [
          `Perimeter: ${(comp.perimeter.totalMm / 1000).toFixed(1)}m (${comp.perimeter.segments.length} segments)`,
          `Wall area: ${comp.wallArea.totalGrossArea.toFixed(1)}m² (gable: ${comp.wallArea.gableArea.toFixed(1)}m²)`,
          `Cladding: ${comp.cladding.linearMetersWithWaste.toFixed(0)} linear meters (with waste)`,
        ]
      );

      selfValConfidence = Math.max(selfValConfidence, comp.confidence);
    } else {
      emitStep("Comprehensive Verification", "error", Date.now() - s, compResult.log.error);
    }
  } else if (allImages.length < 2) {
    emitStep("Comprehensive Verification", "skipped", 0, "Need at least 2 drawings");
  } else if (isCostExceeded()) {
    emitStep("Comprehensive Verification", "skipped", 0, `Cost ceiling reached ($${config.maxCostUSD})`);
  } else {
    emitStep("Comprehensive Verification", "skipped", 0, "Confidence already sufficient");
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 8: Final Calculation
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const finalCalcStart = Date.now();
  calculations = calculateExterior(building);
  emitStep("Final Calculation", "success", Date.now() - finalCalcStart, [
    `Perimeter: ${calculations.perimeter}m`,
    `Gross wall area: ${calculations.grossWallArea}m²`,
    `Cladding: ${calculations.cladding.linearMetersWithWaste} linear meters`,
  ].join(", "));

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Assemble result
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const totalTokens = sumTokens(logs);
  const totalCostUSD = sumCost(logs, modelId);
  const [provider] = modelId.split("/");

  return {
    building,
    calculations,
    logs,
    agentSteps,
    confidence: Math.min(selfValConfidence, sanityCheck.passed ? 1.0 : 0.7),
    retryCount,
    totalApiCalls: logs.length,
    totalCostUSD,
    totalDurationMs: Date.now() - totalStart,
    totalTokens,
    crossValidation: crossValidationResults,
    sanityCheck,
    model: modelId,
    provider,
  };
}
