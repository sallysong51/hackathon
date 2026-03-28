"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { useBuildingStore } from "@/store/use-building-store";
import type { AgentStep, AgentStepStatus, CrossValidationCheck, SanityCheckResult } from "@/lib/ai/types";

// ─── Status Icons ──────────────────────────────────────────────

function StatusIcon({ status }: { status: AgentStepStatus }) {
  switch (status) {
    case "success":
      return (
        <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case "warning":
      return (
        <svg className="w-4 h-4 text-yellow-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
      );
    case "error":
      return (
        <svg className="w-4 h-4 text-red-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
        </svg>
      );
    case "running":
      return (
        <svg className="w-4 h-4 text-blue-500 shrink-0 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
      );
    case "skipped":
      return (
        <svg className="w-4 h-4 text-muted-foreground/50 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
        </svg>
      );
  }
}

// ─── Step Card ─────────────────────────────────────────────────

function AgentStepCard({ step }: { step: AgentStep }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="flex gap-3 items-start">
      {/* Timeline dot + line */}
      <div className="flex flex-col items-center pt-0.5">
        <StatusIcon status={step.status} />
        <div className="w-px flex-1 bg-border mt-1" />
      </div>

      {/* Content */}
      <div className="flex-1 pb-4 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-sm font-medium text-foreground hover:text-primary transition-colors text-left truncate"
          >
            Step {step.id}: {step.name}
          </button>
          <div className="flex items-center gap-2 shrink-0">
            {step.durationMs > 0 && (
              <span className="text-[10px] font-mono text-muted-foreground">
                {(step.durationMs / 1000).toFixed(1)}s
              </span>
            )}
            <StatusBadge status={step.status} />
          </div>
        </div>

        {step.detail && (
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            {step.detail}
          </p>
        )}

        {/* Expandable substeps */}
        {expanded && step.substeps && step.substeps.length > 0 && (
          <div className="mt-2 rounded border border-border bg-background/50 p-2 space-y-1">
            {step.substeps.map((sub, i) => (
              <p key={i} className="text-[11px] font-mono text-foreground/70 leading-relaxed">
                {sub}
              </p>
            ))}
          </div>
        )}

        {step.substeps && step.substeps.length > 0 && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-[10px] text-muted-foreground hover:text-foreground mt-1 transition-colors"
          >
            {expanded ? "Hide details" : `Show ${step.substeps.length} details`}
          </button>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: AgentStepStatus }) {
  const variants: Record<AgentStepStatus, string> = {
    success: "bg-green-500/15 text-green-500 border-green-500/30",
    warning: "bg-yellow-500/15 text-yellow-500 border-yellow-500/30",
    error: "bg-red-500/15 text-red-500 border-red-500/30",
    running: "bg-blue-500/15 text-blue-500 border-blue-500/30",
    skipped: "bg-muted text-muted-foreground border-border",
  };

  return (
    <Badge className={`text-[9px] px-1.5 py-0 ${variants[status]}`}>
      {status}
    </Badge>
  );
}

// ─── Cross-Validation Panel ────────────────────────────────────

function CrossValidationPanel({ checks }: { checks: CrossValidationCheck[] }) {
  if (checks.length === 0) return null;

  return (
    <Card className="p-3 bg-card border-border">
      <h4 className="text-xs font-semibold text-foreground mb-2">Cross-Validation Checks</h4>
      <div className="space-y-1.5">
        {checks.map((check, i) => (
          <div key={i} className="flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground truncate mr-2">{check.label}</span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-foreground/80">
                {check.valueA} vs {check.valueB}
              </span>
              {check.passed ? (
                <span className="text-green-500">PASS</span>
              ) : (
                <span className="text-yellow-500">DIFF: {check.discrepancyMm}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Sanity Check Panel ──────────────────────────────────────────

function SanityCheckPanel({ result }: { result: SanityCheckResult }) {
  return (
    <Card className="p-3 bg-card border-border">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-semibold text-foreground">Sanity Checks</h4>
        <Badge
          className={`text-[9px] ${
            result.passed
              ? "bg-green-500/15 text-green-500 border-green-500/30"
              : "bg-yellow-500/15 text-yellow-500 border-yellow-500/30"
          }`}
        >
          {result.passed ? "ALL PASS" : `${result.checks.filter((c) => !c.passed).length} ISSUES`}
        </Badge>
      </div>
      <div className="space-y-1">
        {result.checks.map((check, i) => (
          <div key={i} className="flex items-start gap-1.5 text-[11px]">
            <span className="shrink-0 mt-0.5">{check.passed ? "✅" : "⚠️"}</span>
            <span className="text-muted-foreground leading-relaxed">{check.description}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Main Component ────────────────────────────────────────────

export function AgenticLogViewer() {
  const {
    agentSteps,
    confidence,
    retryCount,
    totalApiCalls,
    totalCostUSD,
    crossValidation,
    sanityCheck,
    aiLogs,
    analysisStep,
  } = useBuildingStore();

  if (agentSteps.length === 0) {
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
              d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"
            />
          </svg>
          <p className="text-sm text-muted-foreground">No agent activity yet</p>
          <p className="text-xs text-muted-foreground/60">
            Enable agentic mode and start an analysis to see AI agent behavior
          </p>
        </div>
      </div>
    );
  }

  const totalDuration = aiLogs.reduce((sum, l) => sum + l.durationMs, 0);
  const totalTokens = aiLogs.reduce(
    (sum, l) => sum + l.tokensUsed.input + l.tokensUsed.output,
    0
  );
  const successSteps = agentSteps.filter((s) => s.status === "success").length;
  const warningSteps = agentSteps.filter((s) => s.status === "warning").length;

  return (
    <div className="h-full flex flex-col">
      {/* ─── Summary Header ─────────────────────────────────── */}
      <div className="px-4 py-3 border-b border-border bg-card/50 space-y-2">
        {/* Top stats row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
            <span>
              <span className="text-foreground font-mono font-semibold">
                {totalApiCalls}
              </span>{" "}
              API calls
            </span>
            <Separator orientation="vertical" className="h-3" />
            <span>
              <span className="text-foreground font-mono">
                {(totalDuration / 1000).toFixed(1)}s
              </span>{" "}
              total
            </span>
            <Separator orientation="vertical" className="h-3" />
            <span>
              <span className="text-foreground font-mono">
                ${totalCostUSD.toFixed(4)}
              </span>{" "}
              cost
            </span>
            {retryCount > 0 && (
              <>
                <Separator orientation="vertical" className="h-3" />
                <span>
                  <span className="text-yellow-500 font-mono">{retryCount}</span> retries
                </span>
              </>
            )}
          </div>
          {analysisStep === "complete" && (
            <Badge className="text-[10px] bg-green-500/15 text-green-500 border-green-500/30">
              Complete
            </Badge>
          )}
        </div>

        {/* Confidence bar */}
        {confidence !== null && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-muted-foreground">Confidence</span>
              <span
                className={`font-mono font-semibold ${
                  confidence >= 0.8
                    ? "text-green-500"
                    : confidence >= 0.6
                    ? "text-yellow-500"
                    : "text-red-500"
                }`}
              >
                {(confidence * 100).toFixed(1)}%
              </span>
            </div>
            <Progress
              value={confidence * 100}
              className="h-1.5"
            />
          </div>
        )}

        {/* Step summary */}
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <span className="text-green-500 font-mono">{successSteps} passed</span>
          {warningSteps > 0 && (
            <span className="text-yellow-500 font-mono">{warningSteps} warnings</span>
          )}
          <span className="text-muted-foreground/50 font-mono">
            {totalTokens.toLocaleString()} tokens
          </span>
        </div>
      </div>

      {/* ─── Agent Steps Timeline ───────────────────────────── */}
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-0">
          {agentSteps.map((step) => (
            <AgentStepCard key={step.id} step={step} />
          ))}
        </div>

        {/* ─── Cross-Validation & Sanity Check ────────────── */}
        <div className="px-4 pb-4 space-y-3">
          {crossValidation.length > 0 && (
            <CrossValidationPanel checks={crossValidation} />
          )}
          {sanityCheck && <SanityCheckPanel result={sanityCheck} />}
        </div>
      </ScrollArea>
    </div>
  );
}
