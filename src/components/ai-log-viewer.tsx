"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useBuildingStore } from "@/store/use-building-store";
import type { AILogEntry } from "@/lib/ai/types";

const STEP_NAMES: Record<string, string> = {
  "floor-plan": "Floor Plan Analysis",
  elevation: "Elevation Analysis",
  section: "Section Analysis",
};

function LogEntryCard({ log }: { log: AILogEntry }) {
  const [expanded, setExpanded] = useState<"prompt" | "raw" | "parsed" | null>(
    null
  );

  const toggle = (section: "prompt" | "raw" | "parsed") => {
    setExpanded((prev) => (prev === section ? null : section));
  };

  return (
    <Card className="p-3 bg-card border-border">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {log.success ? (
            <svg
              className="w-4 h-4 text-green-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          ) : (
            <svg
              className="w-4 h-4 text-destructive"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
              />
            </svg>
          )}
          <span className="text-sm font-semibold text-foreground">
            {STEP_NAMES[log.step] ?? log.step}
          </span>
        </div>
        <Badge
          variant="outline"
          className="text-[10px] font-mono border-border text-muted-foreground"
        >
          {log.model}
        </Badge>
      </div>

      {/* Stats row */}
      <div className="flex gap-4 text-[10px] text-muted-foreground mb-2">
        <span>
          <span className="text-foreground font-mono">
            {(log.durationMs / 1000).toFixed(1)}s
          </span>{" "}
          duration
        </span>
        <span>
          <span className="text-foreground font-mono">
            {log.tokensUsed.input.toLocaleString()}
          </span>{" "}
          in
        </span>
        <span>
          <span className="text-foreground font-mono">
            {log.tokensUsed.output.toLocaleString()}
          </span>{" "}
          out
        </span>
        <span>
          <span className="text-foreground font-mono">
            {(log.tokensUsed.input + log.tokensUsed.output).toLocaleString()}
          </span>{" "}
          total
        </span>
      </div>

      {/* Error */}
      {log.error && (
        <div className="p-2 mb-2 rounded bg-destructive/10 border border-destructive/30">
          <p className="text-xs text-destructive font-mono">{log.error}</p>
        </div>
      )}

      {/* Expandable sections */}
      <div className="flex gap-1.5">
        <button
          onClick={() => toggle("prompt")}
          className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
            expanded === "prompt"
              ? "bg-primary/15 border-primary/40 text-primary"
              : "border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          Prompt
        </button>
        <button
          onClick={() => toggle("raw")}
          className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
            expanded === "raw"
              ? "bg-primary/15 border-primary/40 text-primary"
              : "border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          Raw Response
        </button>
        <button
          onClick={() => toggle("parsed")}
          className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
            expanded === "parsed"
              ? "bg-primary/15 border-primary/40 text-primary"
              : "border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          Parsed JSON
        </button>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="mt-2 rounded border border-border bg-background">
          <ScrollArea className="max-h-64">
            <pre className="p-3 text-[11px] font-mono text-foreground/80 whitespace-pre-wrap break-words">
              {expanded === "prompt" && log.prompt}
              {expanded === "raw" && log.rawResponse}
              {expanded === "parsed" &&
                (log.parsedData
                  ? JSON.stringify(log.parsedData, null, 2)
                  : "No parsed data")}
            </pre>
          </ScrollArea>
        </div>
      )}
    </Card>
  );
}

export function AILogViewer() {
  const { aiLogs, analysisStep } = useBuildingStore();

  if (aiLogs.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="text-center space-y-3">
          <svg
            className="w-12 h-12 text-muted-foreground/30 mx-auto"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
            />
          </svg>
          <p className="text-sm text-muted-foreground">No AI logs yet</p>
          <p className="text-xs text-muted-foreground/60">
            Start an analysis to see detailed AI interaction logs
          </p>
        </div>
      </div>
    );
  }

  const totalTokens = aiLogs.reduce(
    (sum, l) => sum + l.tokensUsed.input + l.tokensUsed.output,
    0
  );
  const totalDuration = aiLogs.reduce((sum, l) => sum + l.durationMs, 0);
  const successCount = aiLogs.filter((l) => l.success).length;

  return (
    <div className="h-full flex flex-col">
      {/* Summary bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card/50">
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span>
            <span className="text-foreground font-mono font-semibold">
              {successCount}/{aiLogs.length}
            </span>{" "}
            steps OK
          </span>
          <Separator orientation="vertical" className="h-3" />
          <span>
            <span className="text-foreground font-mono">
              {totalTokens.toLocaleString()}
            </span>{" "}
            tokens
          </span>
          <Separator orientation="vertical" className="h-3" />
          <span>
            <span className="text-foreground font-mono">
              {(totalDuration / 1000).toFixed(1)}s
            </span>{" "}
            total
          </span>
        </div>
        {analysisStep === "complete" && (
          <Badge className="text-[10px] bg-green-500/15 text-green-500 border-green-500/30">
            Complete
          </Badge>
        )}
      </div>

      {/* Log entries */}
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-3">
          {aiLogs.map((log, i) => (
            <LogEntryCard key={`${log.step}-${i}`} log={log} />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
