import type { BuildingData, ExteriorCalculation, WallBreakdown } from "./types";

export function calculateExterior(building: BuildingData): ExteriorCalculation {
  const { floorPlan, elevation, section } = building;

  // Determine wall height from elevation data (socket top to eave)
  // Use the first face's wallHeight, or derive from eaveHeight - socketHeight
  const primaryFace = elevation.faces[0];
  const wallHeightMm = primaryFace?.wallHeight
    ?? (primaryFace ? primaryFace.eaveHeight - primaryFace.socketHeight : 2700);

  const wallHeightM = wallHeightMm / 1000;
  const numberOfFloors = section.numberOfFloors || 1;

  // Calculate wall breakdown per direction
  const wallBreakdown: WallBreakdown[] = floorPlan.wallSegments.map((wall) => {
    const lengthM = wall.length / 1000;

    // Sum opening areas on this wall
    const wallOpenings = floorPlan.openings.filter(
      (o) => o.wallDirection.toLowerCase() === wall.direction.toLowerCase()
    );
    const openingAreaM2 = wallOpenings.reduce(
      (sum, o) => sum + (o.width / 1000) * (o.height / 1000),
      0
    );

    const grossArea = lengthM * wallHeightM;
    const netArea = Math.max(0, grossArea - openingAreaM2);

    return {
      direction: wall.direction,
      length: lengthM,
      height: wallHeightM,
      grossArea: round2(grossArea),
      openingArea: round2(openingAreaM2),
      netArea: round2(netArea),
    };
  });

  const perimeter = round2(wallBreakdown.reduce((s, w) => s + w.length, 0));
  const grossWallArea = round2(wallBreakdown.reduce((s, w) => s + w.grossArea, 0));
  const totalOpeningArea = round2(wallBreakdown.reduce((s, w) => s + w.openingArea, 0));
  const netWallArea = round2(wallBreakdown.reduce((s, w) => s + w.netArea, 0));

  // Gable triangle area (if gable roof)
  let gableArea = 0;
  if (elevation.roofType === "gable" && primaryFace) {
    const ridgeAboveEave = primaryFace.ridgeHeight - primaryFace.eaveHeight;
    if (ridgeAboveEave > 0) {
      // Gable ends are on the shorter walls. Use actual wall segment lengths
      // from wallBreakdown (east/west) if available, falling back to Math.min.
      const eastWall = wallBreakdown.find((w) => w.direction.toLowerCase() === "east");
      const westWall = wallBreakdown.find((w) => w.direction.toLowerCase() === "west");
      const gableWidthM = eastWall?.length ?? westWall?.length
        ?? (Math.min(floorPlan.buildingWidth, floorPlan.buildingDepth) / 1000);
      const gableHeightM = ridgeAboveEave / 1000;
      // Two triangular gable ends
      gableArea = round2(2 * 0.5 * gableWidthM * gableHeightM);
    }
  }

  // Cladding area = net wall + gable + 10% waste factor
  const claddingArea = round2((netWallArea + gableArea) * 1.1);

  // Parse panel dimensions from cladding string (e.g. "28x170mm" → 28, 170)
  const dimMatch = (elevation.claddingDimensions || "").match(/(\d+)\s*[x×]\s*(\d+)/);
  const panelThickness = dimMatch ? parseInt(dimMatch[1], 10) : 28;
  const panelWidth = dimMatch ? parseInt(dimMatch[2], 10) : 170;
  const panelWidthM = panelWidth / 1000;

  // Linear meters = gross wall area / panel width (no deductions per spec)
  const linearMeters = round2(panelWidthM > 0 ? grossWallArea / panelWidthM : 0);
  const linearMetersWithWaste = round2(linearMeters * 1.075); // ~7.5% waste

  return {
    perimeter,
    grossWallArea,
    totalOpeningArea,
    netWallArea,
    gableArea,
    claddingArea,
    claddingMaterial: {
      type: elevation.claddingType || "Unknown",
      dimensions: elevation.claddingDimensions || "Unknown",
    },
    cladding: {
      material: elevation.claddingType || "Unknown",
      panelWidth,
      panelThickness,
      linearMeters,
      linearMetersWithWaste,
      squareMeters: claddingArea,
    },
    wallBreakdown,
    numberOfFloors,
    floorHeight: wallHeightM,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
