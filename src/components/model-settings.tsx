"use client";

import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  useBuildingStore,
  type AnalysisResult,
  type AnalysisStep,
} from "@/store/use-building-store";
import type { AnalysisResponse, ExteriorCalculation } from "@/lib/ai/types";

const PROVIDERS = [
  {
    label: "Anthropic",
    value: "anthropic",
    models: [
      { label: "Claude Sonnet 4.6", value: "claude-sonnet-4.6" },
      { label: "Claude Sonnet 4.5", value: "claude-sonnet-4.5" },
      { label: "Claude Haiku 4.5", value: "claude-haiku-4.5" },
    ],
  },
  {
    label: "OpenAI",
    value: "openai",
    models: [
      { label: "GPT-5.4", value: "gpt-5.4" },
      { label: "GPT-5.4 Mini", value: "gpt-5.4-mini" },
      { label: "GPT-4o", value: "gpt-4o" },
    ],
  },
  {
    label: "Google",
    value: "google",
    models: [
      { label: "Gemini 2.5 Pro", value: "gemini-2.5-pro" },
      { label: "Gemini 2.5 Flash", value: "gemini-2.5-flash" },
      { label: "Gemini 3.1 Pro Preview", value: "gemini-3.1-pro-preview" },
    ],
  },
];

const STEP_LABELS: Record<string, string> = {
  idle: "Ready",
  uploading: "Preparing images...",
  converting: "Converting PDF to images...",
  "analyzing-floor-plan": "Step 1/3 — Analyzing floor plan...",
  "analyzing-elevation": "Step 2/3 — Analyzing elevation...",
  "analyzing-section": "Step 3/3 — Analyzing section...",
  calculating: "Calculating results...",
  complete: "Analysis complete",
  error: "Analysis failed",
};

const STEP_PROGRESS: Record<string, number> = {
  idle: 0,
  uploading: 5,
  converting: 10,
  "analyzing-floor-plan": 30,
  "analyzing-elevation": 55,
  "analyzing-section": 75,
  calculating: 90,
  complete: 100,
  error: 0,
};

function convertToLegacyResult(
  calc: ExteriorCalculation
): AnalysisResult {
  const wallSegments = calc.wallBreakdown.map((w, i) => ({
    id: `w${i + 1}`,
    label: `${w.direction.charAt(0).toUpperCase() + w.direction.slice(1)} Wall`,
    length: w.length,
    height: w.height,
    area: w.netArea,
    openings: [] as AnalysisResult["wallSegments"][0]["openings"],
  }));

  return {
    perimeter: calc.perimeter,
    totalWallArea: calc.grossWallArea,
    totalOpeningArea: calc.totalOpeningArea,
    netCladdingArea: calc.claddingArea,
    wallSegments,
    floorHeight: calc.floorHeight,
    numberOfFloors: calc.numberOfFloors,
  };
}

