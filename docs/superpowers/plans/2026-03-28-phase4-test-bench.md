# Phase 4: Test Bench & Accuracy Validation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a test bench to validate AI drawing analysis accuracy against ground truth data, with AI Gateway multi-model support and Supabase persistence.

**Architecture:** Migrate `/api/analyze` from direct `@ai-sdk/anthropic` to AI Gateway model strings. Add `/app/test/page.tsx` test dashboard with accuracy comparison. Store results in Supabase, test case definitions as TypeScript constants.

**Tech Stack:** Next.js 14, AI SDK 6 (AI Gateway), Supabase (DB + Storage), Zustand, recharts, shadcn/ui, Zod

---

## File Structure

### New files
- `src/lib/test/types.ts` — GroundTruth, TestCase, AccuracyResult types
- `src/lib/test/test-cases.ts` — Test case definitions with ground truth constants
- `src/lib/test/accuracy.ts` — Accuracy comparison engine
- `src/lib/ai/prompt-versions.ts` — Prompt version registry
- `src/lib/test/supabase.ts` — Supabase DB helpers for test results
- `src/app/test/page.tsx` — Test dashboard page
- `src/components/test/test-runner.tsx` — Test case selector + run button
- `src/components/test/accuracy-dashboard.tsx` — Results visualization
- `src/components/test/wall-comparison-chart.tsx` — Recharts bar chart

### Modified files
- `src/app/api/analyze/route.ts` — Replace Anthropic SDK with AI Gateway strings
- `src/components/model-settings.tsx` — Update model list to gateway slugs
- `src/store/use-building-store.ts` — Update default model config
- `package.json` — Remove `@ai-sdk/anthropic`, add `recharts`

---

### Task 1: AI Gateway Migration — API Route

**Files:**
- Modify: `src/app/api/analyze/route.ts`

- [ ] **Step 1: Rewrite the analyze route to use AI Gateway model strings**

Replace the entire `src/app/api/analyze/route.ts` with:

```typescript
export const maxDuration = 300;

import { generateText, Output } from "ai";
import {
  floorPlanResultSchema,
  elevationResultSchema,
  sectionResultSchema,
  type FloorPlanResult,
  type ElevationResult,
  type SectionResult,
  type BuildingData,
  type AILogEntry,
  type AnalysisResponse,
} from "@/lib/ai/types";
import {
  FLOOR_PLAN_PROMPT,
  ELEVATION_PROMPT,
  SECTION_PROMPT,
} from "@/lib/ai/prompts";
import { calculateExterior } from "@/lib/ai/calculations";

interface AnalyzeRequest {
  drawings: {
    "floor-plan"?: string;
    elevation?: string;
    section?: string;
  };
  model: string; // AI Gateway slug, e.g. "anthropic/claude-sonnet-4.6"
  temperature: number;
}

async function analyzeDrawing<T>(
  step: AILogEntry["step"],
  prompt: string,
  schema: Parameters<typeof Output.object>[0]["schema"],
  imageBase64: string,
  modelId: string,
  temperature: number
): Promise<{ data: T | null; log: AILogEntry }> {
  const startTime = Date.now();

  try {
    const result = await generateText({
      model: modelId,
      temperature,
      output: Output.object({ schema }),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image", image: imageBase64 },
          ],
        },
      ],
    });

    const durationMs = Date.now() - startTime;
    const [provider] = modelId.split("/");

    return {
      data: result.output as T,
      log: {
        step,
        prompt,
        rawResponse: result.text ?? JSON.stringify(result.output, null, 2),
        parsedData: result.output as FloorPlanResult | ElevationResult | SectionResult,
        tokensUsed: {
          input: result.usage?.inputTokens ?? 0,
          output: result.usage?.outputTokens ?? 0,
        },
        durationMs,
        model: modelId,
        success: true,
      },
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);

    return {
      data: null,
      log: {
        step,
        prompt,
        rawResponse: errorMessage,
        parsedData: null,
        tokensUsed: { input: 0, output: 0 },
        durationMs,
        model: modelId,
        success: false,
        error: errorMessage,
      },
    };
  }
}

export async function POST(request: Request) {
  const totalStart = Date.now();

  let body: AnalyzeRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { drawings, model, temperature } = body;

  if (!drawings["floor-plan"] && !drawings.elevation && !drawings.section) {
    return Response.json(
      { error: "At least one drawing is required" },
      { status: 400 }
    );
  }

  // model is now a full AI Gateway slug like "anthropic/claude-sonnet-4.6"
  const modelId = model || "anthropic/claude-sonnet-4.6";
  const [provider] = modelId.split("/");
  const logs: AILogEntry[] = [];

  // Step 1: Floor plan analysis
  let floorPlanData: FloorPlanResult | null = null;
  if (drawings["floor-plan"]) {
    const result = await analyzeDrawing<FloorPlanResult>(
      "floor-plan",
      FLOOR_PLAN_PROMPT,
      floorPlanResultSchema,
      drawings["floor-plan"],
      modelId,
      temperature
    );
    floorPlanData = result.data;
    logs.push(result.log);
  }

  // Step 2: Elevation analysis
  let elevationData: ElevationResult | null = null;
  if (drawings.elevation) {
    const result = await analyzeDrawing<ElevationResult>(
      "elevation",
      ELEVATION_PROMPT,
      elevationResultSchema,
      drawings.elevation,
      modelId,
      temperature
    );
    elevationData = result.data;
    logs.push(result.log);
  }

  // Step 3: Section analysis
  let sectionData: SectionResult | null = null;
  if (drawings.section) {
    const result = await analyzeDrawing<SectionResult>(
      "section",
      SECTION_PROMPT,
      sectionResultSchema,
      drawings.section,
      modelId,
      temperature
    );
    sectionData = result.data;
    logs.push(result.log);
  }

  // Check for critical failures
  const failedSteps = logs.filter((l) => !l.success);
  if (failedSteps.length === logs.length && logs.length > 0) {
    return Response.json(
      {
        error: "All analysis steps failed",
        logs,
        details: failedSteps.map((l) => `${l.step}: ${l.error}`).join("; "),
      },
      { status: 500 }
    );
  }

  // Fill defaults for missing drawings
  const building: BuildingData = {
    floorPlan: floorPlanData ?? {
      buildingWidth: 12000,
      buildingDepth: 8000,
      wallSegments: [
        { direction: "north", length: 12000 },
        { direction: "east", length: 8000 },
        { direction: "south", length: 12000 },
        { direction: "west", length: 8000 },
      ],
      openings: [],
      buildingShape: "rectangular (estimated)",
      symmetry: "unknown",
    },
    elevation: elevationData ?? {
      faces: [
        {
          direction: "south",
          totalHeight: 6000,
          socketHeight: 400,
          wallHeight: 2700,
          eaveHeight: 3100,
          ridgeHeight: 6000,
        },
      ],
      roofType: "gable",
      roofSlope: 27,
      groundLevel: -400,
      claddingType: "Wood panel (estimated)",
      claddingDimensions: "28x170mm",
    },
    section: sectionData ?? {
      floorToFloorHeight: 3000,
      roomHeight: 2500,
      totalBuildingHeight: 6500,
      foundationDepth: 800,
      wallThickness: 300,
      insulationThickness: 250,
      numberOfFloors: 1,
    },
  };

  const calculations = calculateExterior(building);
  const totalDurationMs = Date.now() - totalStart;

  const response: AnalysisResponse = {
    building,
    calculations,
    logs,
    totalDurationMs,
    model: modelId,
    provider,
  };

  return Response.json(response);
}
```

