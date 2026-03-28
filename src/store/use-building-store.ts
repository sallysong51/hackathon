import { create } from "zustand";
import type {
  AILogEntry,
  BuildingData,
  ExteriorCalculation,
} from "@/lib/ai/types";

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

  // Manual corrections
  updateWallSegment: (id: string, updates: Partial<WallSegment>) => void;
  updateOpening: (
    wallId: string,
    openingId: string,
    updates: Partial<Opening>
  ) => void;
  setFloorHeight: (height: number) => void;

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
  model: "claude-sonnet-4.6",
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
      activeDrawingTab: "floor-plan",
      activeRightTab: "viewer",
    }),
}));
