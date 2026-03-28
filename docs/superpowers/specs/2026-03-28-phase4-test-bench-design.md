# Phase 4: Test Bench & Accuracy Validation

**Date:** 2026-03-28
**Status:** Approved

## Overview

Build a test bench to validate AI drawing analysis accuracy against manually-verified ground truth data. Migrate from direct Anthropic SDK to AI Gateway for multi-model testing. Persist results in Supabase.

## Architecture

```
/app/test/page.tsx  (Test Dashboard)
  ├── Test case list (TS constants)  ←  lib/test/test-cases.ts
  ├── Test runner                    →  /api/analyze (existing, migrated to AI Gateway)
  ├── Accuracy dashboard             ←  lib/test/accuracy.ts
  └── Prompt version selector        ←  lib/ai/prompt-versions.ts

Storage:
  ├── Supabase Storage: drawings/{test_case_id}/{file_type}.pdf
  ├── Supabase DB: analysis_results, accuracy_reports, prompt_versions
  └── TypeScript constants: test cases + ground truths
```

## 1. AI Gateway Migration

### What changes
- Remove `@ai-sdk/anthropic` dependency
- Remove dual API key fallback logic in `/api/analyze/route.ts`
- Use plain `"provider/model"` strings that route through AI Gateway automatically
- No provider-specific imports needed

### Model options
| Display Name | Gateway Slug |
|---|---|
| Claude Sonnet 4.6 | `anthropic/claude-sonnet-4.6` |
| Claude Haiku 4.5 | `anthropic/claude-haiku-4.5` |
| GPT-5.4 | `openai/gpt-5.4` |
| Gemini 3 Flash | `google/gemini-3-flash` |

### Auth
- Primary: OIDC via `vercel env pull` (auto-provisions `VERCEL_OIDC_TOKEN`)
- Fallback: `AI_GATEWAY_API_KEY` env var for local dev without Vercel link

### Code pattern
```ts
import { generateText, Output } from 'ai'

const result = await generateText({
  model: 'anthropic/claude-sonnet-4.6', // plain string → AI Gateway
  messages: [{ role: 'user', content: [...] }],
  output: Output.object({ schema: floorPlanResultSchema }),
})
```

## 2. Test Cases & Ground Truth

### Structure
```ts
interface TestCase {
  id: string
  name: string
  description: string
  difficulty: 'easy' | 'hard'
  files: {
    floorPlan: string   // Supabase Storage path
    elevation: string
    crossSection: string
  }
  groundTruth: GroundTruth
}

interface GroundTruth {
  buildingWidth: number   // mm
  buildingDepth: number   // mm
  perimeter: number       // mm

  groundLevel: number         // mm (e.g. -400)
  socketTopLevel: number      // mm (e.g. 0)
  eaveHeight: number          // mm
  ridgeHeight: number         // mm
  floorToFloor: number        // mm

  wallThickness: number       // mm
  claddingSpec: string

  walls: {
    direction: string
    length: number          // mm
    grossArea: number       // m²
    openingArea: number     // m²
    netArea: number         // m²
    openings: { code: string; width: number; height: number }[]
  }[]

  totalGrossWallArea: number    // m²
  totalOpeningArea: number      // m²
  totalNetWallArea: number      // m²
  totalCladdingArea: number     // m² (with waste factor)
}
```

### Initial test case
- "Easy house" (twin vacation house) with dimensions from the spec
- Ground truth values hardcoded as TypeScript constants
- PDFs uploaded to Supabase Storage `drawings/easy-house/`

## 3. Accuracy Engine

### File: `lib/test/accuracy.ts`

### Comparison logic
- Per-field: `|expected - actual| / expected * 100` → error percentage
- Per-wall: compare gross area, opening area, net area
- Opening detection: count matched/missed/extra by opening code

### Weighted overall score
| Component | Weight |
|---|---|
| Perimeter | 20% |
| Gross wall area | 25% |
| Opening area | 25% |
| Net wall area | 30% |

### Output type
```ts
interface AccuracyResult {
  overall: number  // 0-100

  perimeter: { expected: number; actual: number; errorPercent: number }

  wallAreas: {
    direction: string
    grossArea: { expected: number; actual: number; errorPercent: number }
    openingArea: { expected: number; actual: number; errorPercent: number }
    netArea: { expected: number; actual: number; errorPercent: number }
  }[]

  totals: {
    grossWallArea: { expected: number; actual: number; errorPercent: number }
    openingArea: { expected: number; actual: number; errorPercent: number }
    netWallArea: { expected: number; actual: number; errorPercent: number }
    claddingArea: { expected: number; actual: number; errorPercent: number }
  }

  openingsDetected: {
    expected: number
    detected: number
    missed: string[]
    extra: string[]
  }
}
```

## 4. Test Dashboard UI

### Route: `/app/test/page.tsx`

### Layout
- Left panel (40%):
  - Test case list with checkboxes
  - Model multi-select (Claude Sonnet, Haiku, GPT-5.4, Gemini 3 Flash)
  - Prompt version dropdown
  - "Run Tests" button with progress bar
- Right panel (60%), tabbed:
  - **Summary** — Overall accuracy bars per model, comparison table
  - **Wall Comparison** — Recharts bar chart (ground truth vs AI per wall)
  - **Openings** — Matched/missed/extra opening codes
  - **Raw Data** — JSON diff of ground truth vs parsed result

### Behavior
1. User checks test cases + selects models
2. "Run Tests" iterates each (test_case, model) combo
3. Each combo: calls `/api/analyze` → gets `ExteriorCalculation` → compares with ground truth
4. Results saved to Supabase, displayed in dashboard

## 5. Prompt Versioning

### Structure
```ts
interface PromptVersion {
  id: string
  version: string       // "v1.0", "v1.1"
  step: 'floor_plan' | 'elevation' | 'cross_section'
  prompt: string
  changelog: string
}
```

### Approach
- Current prompts in `prompts.ts` become v1.0
- New file `lib/ai/prompt-versions.ts` holds version registry
- Test dashboard has dropdown to select prompt version
- No inline editor — edit in code, register as new version
- Accuracy score per version stored in Supabase `prompt_versions` table

## 6. Supabase Schema

### Tables

**analysis_results**
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| test_case_id | text | References test case ID from TS constants |
| provider | text | 'anthropic' / 'openai' / 'google' |
| model | text | Gateway slug |
| prompt_version | text | e.g. "v1.0" |
| step | text | 'floor_plan' / 'elevation' / 'cross_section' / 'combined' |
| raw_response | jsonb | |
| parsed_data | jsonb | BuildingData |
| calculations | jsonb | ExteriorCalculation |
| tokens_used | integer | |
| processing_time_ms | integer | |
| created_at | timestamptz | |

**accuracy_reports**
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| test_case_id | text | |
| analysis_id | uuid FK | → analysis_results |
| model | text | For quick queries |
| prompt_version | text | |
| overall_accuracy | float | 0-100 |
| detail | jsonb | Full AccuracyResult |
| created_at | timestamptz | |

**prompt_versions**
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| step | text | |
| version | text | |
| prompt_text | text | |
| changelog | text | |
| accuracy_score | float | Average accuracy across test runs |
| created_at | timestamptz | |

### Storage
- Bucket: `drawings` (public read)
- Path: `{test_case_id}/{file_type}.pdf`

## 7. Scope Exclusions

- No ground truth input form UI (code-only for now)
- No inline prompt editor (edit in code)
- No multi-provider comparison charts beyond simple bars
- No automated regression testing / CI integration
- No user auth on the test page