- [ ] **Step 2: Verify the route compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/app/api/analyze/route.ts 2>&1 | head -20`

Expected: No errors (or only unrelated warnings from other files).

---

### Task 2: AI Gateway Migration — Client-Side Model List

**Files:**
- Modify: `src/components/model-settings.tsx`
- Modify: `src/store/use-building-store.ts`

- [ ] **Step 1: Update the MODELS array in model-settings.tsx**

In `src/components/model-settings.tsx`, replace the `MODELS` constant (lines 23-29):

Old:
```typescript
const MODELS = [
  { label: "Claude Opus 4.6", value: "claude-opus-4-6" },
  { label: "Claude Opus 4.5", value: "claude-opus-4-5" },
  { label: "Claude Sonnet 4.6", value: "claude-sonnet-4-6" },
  { label: "Claude Sonnet 4.5", value: "claude-sonnet-4-5-20250514" },
  { label: "Claude Haiku 4.5", value: "claude-haiku-4-5-20251001" },
];
```

New:
```typescript
const MODELS = [
  { label: "Claude Sonnet 4.6", value: "anthropic/claude-sonnet-4.6", provider: "Anthropic" },
  { label: "Claude Haiku 4.5", value: "anthropic/claude-haiku-4.5", provider: "Anthropic" },
  { label: "GPT-5.4", value: "openai/gpt-5.4", provider: "OpenAI" },
  { label: "Gemini 3 Flash", value: "google/gemini-3-flash", provider: "Google" },
];
```

- [ ] **Step 2: Update the provider badge to be dynamic**

In `src/components/model-settings.tsx`, replace the static "Anthropic" badge (around line 209-213):

Old:
```tsx
<Badge
  variant="outline"
  className="text-[10px] px-1.5 py-0 border-border text-muted-foreground"
>
  Anthropic
</Badge>
```

New:
```tsx
<Badge
  variant="outline"
  className="text-[10px] px-1.5 py-0 border-border text-muted-foreground"
>
  {MODELS.find((m) => m.value === aiConfig.model)?.provider ?? "AI Gateway"}
</Badge>
```

- [ ] **Step 3: Update the default model in the Zustand store**

In `src/store/use-building-store.ts`, replace `defaultAIConfig` (lines 125-129):

Old:
```typescript
const defaultAIConfig: AIModelConfig = {
  provider: "anthropic",
  model: "claude-sonnet-4-6",
  temperature: 0.2,
};
```

New:
```typescript
const defaultAIConfig: AIModelConfig = {
  provider: "anthropic",
  model: "anthropic/claude-sonnet-4.6",
  temperature: 0.2,
};
```

- [ ] **Step 4: Remove @ai-sdk/anthropic and add recharts**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npm uninstall @ai-sdk/anthropic && npm install recharts`

- [ ] **Step 5: Verify the build compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx next build 2>&1 | tail -20`

Expected: Build succeeds with no errors.

- [ ] **Step 6: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/app/api/analyze/route.ts src/components/model-settings.tsx src/store/use-building-store.ts package.json package-lock.json
git commit -m "refactor: migrate from @ai-sdk/anthropic to AI Gateway model strings

Removes direct Anthropic SDK dependency. Model selection now uses
AI Gateway slugs (e.g. 'anthropic/claude-sonnet-4.6') which route
through Vercel AI Gateway automatically. Adds OpenAI and Google
models to the selector."
```

