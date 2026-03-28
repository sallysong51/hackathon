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
import { useBuildingStore, AnalysisResult, AnalysisStep } from "@/store/use-building-store";

const PROVIDERS = [
  {
    label: "Anthropic",
    value: "anthropic",
    models: [
      { label: "Claude Sonnet 4.5", value: "claude-sonnet-4-5-20250514" },
      { label: "Claude Haiku 3.5", value: "claude-3-5-haiku-20241022" },
    ],
  },
  {
    label: "OpenAI",
    value: "openai",
    models: [
      { label: "GPT-4o", value: "gpt-4o" },
      { label: "GPT-4o Mini", value: "gpt-4o-mini" },
    ],
  },
  {
    label: "Google",
    value: "google",
    models: [
      { label: "Gemini 2.5 Pro", value: "gemini-2.5-pro" },
      { label: "Gemini 2.5 Flash", value: "gemini-2.5-flash" },
    ],
  },
];

const STEP_LABELS: Record<string, string> = {
  idle: "Ready",
  uploading: "Uploading files...",
  converting: "Converting PDF to images...",
  "analyzing-floor-plan": "Analyzing floor plan...",
  "analyzing-elevation": "Analyzing elevation...",
  "analyzing-section": "Analyzing section...",
  calculating: "Calculating results...",
  complete: "Analysis complete",
  error: "Analysis failed",
};

const STEP_PROGRESS: Record<string, number> = {
  idle: 0,
  uploading: 10,
  converting: 20,
  "analyzing-floor-plan": 40,
  "analyzing-elevation": 60,
  "analyzing-section": 75,
  calculating: 90,
  complete: 100,
  error: 0,
};

export function ModelSettings() {
  const { aiConfig, setAIConfig, analysisStep, drawings, setAnalysisStep, setResult, setActiveRightTab } = useBuildingStore();

  const currentProvider = PROVIDERS.find((p) => p.value === aiConfig.provider);
  const hasDrawings = Object.values(drawings).some((d) => d !== null);
  const isAnalyzing = !["idle", "complete", "error"].includes(analysisStep);

  const handleStartAnalysis = async () => {
    if (!hasDrawings || isAnalyzing) return;

    const steps: AnalysisStep[] = [
      "uploading",
      "converting",
      "analyzing-floor-plan",
      "analyzing-elevation",
      "analyzing-section",
      "calculating",
    ];

    for (const step of steps) {
      setAnalysisStep(step);
      await new Promise((r) => setTimeout(r, 600 + Math.random() * 400));
    }

    // Demo result — replace with real AI API call later
    const demoResult: AnalysisResult = {
      perimeter: 40.0,
      totalWallArea: 120.0,
      totalOpeningArea: 18.6,
      netCladdingArea: 101.4,
      floorHeight: 3.0,
      numberOfFloors: 1,
      wallSegments: [
        { id: "w1", label: "North Wall", length: 12.0, height: 3.0, area: 30.6, openings: [
          { id: "o1", type: "window", width: 1.8, height: 1.4 },
          { id: "o2", type: "window", width: 1.8, height: 1.4 },
        ]},
        { id: "w2", label: "East Wall", length: 8.0, height: 3.0, area: 20.4, openings: [
          { id: "o3", type: "door", width: 1.2, height: 2.1 },
        ]},
        { id: "w3", label: "South Wall", length: 12.0, height: 3.0, area: 28.8, openings: [
          { id: "o4", type: "window", width: 2.4, height: 1.6 },
          { id: "o5", type: "window", width: 1.2, height: 1.2 },
        ]},
        { id: "w4", label: "West Wall", length: 8.0, height: 3.0, area: 21.6, openings: [
          { id: "o6", type: "window", width: 1.0, height: 1.2 },
        ]},
      ],
    };

    setResult(demoResult);
    setAnalysisStep("complete");
    setActiveRightTab("results");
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
          </div>
        )}
      </div>
    </Card>
  );
}
