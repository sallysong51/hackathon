"use client";

import { useState, useCallback } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  useBuildingStore,
  type AnalysisResult,
  type AnalysisStep,
} from "@/store/use-building-store";
import type { AnalysisResponse, ExteriorCalculation } from "@/lib/ai/types";
import { pdfToAnalysisImage } from "@/lib/pdf-utils";
import { getAvailableModels, formatCost } from "@/lib/ai/cost-tracker";
import type { BatchTestResponse } from "@/app/api/batch-test/route";

const MODELS = getAvailableModels();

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
    setBatchResponse,
    setBatchProgress,
    setBatchRunning,
    agenticConfig,
    setAgenticConfig,
    setAgentSteps,
    clearAgentSteps,
    setConfidence,
    setRetryCount,
    setTotalApiCalls,
    setTotalCostUSD,
    setCrossValidation,
    setSanityCheck,
  } = useBuildingStore();

  const [isMultiMode, setIsMultiMode] = useState(false);
  const [selectedModels, setSelectedModels] = useState<string[]>([MODELS[0].id]);
  const [repeatCount, setRepeatCount] = useState(1);

  const hasDrawings = Object.values(drawings).some((d) => d !== null);
  const isAnalyzing = !["idle", "complete", "error"].includes(analysisStep);

  const toggleModel = useCallback((modelId: string) => {
    setSelectedModels((prev) =>
      prev.includes(modelId)
        ? prev.filter((m) => m !== modelId)
        : [...prev, modelId]
    );
  }, []);

  // ── Single-model analysis (supports agentic mode) ──
  const handleStartAnalysis = async () => {
    if (!hasDrawings || isAnalyzing) return;

    clearAILogs();
    clearAgentSteps();
    setAnalysisError(null);
    setResult(null);
    setBuildingData(null);
    setExteriorCalc(null);
    setConfidence(null);
    setRetryCount(0);
    setTotalApiCalls(0);
    setTotalCostUSD(0);
    setCrossValidation([]);
    setSanityCheck(null);

    try {
      setAnalysisStep("converting");

      const drawingImages: Record<string, string> = {};
      for (const [type, drawing] of Object.entries(drawings)) {
        if (drawing?.file) {
          drawingImages[type] = await pdfToAnalysisImage(drawing.file);
        } else if (drawing?.imageUrl) {
          drawingImages[type] = drawing.imageUrl;
        }
      }

      if (Object.keys(drawingImages).length === 0) {
        throw new Error("No valid drawing images found. Please re-upload your PDF files.");
      }

      setAnalysisStep("analyzing-floor-plan");

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drawings: drawingImages,
          model: aiConfig.model,
          temperature: aiConfig.temperature,
          agentic: agenticConfig.enabled ? agenticConfig : false,
        }),
      });

      const data: AnalysisResponse & { error?: string } = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Analysis failed (${response.status})`);
      }

      setAnalysisStep("calculating");
      setBuildingData(data.building);
      setExteriorCalc(data.calculations);
      setAILogs(data.logs);

      // Set agentic results if present
      if (data.agentSteps) setAgentSteps(data.agentSteps);
      if (data.confidence != null) setConfidence(data.confidence);
      if (data.retryCount != null) setRetryCount(data.retryCount);
      if (data.totalApiCalls != null) setTotalApiCalls(data.totalApiCalls);
      if (data.totalCostUSD != null) setTotalCostUSD(data.totalCostUSD);
      if (data.crossValidation) setCrossValidation(data.crossValidation);
      if (data.sanityCheck) setSanityCheck(data.sanityCheck);

      const legacyResult = convertToLegacyResult(data.calculations);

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
      setActiveRightTab(agenticConfig.enabled ? "agent" : "results");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setAnalysisError(message);
      setAnalysisStep("error");
    }
  };

  // ── Multi-model batch analysis ──
  const handleStartBatchAnalysis = async () => {
    if (!hasDrawings || isAnalyzing || selectedModels.length === 0) return;

    clearAILogs();
    setAnalysisError(null);
    setBatchResponse(null);
    setBatchProgress([]);
    setBatchRunning(true);
    setAnalysisStep("converting");

    try {
      const drawingImages: Record<string, string> = {};
      for (const [type, drawing] of Object.entries(drawings)) {
        if (drawing?.file) {
          drawingImages[type] = await pdfToAnalysisImage(drawing.file);
        } else if (drawing?.imageUrl) {
          drawingImages[type] = drawing.imageUrl;
        }
      }

      if (Object.keys(drawingImages).length === 0) {
        throw new Error("No valid drawing images found.");
      }

      setAnalysisStep("analyzing-floor-plan");

      const response = await fetch("/api/batch-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drawings: drawingImages,
          models: selectedModels,
          temperature: aiConfig.temperature,
          runs: repeatCount,
        }),
      });

      if (!response.ok) {
        throw new Error(`Batch test failed (${response.status})`);
      }

      // Read SSE stream
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          let eventType = "";
          for (const line of lines) {
            if (line === "") {
              // Empty line = end of SSE event, reset for next event
              eventType = "";
            } else if (line.startsWith("event: ")) {
              eventType = line.slice(7);
            } else if (line.startsWith("data: ")) {
              const jsonStr = line.slice(6);
              try {
                const data = JSON.parse(jsonStr);
                if (eventType === "progress" || eventType === "result" || eventType === "error") {
                  setBatchProgress((prev: string[]) => [...prev, data.message]);
                } else if (eventType === "complete") {
                  setBatchResponse(data as BatchTestResponse);
                  setAnalysisStep("complete");
                  setActiveRightTab("comparison");
                }
              } catch {
                // skip invalid JSON
              }
            }
          }
        }
      }

      setBatchRunning(false);
      if (useBuildingStore.getState().analysisStep !== "complete") {
        setAnalysisStep("complete");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setAnalysisError(message);
      setAnalysisStep("error");
      setBatchRunning(false);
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
        {/* Mode Toggle */}
        <div className="flex items-center gap-2 p-1.5 rounded-md bg-muted/30 border border-border/50">
          <button
            onClick={() => setIsMultiMode(false)}
            className={`flex-1 text-xs py-1.5 rounded transition-colors ${
              !isMultiMode
                ? "bg-primary/15 text-primary font-medium"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Single Model
          </button>
          <button
            onClick={() => setIsMultiMode(true)}
            className={`flex-1 text-xs py-1.5 rounded transition-colors ${
              isMultiMode
                ? "bg-primary/15 text-primary font-medium"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Multi Compare
          </button>
        </div>

        {!isMultiMode ? (
          /* ── Single model selector ── */
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Model</Label>
              <Badge
                variant="outline"
                className="text-[10px] px-1.5 py-0 border-border text-muted-foreground"
              >
                {MODELS.find((m) => m.id === aiConfig.model)?.provider ?? "AI Gateway"}
              </Badge>
            </div>
            <Select
              value={aiConfig.model}
              onValueChange={(v) => setAIConfig({ model: v })}
            >
              <SelectTrigger className="h-8 text-xs bg-input border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS.map((m) => (
                  <SelectItem key={m.id} value={m.id} className="text-xs">
                    <div className="flex items-center justify-between w-full gap-4">
                      <span>{m.label}</span>
                      <span className="text-muted-foreground text-[10px] font-mono">
                        {formatCost(m.costPer1kInput)}/1k
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          /* ── Multi model checkboxes ── */
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Select Models</Label>
            <div className="space-y-1.5">
              {MODELS.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center gap-2 p-2 rounded-md hover:bg-muted/20 cursor-pointer transition-colors"
                >
                  <Checkbox
                    checked={selectedModels.includes(m.id)}
                    onChange={() => toggleModel(m.id)}
                  />
                  <div className="flex items-center justify-between flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-foreground">{m.label}</span>
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1 py-0 border-border text-muted-foreground"
                      >
                        {m.provider}
                      </Badge>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {formatCost(m.costPer1kInput)}/1k
                    </span>
                  </div>
                </label>
              ))}
            </div>

            {/* Repeat count for consistency testing */}
            <div className="flex items-center justify-between pt-1">
              <Label className="text-xs text-muted-foreground">Repeat runs</Label>
              <Select
                value={String(repeatCount)}
                onValueChange={(v) => setRepeatCount(Number(v))}
              >
                <SelectTrigger className="h-7 w-20 text-xs bg-input border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 5].map((n) => (
                    <SelectItem key={n} value={String(n)} className="text-xs">
                      {n}x
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {/* Agentic Mode Toggle */}
        {!isMultiMode && (
          <div className="space-y-2 p-2.5 rounded-md border border-border/50 bg-muted/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="w-3.5 h-3.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />
                </svg>
                <Label className="text-xs text-foreground font-medium">Agentic Mode</Label>
              </div>
              <button
                onClick={() => setAgenticConfig({ enabled: !agenticConfig.enabled })}
                className={`relative w-9 h-5 rounded-full transition-colors ${
                  agenticConfig.enabled ? "bg-primary" : "bg-muted-foreground/30"
                }`}
              >
                <div
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    agenticConfig.enabled ? "translate-x-4" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
            {agenticConfig.enabled && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[10px] text-muted-foreground leading-relaxed">
                  AI self-validates, cross-validates across drawings, and retries on discrepancies.
                </p>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">Max retries</span>
                  <Select
                    value={String(agenticConfig.maxRetries)}
                    onValueChange={(v) => setAgenticConfig({ maxRetries: Number(v) })}
                  >
                    <SelectTrigger className="h-6 w-14 text-[10px] bg-input border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 5].map((n) => (
                        <SelectItem key={n} value={String(n)} className="text-[10px]">
                          {n}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">Cost limit</span>
                  <Select
                    value={String(agenticConfig.maxCostUSD)}
                    onValueChange={(v) => setAgenticConfig({ maxCostUSD: Number(v) })}
                  >
                    <SelectTrigger className="h-6 w-16 text-[10px] bg-input border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[0.25, 0.5, 1.0, 2.0, 5.0].map((n) => (
                        <SelectItem key={n} value={String(n)} className="text-[10px]">
                          ${n}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>
        )}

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

        {/* Start Button */}
        <button
          onClick={isMultiMode ? handleStartBatchAnalysis : handleStartAnalysis}
          disabled={!hasDrawings || isAnalyzing || (isMultiMode && selectedModels.length === 0)}
          className="w-full h-10 rounded-md font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:bg-primary/90 glow-cyan"
        >
          {isAnalyzing
            ? "Analyzing..."
            : isMultiMode
              ? `Compare ${selectedModels.length} Model${selectedModels.length !== 1 ? "s" : ""}`
              : agenticConfig.enabled
                ? "Start Agentic Analysis"
                : "Start Analysis"}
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
            {isAnalyzing && !isMultiMode && (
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