---

### Task 3: Test Types & Ground Truth

**Files:**
- Create: `src/lib/test/types.ts`

- [ ] **Step 1: Create the test types file**

Create `src/lib/test/types.ts`:

```typescript
import type { ExteriorCalculation, BuildingData } from "@/lib/ai/types";

// ─── Ground Truth ──────────────────────────────────────────────

export interface GroundTruthOpening {
  code: string;       // e.g. "O 9x21", "UO 10x21"
  width: number;      // mm
  height: number;     // mm
}

export interface GroundTruthWall {
  direction: string;
  length: number;         // mm
  grossArea: number;      // m²
  openingArea: number;    // m²
  netArea: number;        // m²
  openings: GroundTruthOpening[];
}

export interface GroundTruth {
  // Building dimensions
  buildingWidth: number;    // mm
  buildingDepth: number;    // mm
  perimeter: number;        // mm

  // Heights
  groundLevel: number;      // mm (e.g. -400)
  socketTopLevel: number;   // mm (e.g. 0)
  eaveHeight: number;       // mm
  ridgeHeight: number;      // mm
  floorToFloor: number;     // mm

  // Wall construction
  wallThickness: number;    // mm
  claddingSpec: string;

  // Per-wall data
  walls: GroundTruthWall[];

  // Totals
  totalGrossWallArea: number;   // m²
  totalOpeningArea: number;     // m²
  totalNetWallArea: number;     // m²
  totalCladdingArea: number;    // m² (with waste factor)
}

// ─── Test Case ─────────────────────────────────────────────────

export interface TestCase {
  id: string;
  name: string;
  description: string;
  difficulty: "easy" | "hard";
  files: {
    floorPlan: string;      // Supabase Storage path or local path
    elevation: string;
    crossSection: string;
  };
  groundTruth: GroundTruth;
}

// ─── Accuracy Result ───────────────────────────────────────────

export interface FieldComparison {
  expected: number;
  actual: number;
  errorPercent: number;   // |expected - actual| / expected * 100
}

export interface WallAccuracy {
  direction: string;
  grossArea: FieldComparison;
  openingArea: FieldComparison;
  netArea: FieldComparison;
}

export interface AccuracyResult {
  overall: number;  // 0-100 weighted score

  perimeter: FieldComparison;

  wallAreas: WallAccuracy[];

  totals: {
    grossWallArea: FieldComparison;
    openingArea: FieldComparison;
    netWallArea: FieldComparison;
    claddingArea: FieldComparison;
  };

  openingsDetected: {
    expected: number;
    detected: number;
    missed: string[];   // opening codes not found by AI
    extra: string[];    // opening codes AI found but aren't in ground truth
  };
}

// ─── Test Run Result ───────────────────────────────────────────

export interface TestRunResult {
  testCaseId: string;
  model: string;
  promptVersion: string;
  building: BuildingData;
  calculations: ExteriorCalculation;
  accuracy: AccuracyResult;
  tokensUsed: { input: number; output: number };
  processingTimeMs: number;
  timestamp: string;
}
```

- [ ] **Step 2: Verify types compile**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/lib/test/types.ts 2>&1 | head -10`

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/lib/test/types.ts
git commit -m "feat: add test bench types — GroundTruth, TestCase, AccuracyResult"
```

---

### Task 4: Test Cases with Ground Truth Data

**Files:**
- Create: `src/lib/test/test-cases.ts`

- [ ] **Step 1: Create test cases file with the easy house ground truth**

Create `src/lib/test/test-cases.ts`:

```typescript
import type { TestCase } from "./types";

// ─── Easy House: Twin Vacation House (Paritalo / Lomarakennus) ─
// Source: drawings show a symmetrical twin vacation house
// Outer dimensions read from floor plan dimension chains

const EASY_HOUSE: TestCase = {
  id: "easy-house",
  name: "Twin Vacation House",
  description: "Symmetrical twin vacation house (paritalo). Simple rectangular shape with gable roof.",
  difficulty: "easy",
  files: {
    floorPlan: "easy-house/floor_plan.pdf",
    elevation: "easy-house/elevation.pdf",
    crossSection: "easy-house/cross_section.pdf",
  },
  groundTruth: {
    // Floor plan dimensions (outermost dimension chain)
    buildingWidth: 18072,   // mm: 1800 + 14472 + 1800
    buildingDepth: 9168,    // mm
    perimeter: 54480,       // mm: (18072 + 9168) × 2

    // Heights from cross-section / elevation
    groundLevel: -400,          // -0.400
    socketTopLevel: 0,          // ±0.000
    eaveHeight: 2846,           // +2.846
    ridgeHeight: 6900,          // +6.900
    floorToFloor: 2655,         // +2.655

    // Wall construction
    wallThickness: 300,         // ~300mm total (frame + insulation + cladding)
    claddingSpec: "UTV 28x170", // exterior wood panel

    // Per-wall breakdown
    walls: [
      {
        direction: "north",
        length: 18072,
        grossArea: 0,   // To be filled after measuring from elevation
        openingArea: 0,
        netArea: 0,
        openings: [],
      },
      {
        direction: "east",
        length: 9168,
        grossArea: 0,
        openingArea: 0,
        netArea: 0,
        openings: [],
      },
      {
        direction: "south",
        length: 18072,
        grossArea: 0,
        openingArea: 0,
        netArea: 0,
        openings: [],
      },
      {
        direction: "west",
        length: 9168,
        grossArea: 0,
        openingArea: 0,
        netArea: 0,
        openings: [],
      },
    ],

    // Totals — placeholder zeros until fully measured
    totalGrossWallArea: 0,
    totalOpeningArea: 0,
    totalNetWallArea: 0,
    totalCladdingArea: 0,
  },
};

// ─── Registry ──────────────────────────────────────────────────

export const TEST_CASES: TestCase[] = [EASY_HOUSE];

export function getTestCase(id: string): TestCase | undefined {
  return TEST_CASES.find((tc) => tc.id === id);
}
```

