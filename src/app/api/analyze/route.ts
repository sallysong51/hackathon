export const maxDuration = 300;

import {
  type BuildingData,
  type AILogEntry,
  type AnalysisResponse,
  type AgenticConfig,
  DEFAULT_AGENTIC_CONFIG,
  type FloorPlanResult,
  type ElevationResult,
  type SectionResult,
} from "@/lib/ai/types";
import {
  floorPlanResultSchema,
  elevationResultSchema,
  sectionResultSchema,
} from "@/lib/ai/types";
import {
  FLOOR_PLAN_PROMPT,
  ELEVATION_PROMPT,
  SECTION_PROMPT,
} from "@/lib/ai/prompts";
import { calculateExterior } from "@/lib/ai/calculations";
import { generateText, Output } from "ai";
import { agenticAnalyze } from "@/lib/ai/agentic-analyzer";

interface AnalyzeRequest {
  drawings: {
    "floor-plan"?: string;
    elevation?: string;
    section?: string;
  };
  model: string;
  temperature: number;
  agentic?: boolean | Partial<AgenticConfig>;
}

// Legacy single-step analysis (kept for non-agentic mode)
async function analyzeDrawing<T>(
  step: AILogEntry["step"],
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

export async function POST(request: Request) {
  let body: AnalyzeRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { drawings, model, temperature, agentic } = body;

  if (!drawings["floor-plan"] && !drawings.elevation && !drawings.section) {
    return Response.json(
      { error: "At least one drawing is required" },
      { status: 400 }
    );
  }

  const modelId = model || "anthropic/claude-sonnet-4.6";
  const [provider] = modelId.split("/");

  // ─── Agentic Mode ───────────────────────────────────────────
  if (agentic) {
    const agenticConfig: AgenticConfig = {
      ...DEFAULT_AGENTIC_CONFIG,
      ...(typeof agentic === "object" ? agentic : {}),
    };

    try {
      const result = await agenticAnalyze(
        drawings,
        modelId,
        temperature,
        agenticConfig
      );

      const response: AnalysisResponse = {
        building: result.building,
        calculations: result.calculations,
        logs: result.logs,
        totalDurationMs: result.totalDurationMs,
        model: modelId,
        provider,
        agentSteps: result.agentSteps,
        confidence: result.confidence,
        retryCount: result.retryCount,
        totalApiCalls: result.totalApiCalls,
        totalCostUSD: result.totalCostUSD,
        crossValidation: result.crossValidation,
        sanityCheck: result.sanityCheck,
      };

      return Response.json(response);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return Response.json(
        { error: `Agentic analysis failed: ${errorMessage}` },
        { status: 500 }
      );
    }
  }

  // ─── Legacy Sequential Mode ─────────────────────────────────
  const totalStart = Date.now();
  const logs: AILogEntry[] = [];

  let floorPlanData: FloorPlanResult | null = null;
  if (drawings["floor-plan"]) {
    const result = await analyzeDrawing<FloorPlanResult>(
      "floor-plan",
      FLOOR_PLAN_PROMPT,
      floorPlanResultSchema,
      drawings["floor-plan"],
      modelId,
      temperature
    );
    floorPlanData = result.data;
    logs.push(result.log);
  }

  let elevationData: ElevationResult | null = null;
  if (drawings.elevation) {
    const result = await analyzeDrawing<ElevationResult>(
      "elevation",
      ELEVATION_PROMPT,
      elevationResultSchema,
      drawings.elevation,
      modelId,
      temperature
    );
    elevationData = result.data;
    logs.push(result.log);
  }

  let sectionData: SectionResult | null = null;
  if (drawings.section) {
    const result = await analyzeDrawing<SectionResult>(
      "section",
      SECTION_PROMPT,
      sectionResultSchema,
      drawings.section,
      modelId,
      temperature
    );
    sectionData = result.data;
    logs.push(result.log);
  }

  const failedSteps = logs.filter((l) => !l.success);
  if (failedSteps.length === logs.length && logs.length > 0) {
    return Response.json(
      {
        error: "All analysis steps failed",
        logs,
        details: failedSteps.map((l) => `${l.step}: ${l.error}`).join("; "),
      },
      { status: 500 }
    );
  }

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

  const response: AnalysisResponse = {
    building,
    calculations,
    logs,
    totalDurationMs,
    model: modelId,
    provider,
  };

  return Response.json(response);
}
