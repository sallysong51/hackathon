import { generateText, Output } from "ai";
import type {
  FloorPlanResult,
  ElevationResult,
  SectionResult,
  AILogEntry,
  BuildingData,
} from "./types";
import {
  floorPlanResultSchema,
  elevationResultSchema,
  sectionResultSchema,
} from "./types";
import {
  FLOOR_PLAN_PROMPT,
  ELEVATION_PROMPT,
  SECTION_PROMPT,
} from "./prompts";
import { calculateExterior } from "./calculations";
import { calculateCost } from "./cost-tracker";

// ─── Types ─────────────────────────────────────────────────────

export interface ProviderConfig {
  modelId: string;       // AI Gateway slug, e.g. "anthropic/claude-sonnet-4.6"
  temperature?: number;
}

export interface AnalysisStepResult<T> {
  data: T | null;
  log: AILogEntry;
}

export interface FullAnalysisResult {
  building: BuildingData;
  calculations: ReturnType<typeof calculateExterior>;
  logs: AILogEntry[];
  totalDurationMs: number;
  totalCost: number;
  totalTokens: { input: number; output: number };
  modelId: string;
}

// ─── Core analysis function (reusable across single & batch) ───

export async function analyzeDrawingStep<T>(
  step: AILogEntry["step"],
  prompt: string,
  schema: Parameters<typeof Output.object>[0]["schema"],
  imageBase64: string,
  modelId: string,
  temperature: number
): Promise<AnalysisStepResult<T>> {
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

// ─── Run full 3-step analysis for a single model ───────────────

export async function runFullAnalysis(
  drawings: Record<string, string>,
  config: ProviderConfig,
  onProgress?: (message: string) => void
): Promise<FullAnalysisResult> {
  const totalStart = Date.now();
  const { modelId, temperature = 0.2 } = config;
  const logs: AILogEntry[] = [];

  // Floor plan
  let floorPlanData: FloorPlanResult | null = null;
  if (drawings["floor-plan"]) {
    onProgress?.(`${modelId}: Analyzing floor plan...`);
    const result = await analyzeDrawingStep<FloorPlanResult>(
      "floor-plan",
      FLOOR_PLAN_PROMPT,
      floorPlanResultSchema,
      drawings["floor-plan"],
      modelId,
      temperature
    );
    floorPlanData = result.data;
    logs.push(result.log);
    onProgress?.(`${modelId}: Floor plan done (${(result.log.durationMs / 1000).toFixed(1)}s)`);
  }

  // Elevation
  let elevationData: ElevationResult | null = null;
  if (drawings.elevation) {
    onProgress?.(`${modelId}: Analyzing elevation...`);
    const result = await analyzeDrawingStep<ElevationResult>(
      "elevation",
      ELEVATION_PROMPT,
      elevationResultSchema,
      drawings.elevation,
      modelId,
      temperature
    );
    elevationData = result.data;
    logs.push(result.log);
    onProgress?.(`${modelId}: Elevation done (${(result.log.durationMs / 1000).toFixed(1)}s)`);
  }

  // Section
  let sectionData: SectionResult | null = null;
  if (drawings.section) {
    onProgress?.(`${modelId}: Analyzing section...`);
    const result = await analyzeDrawingStep<SectionResult>(
      "section",
      SECTION_PROMPT,
      sectionResultSchema,
      drawings.section,
      modelId,
      temperature
    );
    sectionData = result.data;
    logs.push(result.log);
    onProgress?.(`${modelId}: Section done (${(result.log.durationMs / 1000).toFixed(1)}s)`);
  }

  // Build combined data with fallbacks
  const building: BuildingData = {
    floorPlan: floorPlanData ?? {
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
    },
    elevation: elevationData ?? {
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
    },
    section: sectionData ?? {
      floorToFloorHeight: 3000,
      roomHeight: 2500,
      totalBuildingHeight: 6500,
      foundationDepth: 800,
      wallThickness: 300,
      insulationThickness: 250,
      numberOfFloors: 1,
    },
  };

  const calculations = calculateExterior(building);
  const totalDurationMs = Date.now() - totalStart;

  // Aggregate tokens and cost
  const totalTokens = logs.reduce(
    (acc, l) => ({
      input: acc.input + l.tokensUsed.input,
      output: acc.output + l.tokensUsed.output,
    }),
    { input: 0, output: 0 }
  );

  const totalCost = calculateCost(modelId, totalTokens);

  return {
    building,
    calculations,
    logs,
    totalDurationMs,
    totalCost,
    totalTokens,
    modelId,
  };
}