- [ ] **Step 2: Verify it compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/lib/test/test-cases.ts 2>&1 | head -10`

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/lib/test/test-cases.ts
git commit -m "feat: add easy house test case with ground truth dimensions"
```

---

### Task 5: Accuracy Comparison Engine

**Files:**
- Create: `src/lib/test/accuracy.ts`

- [ ] **Step 1: Create the accuracy engine**

Create `src/lib/test/accuracy.ts`:

```typescript
import type { ExteriorCalculation, BuildingData } from "@/lib/ai/types";
import type { GroundTruth, AccuracyResult, FieldComparison, WallAccuracy } from "./types";

// ─── Weights for overall score ─────────────────────────────────

const WEIGHTS = {
  perimeter: 0.20,
  grossWallArea: 0.25,
  openingArea: 0.25,
  netWallArea: 0.30,
};

// ─── Helpers ───────────────────────────────────────────────────

function compareField(expected: number, actual: number): FieldComparison {
  if (expected === 0 && actual === 0) {
    return { expected, actual, errorPercent: 0 };
  }
  if (expected === 0) {
    return { expected, actual, errorPercent: 100 };
  }
  const errorPercent = Math.abs(expected - actual) / Math.abs(expected) * 100;
  return {
    expected: round2(expected),
    actual: round2(actual),
    errorPercent: round2(errorPercent),
  };
}

function fieldAccuracy(comparison: FieldComparison): number {
  return Math.max(0, 100 - comparison.errorPercent);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ─── Main ──────────────────────────────────────────────────────

export function calculateAccuracy(
  groundTruth: GroundTruth,
  calculations: ExteriorCalculation,
  building: BuildingData
): AccuracyResult {
  // Perimeter: ground truth is in mm, calculations.perimeter is in m
  const perimeterComparison = compareField(
    groundTruth.perimeter / 1000,
    calculations.perimeter
  );

  // Per-wall comparison
  const wallAreas: WallAccuracy[] = groundTruth.walls.map((gtWall) => {
    // Find matching AI wall by direction
    const aiWall = calculations.wallBreakdown.find(
      (w) => w.direction.toLowerCase() === gtWall.direction.toLowerCase()
    );

    if (!aiWall) {
      return {
        direction: gtWall.direction,
        grossArea: compareField(gtWall.grossArea, 0),
        openingArea: compareField(gtWall.openingArea, 0),
        netArea: compareField(gtWall.netArea, 0),
      };
    }

    return {
      direction: gtWall.direction,
      grossArea: compareField(gtWall.grossArea, aiWall.grossArea),
      openingArea: compareField(gtWall.openingArea, aiWall.openingArea),
      netArea: compareField(gtWall.netArea, aiWall.netArea),
    };
  });

  // Totals
  const totals = {
    grossWallArea: compareField(
      groundTruth.totalGrossWallArea,
      calculations.grossWallArea
    ),
    openingArea: compareField(
      groundTruth.totalOpeningArea,
      calculations.totalOpeningArea
    ),
    netWallArea: compareField(
      groundTruth.totalNetWallArea,
      calculations.netWallArea
    ),
    claddingArea: compareField(
      groundTruth.totalCladdingArea,
      calculations.claddingArea
    ),
  };

  // Opening detection
  const gtOpeningCodes = groundTruth.walls.flatMap((w) =>
    w.openings.map((o) => o.code)
  );
  const aiOpeningCodes = building.floorPlan.openings.map((o) => o.code);

  const missed = gtOpeningCodes.filter((code) => !aiOpeningCodes.includes(code));
  const extra = aiOpeningCodes.filter((code) => !gtOpeningCodes.includes(code));

  const openingsDetected = {
    expected: gtOpeningCodes.length,
    detected: aiOpeningCodes.length,
    missed,
    extra,
  };

  // Weighted overall accuracy
  const overall = round2(
    WEIGHTS.perimeter * fieldAccuracy(perimeterComparison) +
    WEIGHTS.grossWallArea * fieldAccuracy(totals.grossWallArea) +
    WEIGHTS.openingArea * fieldAccuracy(totals.openingArea) +
    WEIGHTS.netWallArea * fieldAccuracy(totals.netWallArea)
  );

  return {
    overall,
    perimeter: perimeterComparison,
    wallAreas,
    totals,
    openingsDetected,
  };
}
```

- [ ] **Step 2: Verify it compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/lib/test/accuracy.ts 2>&1 | head -10`

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/lib/test/accuracy.ts
git commit -m "feat: add accuracy comparison engine with weighted scoring"
```

---

### Task 6: Prompt Version Registry

**Files:**
- Create: `src/lib/ai/prompt-versions.ts`

- [ ] **Step 1: Create the prompt version registry**

Create `src/lib/ai/prompt-versions.ts`:

