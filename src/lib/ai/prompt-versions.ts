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

export function getVersionList(): string[] {
  const versions = new Set(PROMPT_VERSIONS.map((pv) => pv.version));
  return Array.from(versions).sort();
}
