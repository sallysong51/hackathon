import type { GroundTruth } from "./types";

/**
 * Ground truth for the "Easy House" — twin vacation house (paritalo).
 *
 * Official answers from Answers.pdf:
 *   Perimeter:      59.43 m
 *   Surface area:   238.53 m²
 *   Cladding:       1509 linear meters (windows/doors NOT deducted)
 *   Material:       VAAKAULKOVERHOUSPANEELI 28x170, tumma harmaa
 *
 * Key insight: perimeter is 59.43m, NOT 54.48m (simple rectangle).
 * This means the kuisti (porch) areas protrude from the main body,
 * creating additional perimeter. AI must detect this non-rectangular shape.
 */
export const EASY_HOUSE_GROUND_TRUTH: GroundTruth = {
  // ── Official answers (primary scoring metrics) ──────────────
  officialPerimeter: 59.43,            // m
  officialSurfaceArea: 238.53,         // m² (openings NOT deducted)
  officialCladdingLinearMeters: 1509,  // m (panel total length, openings NOT deducted)
  officialCladdingPanelWidth: 170,     // mm
  officialCladdingPanelThickness: 28,  // mm

  // ── Building dimensions (from floor plan) ───────────────────
  buildingWidth: 18072,   // mm (1800 + 14472 + 1800)
  buildingDepth: 9168,    // mm
  perimeter: 59430,       // mm (official: 59.43m — non-rectangular due to kuisti)

  // ── Heights (from elevation/section) ────────────────────────
  groundLevel: -400,      // mm (maanpinta -0.400)
  socketTopLevel: 0,      // mm (sokkelin yläpinta 0.000)
  eaveHeight: 4015,       // mm (räystäs +4.015)
  ridgeHeight: 6900,      // mm (harja +6.900)
  floorToFloor: 2655,     // mm (lattia → katto)
  wallThickness: 335,     // mm (US1 total)

  // ── Cladding spec ───────────────────────────────────────────
  claddingSpec: "VAAKAULKOVERHOUSPANEELI 28x170 tumma harmaa",

  // ── Per-wall data (estimated from drawings) ─────────────────
  // NOTE: These are estimates. The official scoring only uses the 3
  // metrics above. Per-wall breakdown is for debugging/diagnostics.
  walls: [
    {
      direction: "east",
      length: 9168,
      grossArea: 50.03,
      openingArea: 5.67,
      netArea: 44.36,
      openings: [
        { code: "UO 10x21", width: 1000, height: 2100 },
        { code: "A-8x21", width: 800, height: 2100 },
        { code: "O 9x21", width: 900, height: 2100 },
      ],
    },
    {
      direction: "west",
      length: 9168,
      grossArea: 50.03,
      openingArea: 5.67,
      netArea: 44.36,
      openings: [
        { code: "UO 10x21", width: 1000, height: 2100 },
        { code: "A-8x21", width: 800, height: 2100 },
        { code: "O 9x21", width: 900, height: 2100 },
      ],
    },
    {
      direction: "south",
      length: 18072,
      grossArea: 72.56,
      openingArea: 13.75,
      netArea: 58.81,
      openings: [
        { code: "A-18x25", width: 1800, height: 2500 },
        { code: "B6-19x25", width: 1900, height: 2500 },
        { code: "UO 10x21", width: 1000, height: 2100 },
        { code: "UO 10x21", width: 1000, height: 2100 },
      ],
    },
    {
      direction: "north",
      length: 18072,
      grossArea: 72.56,
      openingArea: 8.22,
      netArea: 64.34,
      openings: [
        { code: "UO 9x21", width: 900, height: 2100 },
        { code: "UO 9x21", width: 900, height: 2100 },
        { code: "A-8x21 TI", width: 800, height: 2100 },
        { code: "A-8x21 TI", width: 800, height: 2100 },
        { code: "A-15x5 TI", width: 1500, height: 500 },
        { code: "A-15x5 TI", width: 1500, height: 500 },
      ],
    },
  ],

  // ── Totals (estimated, for diagnostic use) ──────────────────
  totalGrossWallArea: 238.53,  // m² (matches official surface area)
  totalOpeningArea: 33.31,     // m²
  totalNetWallArea: 211.87,    // m²
  totalCladdingArea: 233.06,   // m² (netWallArea × 1.10)
};
