import { supabaseAdmin } from "@/lib/supabase/server";
import type { ExteriorCalculation, BuildingData } from "@/lib/ai/types";
import type { AccuracyResult } from "./types";

export async function saveAnalysisResult(params: {
  testCaseId: string;
  provider: string;
  model: string;
  promptVersion: string;
  rawResponse: unknown;
  parsedData: BuildingData;
  calculations: ExteriorCalculation;
  tokensUsed: number;
  processingTimeMs: number;
}): Promise<string | null> {
  if (!supabaseAdmin) return null;

  const { data, error } = await supabaseAdmin
    .from("analysis_results")
    .insert({
      test_case_id: params.testCaseId,
      provider: params.provider,
      model: params.model,
      prompt_version: params.promptVersion,
      raw_response: params.rawResponse,
      parsed_data: params.parsedData,
      calculations: params.calculations,
      tokens_used: params.tokensUsed,
      processing_time_ms: params.processingTimeMs,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Failed to save analysis result:", error);
    return null;
  }

  return data.id;
}

export async function saveAccuracyReport(params: {
  testCaseId: string;
  analysisId: string;
  model: string;
  promptVersion: string;
  overallAccuracy: number;
  detail: AccuracyResult;
}): Promise<string | null> {
  if (!supabaseAdmin) return null;

  const { data, error } = await supabaseAdmin
    .from("accuracy_reports")
    .insert({
      test_case_id: params.testCaseId,
      analysis_id: params.analysisId,
      model: params.model,
      prompt_version: params.promptVersion,
      overall_accuracy: params.overallAccuracy,
      detail: params.detail,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Failed to save accuracy report:", error);
    return null;
  }

  return data.id;
}

export async function getAccuracyHistory(testCaseId?: string): Promise<
  Array<{
    id: string;
    test_case_id: string;
    model: string;
    prompt_version: string;
    overall_accuracy: number;
    detail: AccuracyResult;
    created_at: string;
  }>
> {
  if (!supabaseAdmin) return [];

  let query = supabaseAdmin
    .from("accuracy_reports")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (testCaseId) {
    query = query.eq("test_case_id", testCaseId);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch accuracy history:", error);
    return [];
  }

  return data ?? [];
}