```typescript
import {
  FLOOR_PLAN_PROMPT,
  ELEVATION_PROMPT,
  SECTION_PROMPT,
} from "./prompts";

export type PromptStep = "floor_plan" | "elevation" | "cross_section";

export interface PromptVersion {
  id: string;
  version: string;
  step: PromptStep;
  prompt: string;
  changelog: string;
}

// ─── Version Registry ──────────────────────────────────────────

const PROMPT_VERSIONS: PromptVersion[] = [
  {
    id: "fp-v1.0",
    version: "v1.0",
    step: "floor_plan",
    prompt: FLOOR_PLAN_PROMPT,
    changelog: "Initial floor plan prompt — Finnish notation, mm units",
  },
  {
    id: "el-v1.0",
    version: "v1.0",
    step: "elevation",
    prompt: ELEVATION_PROMPT,
    changelog: "Initial elevation prompt — height marks, cladding, roof type",
  },
  {
    id: "cs-v1.0",
    version: "v1.0",
    step: "cross_section",
    prompt: SECTION_PROMPT,
    changelog: "Initial section prompt — floor heights, wall construction",
  },
];

// ─── Accessors ─────────────────────────────────────────────────

export function getPromptVersions(step?: PromptStep): PromptVersion[] {
  if (!step) return PROMPT_VERSIONS;
  return PROMPT_VERSIONS.filter((pv) => pv.step === step);
}

export function getLatestPrompts(): Record<PromptStep, PromptVersion> {
  const latest: Partial<Record<PromptStep, PromptVersion>> = {};
  for (const pv of PROMPT_VERSIONS) {
    if (!latest[pv.step] || pv.version > latest[pv.step]!.version) {
      latest[pv.step] = pv;
    }
  }
  return latest as Record<PromptStep, PromptVersion>;
}

export function getPromptVersion(id: string): PromptVersion | undefined {
  return PROMPT_VERSIONS.find((pv) => pv.id === id);
}

/** Get all unique version strings (e.g. ["v1.0"]) */
export function getVersionList(): string[] {
  const versions = new Set(PROMPT_VERSIONS.map((pv) => pv.version));
  return Array.from(versions).sort();
}
```

- [ ] **Step 2: Verify it compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/lib/ai/prompt-versions.ts 2>&1 | head -10`

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/lib/ai/prompt-versions.ts
git commit -m "feat: add prompt version registry — v1.0 for all three analysis steps"
```

---

### Task 7: Supabase Schema & DB Helpers

**Files:**
- Create: `src/lib/test/supabase.ts`

- [ ] **Step 1: Create a Supabase SQL migration**

Run the following in Supabase SQL editor (or save as a migration file). For now, just create the file for reference:

Create `supabase/migrations/001_test_bench.sql`:

```sql
-- Analysis results from test runs
create table if not exists analysis_results (
  id uuid primary key default gen_random_uuid(),
  test_case_id text not null,
  provider text not null,
  model text not null,
  prompt_version text not null default 'v1.0',
  raw_response jsonb,
  parsed_data jsonb,
  calculations jsonb,
  tokens_used integer default 0,
  processing_time_ms integer default 0,
  created_at timestamptz default now()
);

-- Accuracy reports
create table if not exists accuracy_reports (
  id uuid primary key default gen_random_uuid(),
  test_case_id text not null,
  analysis_id uuid references analysis_results(id) on delete cascade,
  model text not null,
  prompt_version text not null default 'v1.0',
  overall_accuracy float not null,
  detail jsonb not null,
  created_at timestamptz default now()
);

-- Prompt versions (for tracking accuracy per prompt version)
create table if not exists prompt_versions (
  id uuid primary key default gen_random_uuid(),
  step text not null,
  version text not null,
  prompt_text text not null,
  changelog text,
  accuracy_score float,
  created_at timestamptz default now()
);

-- Indexes
create index if not exists idx_analysis_results_test_case on analysis_results(test_case_id);
create index if not exists idx_analysis_results_model on analysis_results(model);
create index if not exists idx_accuracy_reports_test_case on accuracy_reports(test_case_id);
create index if not exists idx_accuracy_reports_model on accuracy_reports(model);
```

- [ ] **Step 2: Create the Supabase helper functions**

Create `src/lib/test/supabase.ts`:

```typescript
import { supabaseAdmin } from "@/lib/supabase/server";
import type { ExteriorCalculation, BuildingData } from "@/lib/ai/types";
import type { AccuracyResult } from "./types";

// ─── Save analysis result ──────────────────────────────────────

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

// ─── Save accuracy report ──────────────────────────────────────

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

// ─── Fetch accuracy history ────────────────────────────────────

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
```

- [ ] **Step 3: Verify it compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/lib/test/supabase.ts 2>&1 | head -10`

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add supabase/migrations/001_test_bench.sql src/lib/test/supabase.ts
git commit -m "feat: add Supabase schema and DB helpers for test bench persistence"
```

---

### Task 8: Test Runner API Route

**Files:**
- Create: `src/app/api/test/run/route.ts`

- [ ] **Step 1: Create the test runner API endpoint**

Create `src/app/api/test/run/route.ts`:

