# Tech Stack

> Construction Cost Estimator — AI-powered architectural drawing analysis for building perimeter, wall area, and cladding material estimation.

---

## Framework & Runtime

| Technology | Version | Role |
|---|---|---|
| **Next.js** | 14.2.35 | Full-stack React framework (App Router) |
| **React** | 18.x | UI library |
| **TypeScript** | 5.x | Type-safe language |
| **Node.js** | 20.x | Server runtime |

- Uses **App Router** with `src/` directory layout
- `"use client"` for interactive pages, Server Components for layouts
- `next/font` with local **Geist Sans / Geist Mono** fonts
- Dark mode enabled by default (`className="dark"` on `<html>`)

---

## AI / Machine Learning

| Technology | Version | Role |
|---|---|---|
| **Vercel AI SDK** (`ai`) | 6.x | LLM orchestration — `generateText`, `Output.object()`, structured output |
| **Zod** | 4.x | Schema definition for AI structured output |
| **Anthropic Claude** | — | Primary LLM provider (via API keys) |

### AI Architecture

- **3-step pipeline**: Floor Plan analysis → Elevation analysis → Section analysis
- Each step sends an architectural drawing image + prompt to an LLM, receives structured JSON back via `Output.object({ schema })`
- **Agentic mode** (`src/lib/ai/agentic-analyzer.ts`): Multi-step analysis with self-validation, cross-validation checks, sanity checks, and confidence scoring
- **Provider factory** (`src/lib/ai/provider-factory.ts`): Reusable analysis runner with progress callbacks, token tracking, and cost calculation
- **Model comparison**: Supports running multiple models in parallel for accuracy benchmarking
- `maxDuration = 300` on the `/api/analyze` route for long-running AI calls

---

## UI Components & Styling

| Technology | Version | Role |
|---|---|---|
| **shadcn/ui** | 4.x (base-nova style) | Component library (source-code ownership) |
| **Radix UI** | Various | Accessible primitives (Accordion, Tabs, Select, Tooltip, etc.) |
| **Tailwind CSS** | 3.4.x | Utility-first CSS |
| **tailwindcss-animate** | 1.x | Animation utilities |
| **class-variance-authority** | 0.7.x | Variant-based component styling |
| **tailwind-merge** + **clsx** | — | `cn()` utility for class merging |
| **Lucide React** | 1.x | Icon library |

### Installed shadcn/ui components

`accordion`, `badge`, `button`, `card`, `checkbox`, `input`, `label`, `progress`, `scroll-area`, `select`, `separator`, `slider`, `tabs`, `tooltip`

---

## 3D Visualization

| Technology | Version | Role |
|---|---|---|
| **Three.js** | 0.169.x | 3D rendering engine |
| **React Three Fiber** (`@react-three/fiber`) | 8.x | React renderer for Three.js |
| **React Three Drei** (`@react-three/drei`) | 9.x | Helpers and abstractions for R3F |

### 3D Architecture

- **Dynamic import** with `ssr: false` (heavy WebGL bundle, client-only)
- Custom geometry generators in `src/lib/3d/`:
  - `building-generator.ts` — Assembles the full 3D building model
  - `wall-geometry.ts` — Wall meshes with window/door openings
  - `roof-geometry.ts` — Roof mesh generation
  - `foundation-geometry.ts` — Foundation geometry
  - `materials.ts` — Material definitions
  - `types.ts` — `Wall3D`, `Opening3D`, `Direction` types

---

## Data & Charts

| Technology | Version | Role |
|---|---|---|
| **Recharts** | 3.x | Data visualization / charting |

- Used in test accuracy dashboards and wall comparison charts

---

## State Management

| Technology | Version | Role |
|---|---|---|
| **Zustand** | 5.x | Lightweight global state |

- Single store: `src/store/use-building-store.ts`
- Manages uploaded drawings, analysis results, AI logs, agentic steps, building data, and calculations

---

## Backend / Database

| Technology | Version | Role |
|---|---|---|
| **Supabase** (`@supabase/supabase-js`) | 2.x | Postgres database + auth + storage |

- Client: `src/lib/supabase/client.ts` (browser, anon key)
- Server: `src/lib/supabase/server.ts` (service role key)
- Migrations in `supabase/migrations/` (test bench tables, batch test tables)
- Used for storing and querying test results / accuracy benchmarks

---

## PDF Processing

| Technology | Version | Role |
|---|---|---|
| **pdf.js** (`pdfjs-dist`) | 4.x | Client-side PDF → image conversion |

- Renders PDF pages to `<canvas>`, exports as PNG/JPEG data URLs
- Used to convert uploaded architectural drawing PDFs before sending to AI

---

## API Routes

| Route | Purpose |
|---|---|
| `POST /api/analyze` | Main AI analysis endpoint (single + agentic modes) |
| `POST /api/batch-test` | Batch testing across multiple models |
| `POST /api/test/run` | Run individual test cases |
| `POST /api/test/load-files` | Load test fixture files |
| `POST /api/test/e2e` | End-to-end test pipeline |

---

## Dev Tooling

| Technology | Version | Role |
|---|---|---|
| **ESLint** | 8.x | Linting (`eslint-config-next`) |
| **PostCSS** | 8.x | CSS processing (Tailwind) |
| **TypeScript** | 5.x | Type checking (`strict: true`) |

---

## Project Structure

```
src/
├── app/
│   ├── layout.tsx              # Root layout (dark mode, Geist fonts, TooltipProvider)
│   ├── page.tsx                # Main page (client component, tabbed UI)
│   ├── test/page.tsx           # Test/accuracy dashboard
│   └── api/
│       ├── analyze/route.ts    # AI analysis endpoint
│       ├── batch-test/route.ts # Multi-model batch testing
│       └── test/               # Test runner endpoints
├── components/
│   ├── ui/                     # shadcn/ui components
│   ├── upload-section.tsx      # PDF/image upload
│   ├── plan-viewer.tsx         # Drawing viewer
│   ├── building-3d-viewer.tsx  # 3D visualization (dynamic import)
│   ├── calculation-results.tsx # Cost estimation display
│   ├── model-settings.tsx      # AI model configuration
│   ├── manual-input.tsx        # Manual dimension input
│   ├── ai-log-viewer.tsx       # AI response inspector
│   ├── agentic-log-viewer.tsx  # Agentic pipeline viewer
│   └── test/                   # Test dashboard components
├── lib/
│   ├── ai/
│   │   ├── types.ts            # AI types + Zod schemas
│   │   ├── prompts.ts          # LLM prompt templates
│   │   ├── provider-factory.ts # Model-agnostic analysis runner
│   │   ├── agentic-analyzer.ts # Multi-step agentic pipeline
│   │   ├── calculations.ts     # Exterior area calculations
│   │   ├── cost-tracker.ts     # Token cost estimation
│   │   └── prompt-versions.ts  # Prompt versioning
│   ├── 3d/                     # Three.js geometry generators
│   ├── supabase/               # Supabase client/server setup
│   ├── test/                   # Test framework utilities
│   ├── pdf-utils.ts            # PDF → image conversion
│   └── utils.ts                # cn() utility
├── store/
│   └── use-building-store.ts   # Zustand global store
supabase/
└── migrations/                 # Database migrations
```

---

## Environment Variables

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous (public) key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-only) |
| `SUPABASE_DB_PASSWORD` | Database password |
| `ANTHROPIC_API_KEY` | Primary Anthropic API key |
| `ANTHROPIC_API_KEY_2` | Secondary Anthropic API key (load balancing) |
| `ANTHROPIC_API_KEY_3` | Tertiary Anthropic API key (load balancing) |
