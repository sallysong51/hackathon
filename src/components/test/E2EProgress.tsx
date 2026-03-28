"use client";

import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

// ─── Types ────────────────────────────────────────────────────

export interface ModelStepStatus {
  step: string;
  status: "pending" | "running" | "done" | "error";
  timeMs?: number;
  message?: string;
}

export interface ModelProgress {
  modelId: string;
  steps: ModelStepStatus[];
  overallStatus: "pending" | "running" | "done" | "error";
  accuracy?: number | null;
  cost?: number;
  timeMs?: number;
}

// ─── Step indicator ───────────────────────────────────────────

const STEP_LABELS: Record<string, string> = {
  "floor-plan": "Floor Plan",
  elevation: "Elevation",
  section: "Section",
  calculating: "Calculating",
};

function StepBar({ step }: { step: ModelStepStatus }) {
  const label = STEP_LABELS[step.step] ?? step.step;

  const statusIcon =
    step.status === "done" ? "\u2705" :
    step.status === "running" ? "\u23F3" :
    step.status === "error" ? "\u274C" :
    "\u23F8\uFE0F";

  const barColor =
    step.status === "done" ? "bg-green-500" :
    step.status === "running" ? "bg-primary animate-pulse" :
    step.status === "error" ? "bg-red-500" :
    "bg-muted";

  const progress =
    step.status === "done" ? 100 :
    step.status === "running" ? 60 :
    step.status === "error" ? 100 :
    0;

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-muted-foreground">
          {statusIcon} {label}
        </span>
        {step.timeMs != null && step.status === "done" && (
          <span className="font-mono text-muted-foreground">
            {(step.timeMs / 1000).toFixed(1)}s
          </span>
        )}
      </div>
      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

// ─── Single model progress card ───────────────────────────────

function ModelProgressCard({ model }: { model: ModelProgress }) {
  const shortName = model.modelId.split("/")[1] ?? model.modelId;
  const doneSteps = model.steps.filter((s) => s.status === "done").length;
  const totalSteps = model.steps.length || 3;
  const overallProgress = (doneSteps / totalSteps) * 100;

  return (
    <Card className="p-3 bg-card border-border space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground">{shortName}</span>
          {model.overallStatus === "done" && model.accuracy != null && (
            <Badge
              variant="outline"
              className={`text-[9px] font-mono ${
                model.accuracy >= 90
                  ? "text-green-500 border-green-500/30"
                  : model.accuracy >= 70
                    ? "text-yellow-500 border-yellow-500/30"
                    : "text-red-500 border-red-500/30"
              }`}
            >
              {model.accuracy.toFixed(1)}%
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
          {model.cost != null && model.overallStatus === "done" && (
            <span>${model.cost.toFixed(4)}</span>
          )}
          {model.timeMs != null && model.overallStatus === "done" && (
            <span>{(model.timeMs / 1000).toFixed(1)}s</span>
          )}
        </div>
      </div>

      {/* Overall progress bar */}
      <Progress value={overallProgress} className="h-1" />

      {/* Per-step breakdown */}
      <div className="space-y-1">
        {model.steps.map((step) => (
          <StepBar key={step.step} step={step} />
        ))}
      </div>
    </Card>
  );
}

// ─── Main progress component ──────────────────────────────────

interface E2EProgressProps {
  models: ModelProgress[];
  isRunning: boolean;
  totalTimeMs?: number;
}

export function E2EProgress({ models, isRunning, totalTimeMs }: E2EProgressProps) {
  const doneModels = models.filter((m) => m.overallStatus === "done").length;
  const totalModels = models.length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h4 className="text-xs font-semibold text-foreground">
          {isRunning
            ? `Running... (${doneModels}/${totalModels} models)`
            : doneModels === totalModels && totalModels > 0
              ? "Complete"
              : "Ready"}
        </h4>
        {totalTimeMs != null && !isRunning && (
          <span className="text-[10px] font-mono text-muted-foreground">
            Total: {(totalTimeMs / 1000).toFixed(1)}s
          </span>
        )}
      </div>

      <div className="space-y-2">
        {models.map((m) => (
          <ModelProgressCard key={m.modelId} model={m} />
        ))}
      </div>
    </div>
  );
}
