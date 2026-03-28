import { create } from "zustand";
import type {
  AILogEntry,
  BuildingData,
  ExteriorCalculation,
  AgentStep,
  AgenticConfig,
  CrossValidationCheck,
  SanityCheckResult,
} from "@/lib/ai/types";
import { DEFAULT_AGENTIC_CONFIG } from "@/lib/ai/types";
import { calculateExterior } from "@/lib/ai/calculations";
import type { BatchTestResponse } from "@/app/api/batch-test/route";

export type DrawingType = "floor-plan" | "elevation" | "section";

export interface UploadedDrawing {
  file: File;
  type: DrawingType;
  imageUrl: string | null;
  thumbnailUrl: string | null;
}

export interface WallSegment {
  id: string;
  label: string;
  length: number; // meters
  height: number; // meters
  area: number; // m²
  openings: Opening[];
}

export interface Opening {
  id: string;
  type: "window" | "door";
  width: number;
  height: number;
}

export interface AnalysisResult {
  perimeter: number;
  totalWallArea: number;
  totalOpeningArea: number;
  netCladdingArea: number;
  wallSegments: WallSegment[];
  floorHeight: number;
  numberOfFloors: number;
}

export type AnalysisStep =
  | "idle"
  | "uploading"
  | "converting"
  | "analyzing-floor-plan"
  | "analyzing-elevation"
  | "analyzing-section"
  | "calculating"
  | "complete"
  | "error";

export interface AIModelConfig {
  provider: string;
  model: string;
  temperature: number;
}

interface BuildingStore {
  // Drawings
  drawings: Record<DrawingType, UploadedDrawing | null>;
  setDrawing: (type: DrawingType, drawing: UploadedDrawing | null) => void;

  // AI Config
  aiConfig: AIModelConfig;
  setAIConfig: (config: Partial<AIModelConfig>) => void;

  // Analysis
  analysisStep: AnalysisStep;
  analysisProgress: number;
  setAnalysisStep: (step: AnalysisStep) => void;
  setAnalysisProgress: (progress: number) => void;

  // Results
  result: AnalysisResult | null;
  setResult: (result: AnalysisResult | null) => void;

  // AI-extracted building data (raw from AI)
  buildingData: BuildingData | null;
  setBuildingData: (data: BuildingData | null) => void;

  // Exterior calculations (derived from buildingData)
  exteriorCalc: ExteriorCalculation | null;
  setExteriorCalc: (calc: ExteriorCalculation | null) => void;

  // AI Logs
  aiLogs: AILogEntry[];
  setAILogs: (logs: AILogEntry[]) => void;
  addAILog: (log: AILogEntry) => void;
  clearAILogs: () => void;

  // Error
  analysisError: string | null;
  setAnalysisError: (error: string | null) => void;

  // Agentic pipeline state
  agenticConfig: AgenticConfig;
  setAgenticConfig: (config: Partial<AgenticConfig>) => void;
  agentSteps: AgentStep[];
  setAgentSteps: (steps: AgentStep[]) => void;
  addAgentStep: (step: AgentStep) => void;
  clearAgentSteps: () => void;
  confidence: number | null;
  setConfidence: (confidence: number | null) => void;
  retryCount: number;
  setRetryCount: (count: number) => void;
  totalApiCalls: number;
  setTotalApiCalls: (count: number) => void;
  totalCostUSD: number;
  setTotalCostUSD: (cost: number) => void;
  crossValidation: CrossValidationCheck[];
  setCrossValidation: (checks: CrossValidationCheck[]) => void;
  sanityCheck: SanityCheckResult | null;
  setSanityCheck: (result: SanityCheckResult | null) => void;

  // Manual corrections (legacy AnalysisResult)
  updateWallSegment: (id: string, updates: Partial<WallSegment>) => void;
  updateOpening: (
    wallId: string,
    openingId: string,
    updates: Partial<Opening>
  ) => void;
  setFloorHeight: (height: number) => void;

