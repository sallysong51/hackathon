"use client";

import { useState, useCallback, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { E2EProgress, type ModelProgress } from "@/components/test/E2EProgress";
import { OfficialScorecard, MultiModelScorecard } from "@/components/test/OfficialScorecard";
import { DebugView } from "@/components/test/DebugView";
import { ImprovementSuggestions } from "@/components/test/ImprovementSuggestions";
import { ThreeDComparison } from "@/components/test/ThreeDComparison";
import { getAvailableModels } from "@/lib/ai/cost-tracker";
import { getVersionList } from "@/lib/ai/prompt-versions";
import type { E2ETestResult, E2EModelAnalysis, GroundTruth } from "@/lib/test/types";

// ─── Constants ────────────────────────────────────────────────

const AVAILABLE_MODELS = getAvailableModels();

const DEFAULT_MODELS = new Set([
  "anthropic/claude-sonnet-4.6",
  "openai/gpt-5.4",
  "google/gemini-2.5-pro",
]);

// ─── State types ──────────────────────────────────────────────

interface LoadedTestCase {
  id: string;
  name: string;
  drawings: Record<string, string>;
  groundTruth: GroundTruth;
  officialAnswers: {
    perimeter: number;
    surfaceArea: number;
    claddingLinearMeters: number;
    claddingMaterial: string;
  } | null;
  fileInfo: { type: string; name: string; size: number }[];
}

// ─── Main Page ────────────────────────────────────────────────

export default function TestBenchPage() {
  // Test case state
  const [loadedCase, setLoadedCase] = useState<LoadedTestCase | null>(null);
  const [loadingCase, setLoadingCase] = useState<string | null>(null);

  // Model selection
  const [selectedModels, setSelectedModels] = useState<Set<string>>(DEFAULT_MODELS);
  const [promptVersion, setPromptVersion] = useState("v1.0");
  const [runs, setRuns] = useState(1);

  // E2E execution state
  const [isRunning, setIsRunning] = useState(false);
  const [modelProgress, setModelProgress] = useState<Map<string, ModelProgress>>(new Map());
  const [e2eResult, setE2eResult] = useState<E2ETestResult | null>(null);
  const [selectedAnalysis, setSelectedAnalysis] = useState<string | null>(null);

  // SSE abort
  const abortRef = useRef<AbortController | null>(null);

  const versions = getVersionList();

  // ── Load test case ──────────────────────────────────────────

  const loadTestCase = useCallback(async (testCaseId: string) => {
    setLoadingCase(testCaseId);
    setE2eResult(null);
    setModelProgress(new Map());

    try {
      const res = await fetch("/api/test/load-files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testCase: testCaseId }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to load");
      }

      const data = await res.json();
      setLoadedCase({
        id: data.testCaseId,
        name: data.testCaseName,
        drawings: data.drawings,
        groundTruth: data.groundTruth,
        officialAnswers: data.officialAnswers,
        fileInfo: data.fileInfo,
      });
    } catch (err) {
      console.error("Failed to load test case:", err);
      alert(`Failed to load: ${err instanceof Error ? err.message : err}`);
    } finally {
      setLoadingCase(null);
    }
  }, []);

  // ── Toggle model selection ──────────────────────────────────

  const toggleModel = useCallback((modelId: string) => {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(modelId)) next.delete(modelId);
      else next.add(modelId);
      return next;
    });
  }, []);

  // ── Run E2E test via SSE ────────────────────────────────────

  const runE2E = useCallback(async () => {
    if (!loadedCase || selectedModels.size === 0) return;

    setIsRunning(true);
    setE2eResult(null);
    setSelectedAnalysis(null);

    // Initialize progress for each model
    const models = Array.from(selectedModels);
    const initProgress = new Map<string, ModelProgress>();
    for (const modelId of models) {
      initProgress.set(modelId, {
        modelId,
        steps: [
          { step: "floor-plan", status: "pending" },
          { step: "elevation", status: "pending" },
          { step: "section", status: "pending" },
        ],
        overallStatus: "pending",
      });
    }
    setModelProgress(initProgress);

    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/test/e2e", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: {
            testCaseId: loadedCase.id,
            models,
            promptVersion,
            temperature: 0.2,
            runs,
          },
          drawings: loadedCase.drawings,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error("Failed to start E2E test");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let eventType = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("event: ")) {
            eventType = line.slice(7).trim();
          } else if (line.startsWith("data: ") && eventType) {
            try {
              const data = JSON.parse(line.slice(6));
              handleSSEEvent(eventType, data, setModelProgress, setE2eResult);
            } catch {
              // skip malformed JSON
            }
            eventType = "";
          } else if (line === "") {
            // Blank line resets SSE state per spec
            eventType = "";
          }
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        console.error("E2E test error:", err);
      }
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  }, [loadedCase, selectedModels, promptVersion, runs]);

  const stopE2E = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  // ── Get selected analysis for detail views ──────────────────

  const getSelectedAnalysis = (): E2EModelAnalysis | null => {
    if (!e2eResult || !selectedAnalysis) return null;
    return e2eResult.analyses.find((a) => a.modelId === selectedAnalysis) ?? null;
  };

  const analysis = getSelectedAnalysis();

  // ── Render ──────────────────────────────────────────────────

  return (
    <div className="h-screen w-screen flex flex-col bg-background">
      {/* Header */}
      <header className="h-12 border-b border-border flex items-center justify-between px-4 flex-shrink-0 bg-card/50 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-primary/15 border border-primary/30 flex items-center justify-center">
            <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />
            </svg>
          </div>
          <h1 className="text-sm font-semibold tracking-tight text-foreground">
            E2E Drawing Analysis Test
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <a href="/" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            Back to App
          </a>
          <Badge variant="outline" className="text-[10px] px-2 py-0.5 border-primary/30 text-primary font-mono">
            Phase 6
          </Badge>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex-1 flex min-h-0">
        {/* Left sidebar - Configuration */}
        <aside className="w-[380px] border-r border-border flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-4">
              {/* Test case loading */}
              <Card className="p-4 bg-card border-border">
                <h3 className="text-sm font-semibold mb-3 text-foreground">Load Test Case</h3>
                <div className="flex gap-2">
                  <button
                    onClick={() => loadTestCase("easy-house")}
                    disabled={loadingCase !== null}
                    className="flex-1 h-9 rounded-md text-xs font-medium border border-border bg-card hover:bg-muted/50 transition-colors disabled:opacity-40"
                  >
                    {loadingCase === "easy-house" ? "Loading..." : "Easy House"}
                  </button>
                  <button
                    onClick={() => loadTestCase("hard-house")}
                    disabled={loadingCase !== null}
                    className="flex-1 h-9 rounded-md text-xs font-medium border border-border bg-card hover:bg-muted/50 transition-colors disabled:opacity-40"
                  >
                    {loadingCase === "hard-house" ? "Loading..." : "Hard House"}
                  </button>
                </div>
              </Card>

              {/* Loaded files info */}
              {loadedCase && (
                <Card className="p-4 bg-card border-border">
                  <h3 className="text-sm font-semibold mb-2 text-foreground">
                    {loadedCase.name}
                  </h3>
                  <div className="space-y-1.5">
                    {loadedCase.fileInfo.map((f) => (
                      <div key={f.type} className="flex items-center gap-2 text-xs">
                        <span className="text-green-500">&#x2705;</span>
                        <span className="text-muted-foreground capitalize">{f.type}:</span>
                        <span className="font-mono text-foreground truncate">{f.name}</span>
                        <span className="text-muted-foreground ml-auto">
                          {(f.size / 1024).toFixed(0)}KB
                        </span>
                      </div>
                    ))}
                  </div>
                  {loadedCase.officialAnswers && (
                    <div className="mt-3 pt-3 border-t border-border">
                      <div className="text-[10px] font-semibold text-muted-foreground mb-1.5">
                        OFFICIAL ANSWERS
                      </div>
                      <div className="space-y-1 text-xs font-mono">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Perimeter:</span>
                          <span className="text-foreground">{loadedCase.officialAnswers.perimeter}m</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Surface area:</span>
                          <span className="text-foreground">{loadedCase.officialAnswers.surfaceArea}m²</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Cladding:</span>
                          <span className="text-foreground">{loadedCase.officialAnswers.claddingLinearMeters}m</span>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* Model selection */}
              <Card className="p-4 bg-card border-border">
                <h3 className="text-sm font-semibold mb-3 text-foreground">Models</h3>
                <div className="space-y-2">
                  {AVAILABLE_MODELS.map((m) => (
                    <label key={m.id} className="flex items-center gap-3 p-2 rounded hover:bg-muted/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedModels.has(m.id)}
                        onChange={() => toggleModel(m.id)}
                        className="rounded border-border"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-foreground">{m.label}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          ${m.costPer1kInput}/1K in · ${m.costPer1kOutput}/1K out
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[9px] shrink-0">
                        {m.provider}
                      </Badge>
                    </label>
                  ))}
                </div>
              </Card>

              {/* Settings */}
              <Card className="p-4 bg-card border-border">
                <h3 className="text-sm font-semibold mb-3 text-foreground">Settings</h3>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Prompt Version</label>
                    <Select value={promptVersion} onValueChange={setPromptVersion}>
                      <SelectTrigger className="h-8 text-xs bg-input border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {versions.map((v) => (
                          <SelectItem key={v} value={v} className="text-xs">{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Repeat runs (consistency)
                    </label>
                    <Select value={String(runs)} onValueChange={(v) => setRuns(Number(v))}>
                      <SelectTrigger className="h-8 text-xs bg-input border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 5].map((n) => (
                          <SelectItem key={n} value={String(n)} className="text-xs">{n}x</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </Card>

              {/* Run button */}
              {isRunning ? (
                <button
                  onClick={stopE2E}
                  className="w-full h-10 rounded-md font-semibold text-sm bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
                >
                  Stop Test
                </button>
              ) : (
                <button
                  onClick={runE2E}
                  disabled={!loadedCase || selectedModels.size === 0}
                  className="w-full h-10 rounded-md font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {loadedCase
                    ? `Run E2E Test (${selectedModels.size} model${selectedModels.size !== 1 ? "s" : ""})`
                    : "Load a test case first"}
                </button>
              )}

              {/* Progress */}
              {(isRunning || modelProgress.size > 0) && (
                <E2EProgress
                  models={Array.from(modelProgress.values())}
                  isRunning={isRunning}
                  totalTimeMs={e2eResult?.totalTimeMs}
                />
              )}
            </div>
          </ScrollArea>
        </aside>

        {/* Right panel - Results */}
        <main className="flex-1 min-w-0">
          <ScrollArea className="h-full">
            <div className="p-6 space-y-6">
              {!e2eResult && !isRunning && (
                <div className="flex items-center justify-center h-[60vh] text-muted-foreground text-sm">
                  Load a test case and run the E2E test to see results
                </div>
              )}

              {e2eResult && (
                <>
                  {/* Recommendation banner */}
                  {e2eResult.comparison && (
                    <Card className="p-4 bg-primary/5 border-primary/20">
                      <div className="text-xs font-semibold text-primary mb-1">Recommendation</div>
                      <p className="text-sm text-foreground">{e2eResult.comparison.recommendation}</p>
                    </Card>
                  )}

                  {/* Multi-model comparison */}
                  <MultiModelScorecard
                    results={e2eResult.analyses.map((a) => ({
                      modelId: a.modelId,
                      officialAccuracy: a.officialAccuracy,
                      cost: a.cost,
                      timeMs: a.timeMs,
                    }))}
                  />

                  {/* Model selector for detail views */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Detail view:</span>
                    <div className="flex gap-1.5">
                      {e2eResult.analyses
                        .filter((a) => !a.error)
                        .map((a) => (
                          <button
                            key={a.modelId}
                            onClick={() => setSelectedAnalysis(a.modelId)}
                            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                              selectedAnalysis === a.modelId
                                ? "bg-primary text-primary-foreground"
                                : "bg-card border border-border text-foreground hover:bg-muted/50"
                            }`}
                          >
                            {a.modelId.split("/")[1] ?? a.modelId}
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Tabbed detail views */}
                  {analysis && loadedCase && (
                    <Tabs defaultValue="scorecard">
                      <TabsList className="bg-transparent h-9 gap-1">
                        <TabsTrigger value="scorecard" className="text-xs rounded px-3">
                          Scorecard
                        </TabsTrigger>
                        <TabsTrigger value="debug" className="text-xs rounded px-3">
                          Debug View
                        </TabsTrigger>
                        <TabsTrigger value="suggestions" className="text-xs rounded px-3">
                          Improvements
                        </TabsTrigger>
                        <TabsTrigger value="3d" className="text-xs rounded px-3">
                          3D Compare
                        </TabsTrigger>
                        <TabsTrigger value="raw" className="text-xs rounded px-3">
                          Raw Data
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="scorecard" className="mt-3">
                        {analysis.officialAccuracy && (
                          <OfficialScorecard
                            modelId={analysis.modelId}
                            officialAccuracy={analysis.officialAccuracy}
                          />
                        )}
                      </TabsContent>

                      <TabsContent value="debug" className="mt-3">
                        <DebugView
                          analysis={analysis}
                          groundTruth={loadedCase.groundTruth}
                        />
                      </TabsContent>

                      <TabsContent value="suggestions" className="mt-3">
                        <ImprovementSuggestions
                          analysis={analysis}
                          groundTruth={loadedCase.groundTruth}
                        />
                      </TabsContent>

                      <TabsContent value="3d" className="mt-3">
                        <ThreeDComparison
                          analyses={e2eResult.analyses
                            .filter((a) => !a.error)
                            .map((a) => ({
                              modelId: a.modelId,
                              building: a.building,
                              calculations: a.calculations,
                              accuracy: a.officialAccuracy?.overallAccuracy ?? a.accuracy?.overall,
                            }))}
                          groundTruth={loadedCase.groundTruth}
                        />
                      </TabsContent>

                      <TabsContent value="raw" className="mt-3">
                        <Card className="p-4 bg-card border-border">
                          <pre className="text-xs font-mono text-muted-foreground overflow-auto max-h-[600px]">
                            {JSON.stringify(analysis, null, 2)}
                          </pre>
                        </Card>
                      </TabsContent>
                    </Tabs>
                  )}
                </>
              )}
            </div>
          </ScrollArea>
        </main>
      </div>
    </div>
  );
}

// ─── SSE Event Handler ────────────────────────────────────────

function handleSSEEvent(
  event: string,
  data: Record<string, unknown>,
  setModelProgress: React.Dispatch<React.SetStateAction<Map<string, ModelProgress>>>,
  setE2eResult: React.Dispatch<React.SetStateAction<E2ETestResult | null>>
) {
  const modelId = data.modelId as string | undefined;

  switch (event) {
    case "step": {
      if (!modelId) return;
      setModelProgress((prev) => {
        const next = new Map(prev);
        const existing = next.get(modelId) ?? {
          modelId,
          steps: [
            { step: "floor-plan", status: "pending" as const },
            { step: "elevation", status: "pending" as const },
            { step: "section", status: "pending" as const },
          ],
          overallStatus: "running" as const,
        };

        const stepName = data.step as string;
        const status = data.status as "pending" | "running" | "done" | "error";

        const updatedSteps = existing.steps.map((s) => {
          if (s.step === stepName) {
            return { ...s, status, timeMs: data.timeMs as number | undefined };
          }
          return s;
        });

        next.set(modelId, {
          ...existing,
          steps: updatedSteps,
          overallStatus: "running",
        });
        return next;
      });
      break;
    }

    case "result": {
      if (!modelId) return;
      setModelProgress((prev) => {
        const next = new Map(prev);
        const existing = next.get(modelId);
        if (existing) {
          next.set(modelId, {
            ...existing,
            steps: existing.steps.map((s) => ({ ...s, status: "done" as const })),
            overallStatus: "done",
            accuracy: (data.officialAccuracy as { overallAccuracy?: number } | null)?.overallAccuracy
              ?? (data.accuracy as number | null)
              ?? undefined,
            cost: data.cost as number | undefined,
            timeMs: data.timeMs as number | undefined,
          });
        }
        return next;
      });
      break;
    }

    case "error": {
      if (!modelId) return;
      setModelProgress((prev) => {
        const next = new Map(prev);
        const existing = next.get(modelId);
        if (existing) {
          next.set(modelId, {
            ...existing,
            overallStatus: "error",
          });
        }
        return next;
      });
      break;
    }

    case "complete": {
      setE2eResult(data as unknown as E2ETestResult);
      break;
    }
  }
}