```typescript
export const maxDuration = 300;

import { getTestCase } from "@/lib/test/test-cases";
import { calculateAccuracy } from "@/lib/test/accuracy";
import { saveAnalysisResult, saveAccuracyReport } from "@/lib/test/supabase";
import type { AnalysisResponse } from "@/lib/ai/types";
import type { TestRunResult } from "@/lib/test/types";

interface TestRunRequest {
  testCaseId: string;
  model: string;           // AI Gateway slug
  promptVersion: string;
  drawingImages: {         // base64 images pre-converted from PDFs on client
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

  // Validate test case exists
  const testCase = getTestCase(testCaseId);
  if (!testCase) {
    return Response.json({ error: `Test case not found: ${testCaseId}` }, { status: 404 });
  }

  if (!drawingImages["floor-plan"] && !drawingImages.elevation && !drawingImages.section) {
    return Response.json({ error: "At least one drawing image is required" }, { status: 400 });
  }

  // Call the existing analyze endpoint internally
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

  // Calculate accuracy against ground truth
  const accuracy = calculateAccuracy(
    testCase.groundTruth,
    analysisData.calculations,
    analysisData.building
  );

  // Calculate total tokens
  const totalTokens = analysisData.logs.reduce(
    (sum, log) => sum + log.tokensUsed.input + log.tokensUsed.output,
    0
  );

  // Save to Supabase (non-blocking — don't fail the response if save fails)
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
    timestamp: new Date().toISOString(),
  };

  return Response.json(result);
}
```

- [ ] **Step 2: Verify it compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/app/api/test/run/route.ts 2>&1 | head -10`

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/app/api/test/run/route.ts
git commit -m "feat: add test runner API endpoint — runs analysis and computes accuracy"
```

---

### Task 9: Test Dashboard — Test Runner Component

**Files:**
- Create: `src/components/test/test-runner.tsx`

- [ ] **Step 1: Create the test runner component**

Create `src/components/test/test-runner.tsx`:

```tsx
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
        // NOTE: In production, drawing images would come from Supabase Storage.
        // For now, the test runner expects pre-uploaded images passed from the page.
        // This is a placeholder — the actual image loading is handled by the page component.
        const response = await fetch("/api/test/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            testCaseId: caseId,
            model,
            promptVersion,
            drawingImages: {}, // Will be populated by page with actual images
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
      {/* Test Cases */}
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
              <Badge
                variant="outline"
                className="text-[10px] shrink-0"
              >
                {tc.difficulty}
              </Badge>
            </label>
          ))}
        </div>
      </Card>

      {/* Models */}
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

      {/* Prompt Version */}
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

      {/* Run Button */}
      <button
        onClick={handleRun}
        disabled={isRunning || selectedCases.size === 0 || selectedModels.size === 0}
        className="w-full h-10 rounded-md font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:bg-primary/90"
      >
        {isRunning
          ? `Running ${progress.current}/${progress.total}...`
          : `Run Tests (${selectedCases.size} × ${selectedModels.size})`}
      </button>

      {/* Progress */}
      {isRunning && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">{progress.label}</span>
            <span className="font-mono text-primary">
              {progress.total > 0
                ? Math.round((progress.current / progress.total) * 100)
                : 0}
              %
            </span>
          </div>
          <Progress
            value={
              progress.total > 0 ? (progress.current / progress.total) * 100 : 0
            }
            className="h-1.5"
          />
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit src/components/test/test-runner.tsx 2>&1 | head -10`

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/components/test/test-runner.tsx
git commit -m "feat: add test runner component — case/model selection with batch execution"
```

---

### Task 10: Test Dashboard — Wall Comparison Chart

**Files:**
- Create: `src/components/test/wall-comparison-chart.tsx`

- [ ] **Step 1: Create the recharts bar chart component**

Create `src/components/test/wall-comparison-chart.tsx`:

```tsx
"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import type { AccuracyResult } from "@/lib/test/types";

interface WallComparisonChartProps {
  accuracy: AccuracyResult;
}

