"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TEST_CASES } from "@/lib/test/test-cases";
import { getVersionList } from "@/lib/ai/prompt-versions";
import type { TestRunResult } from "@/lib/test/types";

const MODELS = [
  { label: "Claude Sonnet 4.6", value: "anthropic/claude-sonnet-4.6" },
  { label: "Claude Haiku 4.5", value: "anthropic/claude-haiku-4.5" },
  { label: "GPT-5.4", value: "openai/gpt-5.4" },
  { label: "Gemini 3 Flash", value: "google/gemini-3-flash" },
];

interface TestRunnerProps {
  onResults: (results: TestRunResult[]) => void;
}

export function TestRunner({ onResults }: TestRunnerProps) {
  const [selectedCases, setSelectedCases] = useState<Set<string>>(
    new Set([TEST_CASES[0]?.id].filter(Boolean))
  );
  const [selectedModels, setSelectedModels] = useState<Set<string>>(
    new Set(["anthropic/claude-sonnet-4.6"])
  );
  const [promptVersion, setPromptVersion] = useState("v1.0");
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, label: "" });

  const versions = getVersionList();

  const toggleCase = (id: string) => {
    setSelectedCases((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleModel = (value: string) => {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const handleRun = async () => {
    if (selectedCases.size === 0 || selectedModels.size === 0) return;

    setIsRunning(true);
    const allResults: TestRunResult[] = [];
    const combos = Array.from(selectedCases).flatMap((caseId) =>
      Array.from(selectedModels).map((model) => ({ caseId, model }))
    );
    const total = combos.length;
    setProgress({ current: 0, total, label: "Starting..." });

    for (let i = 0; i < combos.length; i++) {
      const { caseId, model } = combos[i];
      const testCase = TEST_CASES.find((tc) => tc.id === caseId);
      if (!testCase) continue;

      setProgress({
        current: i,
        total,
        label: `${testCase.name} × ${model.split("/")[1]}`,
      });

      try {
        const response = await fetch("/api/test/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            testCaseId: caseId,
            model,
            promptVersion,
            drawingImages: {},
          }),
        });

        if (response.ok) {
          const result: TestRunResult = await response.json();
          allResults.push(result);
        }
      } catch (err) {
        console.error(`Test run failed for ${caseId} × ${model}:`, err);
      }
    }

    setProgress({ current: total, total, label: "Complete" });
    setIsRunning(false);
    onResults(allResults);
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 bg-card border-border">
        <h3 className="text-sm font-semibold mb-3 text-foreground">Test Cases</h3>
        <div className="space-y-2">
          {TEST_CASES.map((tc) => (
            <label
              key={tc.id}
              className="flex items-center gap-3 p-2 rounded hover:bg-muted/50 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedCases.has(tc.id)}
                onChange={() => toggleCase(tc.id)}
                className="rounded border-border"
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-foreground">{tc.name}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {tc.description}
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] shrink-0">
                {tc.difficulty}
              </Badge>
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-4 bg-card border-border">
        <h3 className="text-sm font-semibold mb-3 text-foreground">Models</h3>
        <div className="space-y-2">
          {MODELS.map((m) => (
            <label
              key={m.value}
              className="flex items-center gap-3 p-2 rounded hover:bg-muted/50 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedModels.has(m.value)}
                onChange={() => toggleModel(m.value)}
                className="rounded border-border"
              />
              <span className="text-sm text-foreground">{m.label}</span>
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-4 bg-card border-border">
        <h3 className="text-sm font-semibold mb-3 text-foreground">Prompt Version</h3>
        <Select value={promptVersion} onValueChange={setPromptVersion}>
          <SelectTrigger className="h-8 text-xs bg-input border-border">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {versions.map((v) => (
              <SelectItem key={v} value={v} className="text-xs">
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Card>

      <button
        onClick={handleRun}
        disabled={isRunning || selectedCases.size === 0 || selectedModels.size === 0}
        className="w-full h-10 rounded-md font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:bg-primary/90"
      >
        {isRunning
          ? `Running ${progress.current}/${progress.total}...`
          : `Run Tests (${selectedCases.size} × ${selectedModels.size})`}
      </button>

      {isRunning && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">{progress.label}</span>
            <span className="font-mono text-primary">
              {progress.total > 0
                ? Math.round((progress.current / progress.total) * 100)
                : 0}%
            </span>
          </div>
          <Progress
            value={progress.total > 0 ? (progress.current / progress.total) * 100 : 0}
            className="h-1.5"
          />
        </div>
      )}
    </div>
  );
}
