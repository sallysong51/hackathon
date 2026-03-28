import type { TestCase } from "./types";
import { EASY_HOUSE_GROUND_TRUTH } from "./ground-truth-easy";

// ─── Test drawing file paths (relative to project root) ───────
// Files live in /testfiles/{easy,hard}/ with spaces in some names.

export const TEST_FILES = {
  easy: {
    floorPlan: "testfiles/easy/ARK 02 Pohjakuva 1111 (2).pdf",
    elevation: "testfiles/easy/ARK 03 Julkisivut.pdf",
    crossSection: "testfiles/easy/ARK 04 Leikkaus.pdf",
  },
  hard: {
    floorPlan: "testfiles/hard/ARK 02 Pohjakuva_A_1602.pdf",
    elevation: "testfiles/hard/ARK 03 Julkisivut_A_2609.pdf",
    crossSection: "testfiles/hard/ARK 04 Leikkaus_A_2609.pdf",
  },
} as const;

// ─── Easy House: Twin Vacation House (Paritalo / Lomarakennus) ─

const EASY_HOUSE: TestCase = {
  id: "easy-house",
  name: "Twin Vacation House (Easy)",
  description:
    "Symmetrical twin vacation house (paritalo) with kuisti porches. " +
    "Non-rectangular perimeter (59.43m). Gable roof 1:2 slope.",
  difficulty: "easy",
  files: {
    floorPlan: TEST_FILES.easy.floorPlan,
    elevation: TEST_FILES.easy.elevation,
    crossSection: TEST_FILES.easy.crossSection,
  },
  groundTruth: EASY_HOUSE_GROUND_TRUTH,
};

// ─── Hard House (placeholder — ground truth TBD after Answers.pdf parsing) ─

const HARD_HOUSE: TestCase = {
  id: "hard-house",
  name: "Complex House (Hard)",
  description:
    "More complex residential building with irregular shape. " +
    "Ground truth to be populated from Answers.pdf.",
  difficulty: "hard",
  files: {
    floorPlan: TEST_FILES.hard.floorPlan,
    elevation: TEST_FILES.hard.elevation,
    crossSection: TEST_FILES.hard.crossSection,
  },
  groundTruth: {
    buildingWidth: 0,
    buildingDepth: 0,
    perimeter: 0,
    groundLevel: -400,
    socketTopLevel: 0,
    eaveHeight: 0,
    ridgeHeight: 0,
    floorToFloor: 0,
    wallThickness: 0,
    claddingSpec: "",
    walls: [],
    totalGrossWallArea: 0,
    totalOpeningArea: 0,
    totalNetWallArea: 0,
    totalCladdingArea: 0,
  },
};

// ─── Registry ──────────────────────────────────────────────────

export const TEST_CASES: TestCase[] = [EASY_HOUSE, HARD_HOUSE];

export function getTestCase(id: string): TestCase | undefined {
  return TEST_CASES.find((tc) => tc.id === id);
}