  // BuildingData corrections (drives 3D viewer)
  updateBuildingWallLength: (direction: string, lengthMm: number) => void;
  updateBuildingDimensions: (widthMm: number, depthMm: number) => void;
  updateBuildingOpening: (index: number, updates: { width?: number; height?: number }) => void;
  recalculateFromBuildingData: () => void;

  // Batch test / comparison
  batchResponse: BatchTestResponse | null;
  setBatchResponse: (response: BatchTestResponse | null) => void;
  batchProgress: string[];
  setBatchProgress: (progress: string[] | ((prev: string[]) => string[])) => void;
  batchRunning: boolean;
  setBatchRunning: (running: boolean) => void;

  // Active viewer tab
  activeDrawingTab: DrawingType;
  setActiveDrawingTab: (tab: DrawingType) => void;

  // Right panel tab
  activeRightTab: string;
  setActiveRightTab: (tab: string) => void;

  // Reset
  reset: () => void;
}

const defaultAIConfig: AIModelConfig = {
  provider: "anthropic",
  model: "anthropic/claude-sonnet-4.6",
  temperature: 0.2,
};

export const useBuildingStore = create<BuildingStore>((set) => ({
  drawings: {
    "floor-plan": null,
    elevation: null,
    section: null,
  },
  setDrawing: (type, drawing) =>
    set((state) => ({
      drawings: { ...state.drawings, [type]: drawing },
    })),

  aiConfig: defaultAIConfig,
  setAIConfig: (config) =>
    set((state) => ({
      aiConfig: { ...state.aiConfig, ...config },
    })),

  analysisStep: "idle",
  analysisProgress: 0,
  setAnalysisStep: (step) => set({ analysisStep: step }),
  setAnalysisProgress: (progress) => set({ analysisProgress: progress }),

  result: null,
  setResult: (result) => set({ result }),

  buildingData: null,
  setBuildingData: (data) => set({ buildingData: data }),

  exteriorCalc: null,
  setExteriorCalc: (calc) => set({ exteriorCalc: calc }),

  aiLogs: [],
  setAILogs: (logs) => set({ aiLogs: logs }),
  addAILog: (log) => set((state) => ({ aiLogs: [...state.aiLogs, log] })),
  clearAILogs: () => set({ aiLogs: [] }),

  analysisError: null,
  setAnalysisError: (error) => set({ analysisError: error }),

  agenticConfig: DEFAULT_AGENTIC_CONFIG,
  setAgenticConfig: (config) =>
    set((state) => ({
      agenticConfig: { ...state.agenticConfig, ...config },
    })),
  agentSteps: [],
  setAgentSteps: (steps) => set({ agentSteps: steps }),
  addAgentStep: (step) =>
    set((state) => ({ agentSteps: [...state.agentSteps, step] })),
  clearAgentSteps: () => set({ agentSteps: [] }),
  confidence: null,
  setConfidence: (confidence) => set({ confidence }),
  retryCount: 0,
  setRetryCount: (count) => set({ retryCount: count }),
  totalApiCalls: 0,
  setTotalApiCalls: (count) => set({ totalApiCalls: count }),
  totalCostUSD: 0,
  setTotalCostUSD: (cost) => set({ totalCostUSD: cost }),
  crossValidation: [],
  setCrossValidation: (checks) => set({ crossValidation: checks }),
  sanityCheck: null,
  setSanityCheck: (result) => set({ sanityCheck: result }),

  updateWallSegment: (id, updates) =>
    set((state) => {
      if (!state.result) return state;
      const wallSegments = state.result.wallSegments.map((seg) =>
        seg.id === id ? { ...seg, ...updates } : seg
      );
      return { result: { ...state.result, wallSegments } };
    }),

  updateOpening: (wallId, openingId, updates) =>
    set((state) => {
      if (!state.result) return state;
      const wallSegments = state.result.wallSegments.map((seg) => {
        if (seg.id !== wallId) return seg;
        const openings = seg.openings.map((op) =>
          op.id === openingId ? { ...op, ...updates } : op
        );
        return { ...seg, openings };
      });
      return { result: { ...state.result, wallSegments } };
    }),

  setFloorHeight: (height) =>
    set((state) => {
      if (!state.result) return state;
      return { result: { ...state.result, floorHeight: height } };
    }),

  updateBuildingWallLength: (direction, lengthMm) =>
    set((state) => {
      if (!state.buildingData) return state;
      const wallSegments = state.buildingData.floorPlan.wallSegments.map((seg) =>
        seg.direction.toLowerCase() === direction.toLowerCase()
          ? { ...seg, length: lengthMm }
          : seg
      );
      return {
        buildingData: {
          ...state.buildingData,
          floorPlan: { ...state.buildingData.floorPlan, wallSegments },
        },
      };
    }),

  updateBuildingDimensions: (widthMm, depthMm) =>
    set((state) => {
      if (!state.buildingData) return state;
      return {
        buildingData: {
          ...state.buildingData,
          floorPlan: {
            ...state.buildingData.floorPlan,
            buildingWidth: widthMm,
            buildingDepth: depthMm,
          },
        },
      };
    }),

  updateBuildingOpening: (index, updates) =>
    set((state) => {
      if (!state.buildingData) return state;
      const openings = state.buildingData.floorPlan.openings.map((op, i) =>
        i === index ? { ...op, ...updates } : op
      );
      return {
        buildingData: {
          ...state.buildingData,
          floorPlan: { ...state.buildingData.floorPlan, openings },
        },
      };
    }),

  recalculateFromBuildingData: () =>
    set((state) => {
      if (!state.buildingData) return state;
      const exteriorCalc = calculateExterior(state.buildingData);
      // Also sync to legacy result format
      const wallSegments: WallSegment[] = exteriorCalc.wallBreakdown.map((wb, i) => {
        const wallOpenings = state.buildingData!.floorPlan.openings
          .filter((o) => o.wallDirection.toLowerCase() === wb.direction.toLowerCase())
          .map((o, j) => ({
            id: `op-${i}-${j}`,
            type: o.type,
            width: o.width / 1000,
            height: o.height / 1000,
          }));
        return {
          id: `wall-${i}`,
          label: wb.direction.charAt(0).toUpperCase() + wb.direction.slice(1),
          length: wb.length,
          height: wb.height,
          area: wb.netArea,
          openings: wallOpenings,
        };
      });
      const result: AnalysisResult = {
        perimeter: exteriorCalc.perimeter,
        totalWallArea: exteriorCalc.grossWallArea,
        totalOpeningArea: exteriorCalc.totalOpeningArea,
        netCladdingArea: exteriorCalc.netWallArea,
        wallSegments,
        floorHeight: exteriorCalc.floorHeight,
        numberOfFloors: exteriorCalc.numberOfFloors,
      };
      return { exteriorCalc, result };
    }),

  batchResponse: null,
  setBatchResponse: (response) => set({ batchResponse: response }),
  batchProgress: [],
  setBatchProgress: (progress) =>
    set((state) => ({
      batchProgress:
        typeof progress === "function" ? progress(state.batchProgress) : progress,
    })),
  batchRunning: false,
  setBatchRunning: (running) => set({ batchRunning: running }),

  activeDrawingTab: "floor-plan",
  setActiveDrawingTab: (tab) => set({ activeDrawingTab: tab }),

  activeRightTab: "viewer",
  setActiveRightTab: (tab) => set({ activeRightTab: tab }),

  reset: () =>
    set({
      drawings: { "floor-plan": null, elevation: null, section: null },
      aiConfig: defaultAIConfig,
      analysisStep: "idle",
      analysisProgress: 0,
      result: null,
      buildingData: null,
      exteriorCalc: null,
      aiLogs: [],
      analysisError: null,
      agentSteps: [],
      confidence: null,
      retryCount: 0,
      totalApiCalls: 0,
      totalCostUSD: 0,
      crossValidation: [],
      sanityCheck: null,
      batchResponse: null,
      batchProgress: [],
      batchRunning: false,
      activeDrawingTab: "floor-plan",
      activeRightTab: "viewer",
    }),
}));