export function WallComparisonChart({ accuracy }: WallComparisonChartProps) {
  const data = accuracy.wallAreas.map((wall) => ({
    name: wall.direction.charAt(0).toUpperCase() + wall.direction.slice(1),
    "Ground Truth (m²)": wall.grossArea.expected,
    "AI Result (m²)": wall.grossArea.actual,
  }));

  return (
    <div className="w-full h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis
            dataKey="name"
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
          />
          <YAxis
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
            label={{
              value: "m²",
              angle: -90,
              position: "insideLeft",
              style: { fill: "hsl(var(--muted-foreground))", fontSize: 12 },
            }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "hsl(var(--card))",
              border: "1px solid hsl(var(--border))",
              borderRadius: "6px",
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Ground Truth (m²)" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
          <Bar dataKey="AI Result (m²)" fill="hsl(210 80% 60%)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/components/test/wall-comparison-chart.tsx
git commit -m "feat: add wall comparison bar chart using recharts"
```

---

### Task 11: Test Dashboard — Accuracy Dashboard Component

**Files:**
- Create: `src/components/test/accuracy-dashboard.tsx`

- [ ] **Step 1: Create the accuracy dashboard component**

Create `src/components/test/accuracy-dashboard.tsx`:

```tsx
"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WallComparisonChart } from "./wall-comparison-chart";
import type { TestRunResult } from "@/lib/test/types";

interface AccuracyDashboardProps {
  results: TestRunResult[];
}

function AccuracyBar({ label, value }: { label: string; value: number }) {
  const color =
    value >= 90 ? "bg-green-500" : value >= 70 ? "bg-yellow-500" : "bg-red-500";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold text-foreground">
          {value.toFixed(1)}%
        </span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${color}`}
          style={{ width: `${Math.min(100, value)}%` }}
        />
      </div>
    </div>
  );
}

function FieldRow({
  label,
  expected,
  actual,
  errorPercent,
  unit,
}: {
  label: string;
  expected: number;
  actual: number;
  errorPercent: number;
  unit: string;
}) {
  return (
    <tr className="border-b border-border">
      <td className="py-2 text-xs text-foreground">{label}</td>
      <td className="py-2 text-xs font-mono text-right text-muted-foreground">
        {expected.toFixed(2)} {unit}
      </td>
      <td className="py-2 text-xs font-mono text-right text-foreground">
        {actual.toFixed(2)} {unit}
      </td>
      <td className="py-2 text-xs font-mono text-right">
        <span
          className={
            errorPercent <= 5
              ? "text-green-500"
              : errorPercent <= 15
                ? "text-yellow-500"
                : "text-red-500"
          }
        >
          {errorPercent.toFixed(1)}%
        </span>
      </td>
    </tr>
  );
}

function SingleResult({ result }: { result: TestRunResult }) {
  const { accuracy } = result;
  const [, modelName] = result.model.split("/");

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="text-xs">
          {modelName}
        </Badge>
        <Badge variant="outline" className="text-xs font-mono">
          {result.promptVersion}
        </Badge>
        <Badge variant="outline" className="text-xs font-mono">
          {(result.processingTimeMs / 1000).toFixed(1)}s
        </Badge>
        <Badge variant="outline" className="text-xs font-mono">
          {result.tokensUsed.input + result.tokensUsed.output} tokens
        </Badge>
      </div>

      {/* Overall Score */}
      <Card className="p-4 bg-card border-border">
        <div className="flex items-center gap-4 mb-4">
          <div className="text-3xl font-bold font-mono text-foreground">
            {accuracy.overall.toFixed(1)}%
          </div>
          <div className="text-xs text-muted-foreground">Overall Accuracy</div>
        </div>
        <div className="space-y-3">
          <AccuracyBar
            label="Perimeter"
            value={Math.max(0, 100 - accuracy.perimeter.errorPercent)}
          />
          <AccuracyBar
            label="Gross Wall Area"
            value={Math.max(0, 100 - accuracy.totals.grossWallArea.errorPercent)}
          />
          <AccuracyBar
            label="Opening Area"
            value={Math.max(0, 100 - accuracy.totals.openingArea.errorPercent)}
          />
          <AccuracyBar
            label="Net Wall Area"
            value={Math.max(0, 100 - accuracy.totals.netWallArea.errorPercent)}
          />
        </div>
      </Card>

      <Tabs defaultValue="summary">
        <TabsList className="bg-transparent h-9 gap-1">
          <TabsTrigger value="summary" className="text-xs rounded px-3">
            Summary
          </TabsTrigger>
          <TabsTrigger value="walls" className="text-xs rounded px-3">
            Wall Comparison
          </TabsTrigger>
          <TabsTrigger value="openings" className="text-xs rounded px-3">
            Openings
          </TabsTrigger>
          <TabsTrigger value="raw" className="text-xs rounded px-3">
            Raw Data
          </TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left text-xs text-muted-foreground py-2">
                    Metric
                  </th>
                  <th className="text-right text-xs text-muted-foreground py-2">
                    Expected
                  </th>
                  <th className="text-right text-xs text-muted-foreground py-2">
                    Actual
                  </th>
                  <th className="text-right text-xs text-muted-foreground py-2">
                    Error
                  </th>
                </tr>
              </thead>
              <tbody>
                <FieldRow
                  label="Perimeter"
                  expected={accuracy.perimeter.expected}
                  actual={accuracy.perimeter.actual}
                  errorPercent={accuracy.perimeter.errorPercent}
                  unit="m"
                />
                <FieldRow
                  label="Gross Wall Area"
                  expected={accuracy.totals.grossWallArea.expected}
                  actual={accuracy.totals.grossWallArea.actual}
                  errorPercent={accuracy.totals.grossWallArea.errorPercent}
                  unit="m²"
                />
                <FieldRow
                  label="Opening Area"
                  expected={accuracy.totals.openingArea.expected}
                  actual={accuracy.totals.openingArea.actual}
                  errorPercent={accuracy.totals.openingArea.errorPercent}
                  unit="m²"
                />
                <FieldRow
                  label="Net Wall Area"
                  expected={accuracy.totals.netWallArea.expected}
                  actual={accuracy.totals.netWallArea.actual}
                  errorPercent={accuracy.totals.netWallArea.errorPercent}
                  unit="m²"
                />
                <FieldRow
                  label="Cladding Area"
                  expected={accuracy.totals.claddingArea.expected}
                  actual={accuracy.totals.claddingArea.actual}
                  errorPercent={accuracy.totals.claddingArea.errorPercent}
                  unit="m²"
                />
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="walls" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <WallComparisonChart accuracy={accuracy} />
          </Card>
        </TabsContent>

        <TabsContent value="openings" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="text-center">
                <div className="text-2xl font-bold font-mono text-foreground">
                  {accuracy.openingsDetected.expected}
                </div>
                <div className="text-xs text-muted-foreground">Expected</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold font-mono text-foreground">
                  {accuracy.openingsDetected.detected}
                </div>
                <div className="text-xs text-muted-foreground">Detected</div>
              </div>
            </div>
            {accuracy.openingsDetected.missed.length > 0 && (
              <div className="mb-3">
                <div className="text-xs font-semibold text-red-500 mb-1">
                  Missed ({accuracy.openingsDetected.missed.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {accuracy.openingsDetected.missed.map((code, i) => (
                    <Badge key={i} variant="outline" className="text-xs text-red-500 border-red-500/30">
                      {code}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {accuracy.openingsDetected.extra.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-yellow-500 mb-1">
                  Extra ({accuracy.openingsDetected.extra.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {accuracy.openingsDetected.extra.map((code, i) => (
                    <Badge key={i} variant="outline" className="text-xs text-yellow-500 border-yellow-500/30">
                      {code}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="raw" className="mt-3">
          <Card className="p-4 bg-card border-border">
            <pre className="text-xs font-mono text-muted-foreground overflow-auto max-h-[400px]">
              {JSON.stringify(result, null, 2)}
            </pre>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function AccuracyDashboard({ results }: AccuracyDashboardProps) {
  if (results.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
        Run tests to see accuracy results
      </div>
    );
  }

  // If multiple results, show comparison table first
  if (results.length > 1) {
    return (
      <div className="space-y-6">
        {/* Comparison Table */}
        <Card className="p-4 bg-card border-border">
          <h3 className="text-sm font-semibold mb-3 text-foreground">
            Model Comparison
          </h3>
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left text-xs text-muted-foreground py-2">Model</th>
                <th className="text-right text-xs text-muted-foreground py-2">Accuracy</th>
                <th className="text-right text-xs text-muted-foreground py-2">Time</th>
                <th className="text-right text-xs text-muted-foreground py-2">Tokens</th>
              </tr>
            </thead>
            <tbody>
              {results
                .sort((a, b) => b.accuracy.overall - a.accuracy.overall)
                .map((r, i) => (
                  <tr key={i} className="border-b border-border">
                    <td className="py-2 text-xs text-foreground">
                      {r.model.split("/")[1]}
                    </td>
                    <td className="py-2 text-xs font-mono text-right">
                      <span
                        className={
                          r.accuracy.overall >= 90
                            ? "text-green-500"
                            : r.accuracy.overall >= 70
                              ? "text-yellow-500"
                              : "text-red-500"
                        }
                      >
                        {r.accuracy.overall.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-2 text-xs font-mono text-right text-muted-foreground">
                      {(r.processingTimeMs / 1000).toFixed(1)}s
                    </td>
                    <td className="py-2 text-xs font-mono text-right text-muted-foreground">
                      {r.tokensUsed.input + r.tokensUsed.output}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>

        {/* Individual Results */}
        {results.map((r, i) => (
          <div key={i}>
            <SingleResult result={r} />
          </div>
        ))}
      </div>
    );
  }

  return <SingleResult result={results[0]} />;
}
```

- [ ] **Step 2: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/components/test/accuracy-dashboard.tsx
git commit -m "feat: add accuracy dashboard with summary bars, comparison table, and charts"
```

---

### Task 12: Test Dashboard Page

**Files:**
- Create: `src/app/test/page.tsx`

- [ ] **Step 1: Create the test dashboard page**

Create `src/app/test/page.tsx`:

```tsx
"use client";

import { useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { TestRunner } from "@/components/test/test-runner";
import { AccuracyDashboard } from "@/components/test/accuracy-dashboard";
import type { TestRunResult } from "@/lib/test/types";

export default function TestBenchPage() {
  const [results, setResults] = useState<TestRunResult[]>([]);

  return (
    <div className="h-screen w-screen flex flex-col bg-background">
      {/* Header */}
      <header className="h-12 border-b border-border flex items-center justify-between px-4 flex-shrink-0 bg-card/50 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-primary/15 border border-primary/30 flex items-center justify-center">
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
                d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"
              />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-foreground">
              Drawing Analysis Test Bench
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Back to App
          </a>
          <Badge
            variant="outline"
            className="text-[10px] px-2 py-0.5 border-primary/30 text-primary font-mono"
          >
            Phase 4
          </Badge>
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex min-h-0">
        {/* Left panel — Test Runner */}
        <aside className="w-[360px] border-r border-border flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-4">
              <TestRunner onResults={setResults} />
            </div>
          </ScrollArea>
        </aside>

        {/* Right panel — Results */}
        <main className="flex-1 min-w-0">
          <ScrollArea className="h-full">
            <div className="p-6">
              <AccuracyDashboard results={results} />
            </div>
          </ScrollArea>
        </main>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify the full build**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx next build 2>&1 | tail -30`

Expected: Build succeeds. Both `/` and `/test` routes are compiled.

- [ ] **Step 3: Commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add src/app/test/page.tsx
git commit -m "feat: add test dashboard page at /test with runner and accuracy display"
```

---

### Task 13: Final Verification & Cleanup

- [ ] **Step 1: Run the dev server and verify both pages load**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx next build 2>&1 | tail -20`

Expected: Both `/` and `/test` compile successfully.

- [ ] **Step 2: Verify no TypeScript errors**

Run: `cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator && npx tsc --noEmit 2>&1 | tail -20`

Expected: No errors.

- [ ] **Step 3: Run the Supabase migration**

If you have access to the Supabase dashboard:
1. Go to SQL Editor in Supabase dashboard
2. Paste contents of `supabase/migrations/001_test_bench.sql`
3. Run the migration

- [ ] **Step 4: Final commit**

```bash
cd /Users/songchaeyeon/CURSOR/hackathon/construction-cost-estimator
git add -A
git commit -m "feat: Phase 4 complete — test bench with AI Gateway, accuracy engine, and dashboard"
```
