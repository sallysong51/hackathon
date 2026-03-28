// ─── Per-provider / per-model pricing (USD per 1K tokens) ──────

export const PRICING: Record<string, Record<string, { input: number; output: number }>> = {
  anthropic: {
    "claude-sonnet-4.6":  { input: 0.003,   output: 0.015 },
    "claude-haiku-4.5":   { input: 0.0008,  output: 0.004 },
    "claude-opus-4":      { input: 0.015,   output: 0.075 },
  },
  openai: {
    "gpt-5.4":            { input: 0.0025,  output: 0.01 },
    "gpt-4o":             { input: 0.0025,  output: 0.01 },
    "gpt-4o-mini":        { input: 0.00015, output: 0.0006 },
  },
  google: {
    "gemini-3-flash":     { input: 0.000075, output: 0.0003 },
    "gemini-2.5-pro":     { input: 0.00125,  output: 0.005 },
    "gemini-2.5-flash":   { input: 0.000075, output: 0.0003 },
  },
};

/** Parse "provider/model" into { provider, model } */
export function parseModelId(modelId: string): { provider: string; model: string } {
  const slashIdx = modelId.indexOf("/");
  if (slashIdx === -1) return { provider: "unknown", model: modelId };
  return {
    provider: modelId.slice(0, slashIdx),
    model: modelId.slice(slashIdx + 1),
  };
}

/** Calculate cost in USD for a given model and token usage */
export function calculateCost(
  modelId: string,
  tokens: { input: number; output: number }
): number {
  const { provider, model } = parseModelId(modelId);
  const pricing = PRICING[provider]?.[model];
  if (!pricing) return 0;

  const inputCost = (tokens.input / 1000) * pricing.input;
  const outputCost = (tokens.output / 1000) * pricing.output;
  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000; // 6 decimal precision
}

/** Get display-friendly cost string */
export function formatCost(cost: number): string {
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}

/** Get all available models with pricing info */
export function getAvailableModels(): {
  id: string;
  label: string;
  provider: string;
  costPer1kInput: number;
  costPer1kOutput: number;
}[] {
  return [
    { id: "anthropic/claude-sonnet-4.6", label: "Claude Sonnet 4.6", provider: "Anthropic", costPer1kInput: 0.003, costPer1kOutput: 0.015 },
    { id: "anthropic/claude-haiku-4.5",  label: "Claude Haiku 4.5",  provider: "Anthropic", costPer1kInput: 0.0008, costPer1kOutput: 0.004 },
    { id: "openai/gpt-5.4",             label: "GPT-5.4",           provider: "OpenAI",    costPer1kInput: 0.0025, costPer1kOutput: 0.01 },
    { id: "openai/gpt-4o-mini",         label: "GPT-4o Mini",       provider: "OpenAI",    costPer1kInput: 0.00015, costPer1kOutput: 0.0006 },
    { id: "google/gemini-2.5-pro",      label: "Gemini 2.5 Pro",    provider: "Google",    costPer1kInput: 0.00125, costPer1kOutput: 0.005 },
    { id: "google/gemini-3-flash",      label: "Gemini 3 Flash",    provider: "Google",    costPer1kInput: 0.000075, costPer1kOutput: 0.0003 },
  ];
}
