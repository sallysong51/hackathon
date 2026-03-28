export const maxDuration = 300;

import { getTestCase } from "@/lib/test/test-cases";
import { calculateAccuracy } from "@/lib/test/accuracy";
import { saveAnalysisResult, saveAccuracyReport } from "@/lib/test/supabase";
import type { AnalysisResponse } from "@/lib/ai/types";
import type { TestRunResult } from "@/lib/test/types";

interface TestRunRequest {
  testCaseId: string;
  model: string;
  promptVersion: string;
  drawingImages: {
    "floor-plan"?: string;
    elevation?: string;
    section?: string;
  };
}

export async function POST(request: Request) {
  let body: TestRunRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { testCaseId, model, promptVersion, drawingImages } = body;

  const testCase = getTestCase(testCaseId);
  if (!testCase) {
    return Response.json({ error: `Test case not found: ${testCaseId}` }, { status: 404 });
  }

  if (!drawingImages["floor-plan"] && !drawingImages.elevation && !drawingImages.section) {
    return Response.json({ error: "At least one drawing image is required" }, { status: 400 });
  }

  const analyzeUrl = new URL("/api/analyze", request.url);
  const analyzeResponse = await fetch(analyzeUrl.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      drawings: drawingImages,
      model,
      temperature: 0.2,
    }),
  });

  if (!analyzeResponse.ok) {
    const errorData = await analyzeResponse.json();
    return Response.json(
      { error: "Analysis failed", details: errorData },
      { status: 500 }
    );
  }

  const analysisData: AnalysisResponse = await analyzeResponse.json();

  const accuracy = calculateAccuracy(
    testCase.groundTruth,
    analysisData.calculations,
    analysisData.building
  );

  const totalTokens = analysisData.logs.reduce(
    (sum, log) => sum + log.tokensUsed.input + log.tokensUsed.output,
    0
  );

  const [provider] = model.split("/");
  const analysisId = await saveAnalysisResult({
    testCaseId,
    provider,
    model,
    promptVersion,
    rawResponse: analysisData.logs.map((l) => l.rawResponse),
    parsedData: analysisData.building,
    calculations: analysisData.calculations,
    tokensUsed: totalTokens,
    processingTimeMs: analysisData.totalDurationMs,
  });

  if (analysisId) {
    await saveAccuracyReport({
      testCaseId,
      analysisId,
      model,
      promptVersion,
      overallAccuracy: accuracy.overall,
      detail: accuracy,
    });
  }

  const result: TestRunResult = {
    testCaseId,
    model,
    promptVersion,
    building: analysisData.building,
    calculations: analysisData.calculations,
    accuracy,
    tokensUsed: {
      input: analysisData.logs.reduce((s, l) => s + l.tokensUsed.input, 0),
      output: analysisData.logs.reduce((s, l) => s + l.tokensUsed.output, 0),
    },
    processingTimeMs: analysisData.totalDurationMs,
    cost: 0, // cost tracked in E2E runner, not this route
    timestamp: new Date().toISOString(),
  };

  return Response.json(result);
}