export function ModelSettings() {
  const {
    aiConfig,
    setAIConfig,
    analysisStep,
    drawings,
    setAnalysisStep,
    setResult,
    setActiveRightTab,
    setBuildingData,
    setExteriorCalc,
    setAILogs,
    clearAILogs,
    setAnalysisError,
    analysisError,
  } = useBuildingStore();

  const currentProvider = PROVIDERS.find((p) => p.value === aiConfig.provider);
  const hasDrawings = Object.values(drawings).some((d) => d !== null);
  const isAnalyzing = !["idle", "complete", "error"].includes(analysisStep);

  const handleStartAnalysis = async () => {
    if (!hasDrawings || isAnalyzing) return;

    clearAILogs();
    setAnalysisError(null);
    setResult(null);
    setBuildingData(null);
    setExteriorCalc(null);

    try {
      // Step 1: Convert PDFs to base64 images
      setAnalysisStep("converting");

      const drawingImages: Record<string, string> = {};
      for (const [type, drawing] of Object.entries(drawings)) {
        if (drawing?.imageUrl) {
          // imageUrl is already a data URL from pdf-utils, extract base64
          drawingImages[type] = drawing.imageUrl;
        }
      }

      if (Object.keys(drawingImages).length === 0) {
        throw new Error("No valid drawing images found. Please re-upload your PDF files.");
      }

      // Step 2: Send to API for analysis
      setAnalysisStep("analyzing-floor-plan");

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drawings: drawingImages,
          provider: aiConfig.provider,
          model: aiConfig.model,
          temperature: aiConfig.temperature,
        }),
      });

      const data: AnalysisResponse & { error?: string } = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Analysis failed (${response.status})`);
      }

      // Update progress based on completed logs
      if (data.logs) {
        const completedSteps = data.logs.map((l) => l.step);
        if (completedSteps.includes("floor-plan"))
          setAnalysisStep("analyzing-elevation");
        if (completedSteps.includes("elevation"))
          setAnalysisStep("analyzing-section");
        if (completedSteps.includes("section"))
          setAnalysisStep("calculating");
      }

      // Store AI data
      setBuildingData(data.building);
      setExteriorCalc(data.calculations);
      setAILogs(data.logs);

      // Convert to legacy result format for existing UI components
      const legacyResult = convertToLegacyResult(data.calculations);

      // Enrich wall segments with opening data from AI
      if (data.building.floorPlan.openings.length > 0) {
        for (const wall of legacyResult.wallSegments) {
          const dir = wall.label.split(" ")[0].toLowerCase();
          const wallOpenings = data.building.floorPlan.openings.filter(
            (o) => o.wallDirection.toLowerCase() === dir
          );
          wall.openings = wallOpenings.map((o, j) => ({
            id: `${wall.id}-o${j + 1}`,
            type: o.type,
            width: o.width / 1000,
            height: o.height / 1000,
          }));
        }
      }

      setResult(legacyResult);
      setAnalysisStep("complete");
      setActiveRightTab("results");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setAnalysisError(message);
      setAnalysisStep("error");
    }
  };

  return (
    <Card className="p-4 bg-card border-border">
      <div className="flex items-center gap-2 mb-3">
        <svg
          className="w-4 h-4 text-primary"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
          />
        </svg>
        <h2 className="text-sm font-semibold tracking-wide uppercase text-foreground">
          AI Model
        </h2>
      </div>

      <div className="space-y-3">
        {/* Provider */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Provider</Label>
          <Select
            value={aiConfig.provider}
            onValueChange={(v) => {
              const p = PROVIDERS.find((p) => p.value === v);
              setAIConfig({
                provider: v,
                model: p?.models[0]?.value || "",
              });
            }}
          >
            <SelectTrigger className="h-8 text-xs bg-input border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROVIDERS.map((p) => (
                <SelectItem key={p.value} value={p.value} className="text-xs">
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Model */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Model</Label>
          <Select
            value={aiConfig.model}
            onValueChange={(v) => setAIConfig({ model: v })}
          >
            <SelectTrigger className="h-8 text-xs bg-input border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {currentProvider?.models.map((m) => (
                <SelectItem key={m.value} value={m.value} className="text-xs">
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Temperature */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs text-muted-foreground">Temperature</Label>
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 font-mono border-border text-muted-foreground"
            >
              {aiConfig.temperature.toFixed(2)}
            </Badge>
          </div>
          <Slider
            value={[aiConfig.temperature]}
            onValueChange={([v]) => setAIConfig({ temperature: v })}
            min={0}
            max={1}
            step={0.05}
            className="py-1"
          />
        </div>

        {/* Start Analysis Button */}
        <button
          onClick={handleStartAnalysis}
          disabled={!hasDrawings || isAnalyzing}
          className="w-full h-10 rounded-md font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:bg-primary/90 glow-cyan"
        >
          {isAnalyzing ? "Analyzing..." : "Start Analysis"}
        </button>

        {/* Progress */}
        {analysisStep !== "idle" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {STEP_LABELS[analysisStep]}
              </span>
              <span className="text-xs font-mono text-primary">
                {STEP_PROGRESS[analysisStep]}%
              </span>
            </div>
            <Progress
              value={STEP_PROGRESS[analysisStep]}
              className="h-1.5"
            />
            {/* Step completion indicators */}
            {isAnalyzing && (
              <div className="flex gap-3 mt-2">
                {["floor-plan", "elevation", "section"].map((step) => {
                  const stepKey = `analyzing-${step}` as AnalysisStep;
                  const currentIdx = [
                    "analyzing-floor-plan",
                    "analyzing-elevation",
                    "analyzing-section",
                    "calculating",
                    "complete",
                  ].indexOf(analysisStep);
                  const stepIdx = [
                    "analyzing-floor-plan",
                    "analyzing-elevation",
                    "analyzing-section",
                  ].indexOf(stepKey);
                  const isDone = currentIdx > stepIdx;
                  const isCurrent = analysisStep === stepKey;

                  return (
                    <div
                      key={step}
                      className="flex items-center gap-1 text-[10px]"
                    >
                      {isDone ? (
                        <svg
                          className="w-3 h-3 text-green-500"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={3}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      ) : isCurrent ? (
                        <svg
                          className="w-3 h-3 text-primary animate-spin"
                          viewBox="0 0 24 24"
                          fill="none"
                        >
                          <circle
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeDasharray="60"
                            strokeDashoffset="15"
                          />
                        </svg>
                      ) : (
                        <div className="w-3 h-3 rounded-full border border-border" />
                      )}
                      <span
                        className={
                          isDone
                            ? "text-green-500"
                            : isCurrent
                              ? "text-primary"
                              : "text-muted-foreground"
                        }
                      >
                        {step === "floor-plan"
                          ? "Floor"
                          : step === "elevation"
                            ? "Elev."
                            : "Sect."}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Error display */}
        {analysisStep === "error" && analysisError && (
          <div className="p-2 rounded bg-destructive/10 border border-destructive/30">
            <p className="text-xs text-destructive">{analysisError}</p>
          </div>
        )}
      </div>
    </Card>
  );
}
