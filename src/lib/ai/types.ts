import { z } from "zod";

// ─── Zod Schemas (used by AI SDK Output.object) ─────────────────

export const openingSchema = z.object({
  code: z.string().describe("Drawing code, e.g. 'O 9x21', 'UO 10x21'"),
  type: z.enum(["window", "door"]).describe("Opening type"),
  width: z.number().describe("Width in mm"),
  height: z.number().describe("Height in mm"),
  wallDirection: z
    .string()
    .describe("Which wall this opening is on, e.g. 'north', 'south'"),
});

export const wallSegmentSchema = z.object({
  direction: z
    .string()
    .describe("Wall direction/label, e.g. 'north', 'south', 'east', 'west'"),
  length: z.number().describe("Wall length in mm"),
});

export const floorPlanResultSchema = z.object({
  buildingWidth: z.number().describe("Total building width in mm"),
  buildingDepth: z.number().describe("Total building depth in mm"),
  wallSegments: z.array(wallSegmentSchema).describe("All exterior wall segments"),
  openings: z.array(openingSchema).describe("All windows and doors"),
  buildingShape: z
    .string()
    .describe("Description of building shape, e.g. 'rectangular', 'L-shaped'"),
  symmetry: z.string().describe("Symmetry description"),
});

export const elevationFaceSchema = z.object({
  direction: z.string().describe("Face direction, e.g. 'north', 'south'"),
  totalHeight: z.number().describe("Total height ground to ridge in mm"),
  socketHeight: z.number().describe("Socket/foundation height in mm"),
  wallHeight: z
    .number()
    .describe("Wall height from socket top to eave in mm"),
  eaveHeight: z.number().describe("Eave height from ground level in mm"),
  ridgeHeight: z.number().describe("Ridge height from ground level in mm"),
});

export const elevationResultSchema = z.object({
  faces: z.array(elevationFaceSchema).describe("Each elevation face"),
  roofType: z
    .enum(["gable", "hip", "flat", "shed"])
    .describe("Roof type"),
  roofSlope: z.number().describe("Roof slope in degrees"),
  groundLevel: z
    .number()
    .describe("Ground level offset in mm, e.g. -400 for -0.400"),
  claddingType: z.string().describe("Exterior cladding material type"),
  claddingDimensions: z
    .string()
    .describe("Cladding dimensions, e.g. '28x170mm'"),
});

export const sectionResultSchema = z.object({
  floorToFloorHeight: z.number().describe("Floor-to-floor height in mm"),
  roomHeight: z.number().describe("Clear room height in mm"),
  totalBuildingHeight: z.number().describe("Total height from foundation bottom to ridge in mm"),
  foundationDepth: z.number().describe("Foundation depth below ground in mm"),
  wallThickness: z.number().describe("Exterior wall total thickness in mm"),
  insulationThickness: z.number().describe("Insulation layer thickness in mm"),
  numberOfFloors: z.number().describe("Number of floors"),
});

// ─── TypeScript Types (inferred from schemas) ───────────────────

export type FloorPlanResult = z.infer<typeof floorPlanResultSchema>;
export type ElevationResult = z.infer<typeof elevationResultSchema>;
export type SectionResult = z.infer<typeof sectionResultSchema>;
export type AIOpening = z.infer<typeof openingSchema>;
export type AIWallSegment = z.infer<typeof wallSegmentSchema>;

// ─── Combined Building Data ─────────────────────────────────────

export interface BuildingData {
  floorPlan: FloorPlanResult;
  elevation: ElevationResult;
  section: SectionResult;
}

// ─── Exterior Calculation Result ────────────────────────────────

export interface WallBreakdown {
  direction: string;
  length: number; // m
  height: number; // m
  grossArea: number; // m2
  openingArea: number; // m2
  netArea: number; // m2
}

export interface ExteriorCalculation {
  perimeter: number; // m
  grossWallArea: number; // m2 (openings included)
  totalOpeningArea: number; // m2
  netWallArea: number; // m2
  gableArea: number; // m2 (triangular gable ends)
  claddingArea: number; // m2 (net wall + gable + 10% waste)
  claddingMaterial: {
    type: string;
    dimensions: string;
  };
  wallBreakdown: WallBreakdown[];
  numberOfFloors: number;
  floorHeight: number; // m
}

// ─── AI Log Entry ───────────────────────────────────────────────

export interface AILogEntry {
  step: "floor-plan" | "elevation" | "section";
  prompt: string;
  rawResponse: string;
  parsedData: FloorPlanResult | ElevationResult | SectionResult | null;
  tokensUsed: { input: number; output: number };
  durationMs: number;
  model: string;
  success: boolean;
  error?: string;
}

// ─── Full Analysis Response ─────────────────────────────────────

export interface AnalysisResponse {
  building: BuildingData;
  calculations: ExteriorCalculation;
  logs: AILogEntry[];
  totalDurationMs: number;
  model: string;
  provider: string;
}
