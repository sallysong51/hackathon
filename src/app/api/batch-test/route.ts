export const maxDuration = 300;

import { runFullAnalysis, type FullAnalysisResult } from "@/lib/ai/provider-factory";
import { calculateAccuracy } from "@/lib/test/accuracy";
import type { GroundTruth } from "@/lib/test/types";

interface BatchTestRequest {
  drawings: Record<string, string>;
  models: string[];          // AI Gateway model IDs
  temperature?: number;
  runs?: number;             // repeat count for consistency test
  groundTruth?: GroundTruth; // optional ground truth for accuracy scoring
}

export interface BatchModelResult {
  modelId: string;
  runNumber: number;
  result: FullAnalysisResult | null;
  accuracy: number | null;
  error: string | null;
}

export interface BatchTestResponse {
  results: BatchModelResult[];
  summary: {
    modelId: string;
    avgAccuracy: number | null;
    avgCost: number;
    avgDuration: number;
    totalTokens: { input: number; output: number };
    runs: number;
    successRate: number;
  }[];
}

export async function POST(request: Request) {
  let body: BatchTestRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { drawings, models, temperature = 0.2, runs = 1, groundTruth } = body;

  if (!models || models.length === 0) {
    return Response.json({ error: "At least one model is required" }, { status: 400 });
  }

  if (!drawings || Object.keys(drawings).length === 0) {
    return Response.json({ error: "Drawings are required" }, { status: 400 });
  }

  // SSE stream for real-time progress
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function sendEvent(event: string, data: unknown) {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // Client disconnected — ignore enqueue errors
        }
      }

      try {

      const allResults: BatchModelResult[] = [];

      // Run each model × run combination
      // Models run in parallel, runs within a model are sequential for consistency
      const modelPromises = models.map(async (modelId) => {
        const modelResults: BatchModelResult[] = [];

        for (let run = 1; run <= runs; run++) {
          const runLabel = runs > 1 ? ` (run ${run}/${runs})` : "";

          try {
            sendEvent("progress", {
              modelId,
              run,
              status: "started",
              message: `${modelId}${runLabel}: Starting analysis...`,
            });

            const result = await runFullAnalysis(drawings, { modelId, temperature }, (msg) => {
              sendEvent("progress", {
                modelId,
                run,
                status: "step",
                message: `${runLabel ? `[Run ${run}] ` : ""}${msg}`,
              });
            });

            // Calculate accuracy if ground truth provided
            let accuracy: number | null = null;
            if (groundTruth) {
              const acc = calculateAccuracy(groundTruth, result.calculations, result.building);
              accuracy = acc.overall;
            }

            const batchResult: BatchModelResult = {
              modelId,
              runNumber: run,
              result,
              accuracy,
              error: null,
            };

            modelResults.push(batchResult);

            sendEvent("result", {
              modelId,
              run,
              status: "completed",
              accuracy,
              cost: result.totalCost,
              durationMs: result.totalDurationMs,
              message: `${modelId}${runLabel}: Complete (${(result.totalDurationMs / 1000).toFixed(1)}s)`,
            });
          } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);

            modelResults.push({
              modelId,
              runNumber: run,
              result: null,
              accuracy: null,
              error: errorMsg,
            });

            sendEvent("error", {
              modelId,
              run,
              status: "failed",
              message: `${modelId}${runLabel}: Failed — ${errorMsg}`,
            });
          }
        }

        return modelResults;
      });

      // Wait for all models to finish
      const allModelResults = await Promise.allSettled(modelPromises);

      for (const settled of allModelResults) {
        if (settled.status === "fulfilled") {
          allResults.push(...settled.value);
        }
      }

      // Build per-model summary
      const summary: BatchTestResponse["summary"] = [];

      for (const modelId of models) {
        const modelRuns = allResults.filter((r) => r.modelId === modelId);
        const successful = modelRuns.filter((r) => r.result !== null);

        const avgAccuracy =
          successful.length > 0 && successful.some((r) => r.accuracy !== null)
            ? successful.reduce((sum, r) => sum + (r.accuracy ?? 0), 0) / successful.filter((r) => r.accuracy !== null).length
            : null;

        const avgCost =
          successful.length > 0
            ? successful.reduce((sum, r) => sum + (r.result?.totalCost ?? 0), 0) / successful.length
            : 0;

        const avgDuration =
          successful.length > 0
            ? successful.reduce((sum, r) => sum + (r.result?.totalDurationMs ?? 0), 0) / successful.length
            : 0;

        const totalTokens = successful.reduce(
          (acc, r) => ({
            input: acc.input + (r.result?.totalTokens.input ?? 0),
            output: acc.output + (r.result?.totalTokens.output ?? 0),
          }),
          { input: 0, output: 0 }
        );

        const s = {
          modelId,
          avgAccuracy: avgAccuracy !== null ? Math.round(avgAccuracy * 10) / 10 : null,
          avgCost: Math.round(avgCost * 1_000_000) / 1_000_000,
          avgDuration: Math.round(avgDuration),
          totalTokens,
          runs: modelRuns.length,
          successRate: modelRuns.length > 0 ? successful.length / modelRuns.length : 0,
        };

        summary.push(s);
      }

      // Sort summary by accuracy (desc), then cost (asc)
      summary.sort((a, b) => {
        if (a.avgAccuracy !== null && b.avgAccuracy !== null) {
          return b.avgAccuracy - a.avgAccuracy;
        }
        if (a.avgAccuracy !== null) return -1;
        if (b.avgAccuracy !== null) return 1;
        return a.avgCost - b.avgCost;
      });

      // Send final complete event with all results
      const response: BatchTestResponse = { results: allResults, summary };
      sendEvent("complete", response);

      } finally {
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
