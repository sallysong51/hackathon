import { TEST_FILES } from "./test-cases";
import { EASY_HOUSE_GROUND_TRUTH } from "./ground-truth-easy";

/**
 * Sanitize filename: replace spaces with underscores for storage keys.
 */
export function sanitizeFileName(name: string): string {
  return name.replace(/\s+/g, "_").replace(/[()]/g, "");
}

/**
 * Get the drawing type from a file key.
 */
export function getDrawingType(key: string): "floor-plan" | "elevation" | "section" {
  if (key === "floorPlan") return "floor-plan";
  if (key === "elevation") return "elevation";
  return "section";
}

/**
 * Returns the file configuration for the easy house test case.
 * Used by the load-files API route to read files from disk and
 * convert them to base64 for AI analysis.
 */
export function getEasyHouseConfig() {
  return {
    id: "easy-house",
    name: "Twin Vacation House (Easy)",
    files: TEST_FILES.easy,
    groundTruth: EASY_HOUSE_GROUND_TRUTH,
    officialAnswers: {
      perimeter: 59.43,           // m
      surfaceArea: 238.53,        // m²
      claddingLinearMeters: 1509, // m
      claddingMaterial: "VAAKAULKOVERHOUSPANEELI 28x170 tumma harmaa",
    },
  };
}

/**
 * Returns the file configuration for the hard house test case.
 */
export function getHardHouseConfig() {
  return {
    id: "hard-house",
    name: "Complex House (Hard)",
    files: TEST_FILES.hard,
    // Placeholder ground truth — TBD from Answers.pdf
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
    officialAnswers: null,
  };
}
