import { runFullAnalysis } from "@/lib/ai/provider-factory";
import { calculateAccuracy } from "./accuracy";
import type {
  GroundTruth,
  E2ETestConfig,
  E2EModelAnalysis,
  E2ETestResult,
  OfficialAccuracy,
} from "./types";
import { getTestCase } from "./test-cases";

// ─── Official accuracy scoring (3 key metrics) ────────────────

function calcOfficialAccuracy(
  gt: GroundTruth,
  calculations: { perimeter: number; grossWallArea: number; cladding: { linearMeters: number } }
): OfficialAccuracy | null {
  if (!gt.officialPerimeter || !gt.officialSurfaceArea || !gt.officialCladdingLinearMeters) {
    return null;
  }

  const pErr = Math.abs(gt.officialPerimeter - calculations.perimeter) / gt.officialPerimeter * 100;
  const aErr = Math.abs(gt.officialSurfaceArea - calculations.grossWallArea) / gt.officialSurfaceArea * 100;
  const cErr = Math.abs(gt.officialCladdingLinearMeters - calculations.cladding.linearMeters) / gt.officialCladdingLinearMeters * 100;

  return {
    perimeter: {
      expected: gt.officialPerimeter,
      actual: round2(calculations.perimeter),
      errorPercent: round2(pErr),
    },
    wallArea: {
      expected: gt.officialSurfaceArea,
      actual: round2(calculations.grossWallArea),
      errorPercent: round2(aErr),
    },
    claddingLinearMeters: {
      expected: gt.officialCladdingLinearMeters,
      actual: round2(calculations.cladding.linearMeters),
      errorPercent: round2(cErr),
    },
    // Equal weight across 3 metrics, clamped to [0, 100]
    overallAccuracy: round2(
      Math.max(0, Math.min(100, 100 - (pErr + aErr + cErr) / 3))
    ),
  };
}

// ─── E2E Test Runner ──────────────────────────────────────────

export async function runE2ETest(
  config: E2ETestConfig,
  drawings: Record<string, string>,
  onProgress?: (event: string, data: unknown) => void
): Promise<E2ETestResult> {
  const totalStart = Date.now();
  const testCase = getTestCase(config.testCaseId);
  const groundTruth = testCase?.groundTruth ?? null;
  const runs = config.runs ?? 1;

  const allAnalyses: E2EModelAnalysis[] = [];

  // Run models in parallel, runs within each model sequentially
  const modelPromises = config.models.map(async (modelId) => {
    const modelAnalyses: E2EModelAnalysis[] = [];

    for (let run = 1; run <= runs; run++) {
      const runLabel = runs > 1 ? ` [run ${run}/${runs}]` : "";
      const runStart = Date.now();

      try {
        onProgress?.("step", {
          modelId,
          run,
          step: "floor-plan",
          status: "running",
          message: `${modelId}${runLabel}: Starting analysis...`,
        });

        const result = await runFullAnalysis(
          drawings,
          { modelId, temperature: config.temperature ?? 0.2 },
          (msg) => {
            // Parse step from message
            let step: string = "floor-plan";
            if (msg.includes("elevation") || msg.includes("Elevation")) step = "elevation";
            else if (msg.includes("section") || msg.includes("Section")) step = "section";
            else if (msg.includes("done") || msg.includes("Complete")) step = "calculating";

            onProgress?.("step", {
              modelId,
              run,
              step,
              status: msg.includes("done") || msg.includes("Complete") ? "done" : "running",
              message: `${runLabel ? `[Run ${run}] ` : ""}${msg}`,
            });
          }
        );

        // Calculate accuracy
        let accuracy = null;
        if (groundTruth) {
          accuracy = calculateAccuracy(groundTruth, result.calculations, result.building);
        }

        let officialAccuracy = null;
        if (groundTruth) {
          officialAccuracy = calcOfficialAccuracy(groundTruth, result.calculations);
        }

        const analysis: E2EModelAnalysis = {
          modelId,
          runNumber: run,
          building: result.building,
          calculations: result.calculations,
          accuracy,
          officialAccuracy,
          cost: result.totalCost,
          timeMs: result.totalDurationMs,
          tokensUsed: result.totalTokens,
          error: null,
        };

        modelAnalyses.push(analysis);

        onProgress?.("result", {
          modelId,
          run,
          status: "completed",
          officialAccuracy,
          accuracy: accuracy?.overall ?? null,
          cost: result.totalCost,
          timeMs: result.totalDurationMs,
        });
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);

        modelAnalyses.push({
          modelId,
          runNumber: run,
          building: null,
          calculations: null,
          accuracy: null,
          officialAccuracy: null,
          cost: 0,
          timeMs: Date.now() - runStart,
          tokensUsed: { input: 0, output: 0 },
          error: errorMsg,
        });

        onProgress?.("error", {
          modelId,
          run,
          message: `${modelId}${runLabel}: Failed — ${errorMsg}`,
        });
      }
    }

    return modelAnalyses;
  });

  const settled = await Promise.allSettled(modelPromises);
  for (const s of settled) {
    if (s.status === "fulfilled") allAnalyses.push(...s.value);
  }

  // Build comparison summary
  const successful = allAnalyses.filter((a) => a.calculations !== null);
  let comparison: E2ETestResult["comparison"] = null;

  if (successful.length > 0) {
    const byAccuracy = successful
      .filter((a) => a.officialAccuracy !== null)
      .sort((a, b) => (b.officialAccuracy!.overallAccuracy) - (a.officialAccuracy!.overallAccuracy));

    const byCost = [...successful].sort((a, b) => a.cost - b.cost);
    const byTime = [...successful].sort((a, b) => a.timeMs - b.timeMs);

    const best = byAccuracy[0] ?? successful[0];
    const cheapest = byCost[0];
    const fastest = byTime[0];

    comparison = {
      bestModel: best.modelId,
      bestAccuracy: best.officialAccuracy?.overallAccuracy ?? best.accuracy?.overall ?? 0,
      cheapestModel: cheapest.modelId,
      cheapestCost: cheapest.cost,
      fastestModel: fastest.modelId,
      fastestTime: fastest.timeMs,
      recommendation: buildRecommendation(best, cheapest, fastest),
    };
  }

  return {
    testCaseId: config.testCaseId,
    analyses: allAnalyses,
    comparison,
    totalTimeMs: Date.now() - totalStart,
  };
}

function buildRecommendation(
  best: E2EModelAnalysis,
  cheapest: E2EModelAnalysis,
  fastest: E2EModelAnalysis
): string {
  const parts: string[] = [];
  const shortName = (id: string) => id.split("/")[1] ?? id;

  if (best.modelId === cheapest.modelId && best.modelId === fastest.modelId) {
    return `${shortName(best.modelId)} wins across all metrics.`;
  }

  parts.push(`Accuracy: ${shortName(best.modelId)} (${best.officialAccuracy?.overallAccuracy?.toFixed(1) ?? "?"}%)`);
  parts.push(`Cost: ${shortName(cheapest.modelId)} ($${cheapest.cost.toFixed(4)})`);
  parts.push(`Speed: ${shortName(fastest.modelId)} (${(fastest.timeMs / 1000).toFixed(1)}s)`);

  return parts.join(" | ");
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
