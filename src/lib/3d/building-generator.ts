import type { BuildingData } from "@/lib/ai/types";
import type { Building3DModel, Wall3D, Roof3D, Foundation3D, Opening3D, Direction } from "./types";
import { normalizeDirection, WALL_THICKNESS, EAVE_OVERHANG } from "./materials";

/**
 * Converts BuildingData (AI output in mm) into a Building3DModel (meters, positioned in 3D space).
 *
 * Coordinate system:
 *   X = east-west (east is +X)
 *   Y = up
 *   Z = north-south (south is +Z)
 *
 * Building is centered at origin in XZ, sitting on Y=0.
 */
export function generateBuilding3D(data: BuildingData): Building3DModel {
  const { floorPlan, elevation } = data;

  // Convert mm → m
  const buildingW = floorPlan.buildingWidth / 1000;
  const buildingD = floorPlan.buildingDepth / 1000;

  // Determine wall height from elevation (guard against 0)
  const primaryFace = elevation.faces[0];
  const rawWallHeight = primaryFace
    ? (primaryFace.wallHeight || (primaryFace.eaveHeight - primaryFace.socketHeight)) / 1000
    : 2.7;
  const wallHeight = Math.max(0.5, rawWallHeight);

  const socketHeight = primaryFace ? Math.max(0, primaryFace.socketHeight / 1000) : 0.4;
  const ridgeAboveEave = primaryFace
    ? Math.max(0, (primaryFace.ridgeHeight - primaryFace.eaveHeight) / 1000)
    : 0;

  const wallBase = socketHeight; // walls start above the socket

  // Group openings by normalized direction
  const openingsByDir = groupOpeningsByDirection(data);

  // Build walls for a rectangular building
  const walls = buildRectangularWalls(
    buildingW,
    buildingD,
    wallHeight,
    wallBase,
    openingsByDir,
    floorPlan.wallSegments
  );

  // Build roof
  const roof = buildRoof(
    elevation.roofType,
    buildingW,
    buildingD,
    ridgeAboveEave,
    elevation.roofSlope,
    wallBase + wallHeight
  );

  // Build foundation
  const foundation: Foundation3D | null =
    socketHeight > 0
      ? { width: buildingW, depth: buildingD, height: socketHeight }
      : null;

  const totalHeight = wallBase + wallHeight + (ridgeAboveEave > 0 ? ridgeAboveEave : 0);

  return {
    walls,
    roof,
    foundation,
    dimensions: {
      width: buildingW,
      depth: buildingD,
      totalHeight,
    },
  };
}

/** Group AI openings by normalized wall direction */
function groupOpeningsByDirection(data: BuildingData) {
  const map = new Map<Direction, Opening3D[]>();

  for (const op of data.floorPlan.openings) {
    const dir = normalizeDirection(op.wallDirection);
    if (!map.has(dir)) map.set(dir, []);

    const w = op.width / 1000;
    const h = op.height / 1000;
    const sillHeight = op.type === "door" ? 0 : 0.9; // windows at ~900mm sill

    map.get(dir)!.push({
      type: op.type,
      code: op.code,
      x: 0, // placeholder — distributed later
      y: sillHeight,
      width: w,
      height: h,
    });
  }

  return map;
}

/** Distribute openings evenly along a wall */
function distributeOpenings(
  openings: Opening3D[],
  wallWidth: number
): Opening3D[] {
  if (openings.length === 0) return [];

  const totalOpWidth = openings.reduce((s, o) => s + o.width, 0);
  const margin = 0.5; // min distance from wall edge
  const availableWidth = wallWidth - 2 * margin;

  if (totalOpWidth >= availableWidth) {
    // Openings are wider than wall — compress spacing, clamp to fit
    const clampedOpenings = openings.map((op) => ({
      ...op,
      width: Math.min(op.width, availableWidth / openings.length - 0.05),
    }));
    const clampedTotal = clampedOpenings.reduce((s, o) => s + o.width, 0);
    const gap = Math.max(0.1, (availableWidth - clampedTotal) / (clampedOpenings.length + 1));
    let x = margin + gap;
    return clampedOpenings.map((op) => {
      const positioned = { ...op, x };
      x += op.width + gap;
      return positioned;
    });
  }

  // Even spacing — x stores left edge position (from wall left edge)
  const gap = (availableWidth - totalOpWidth) / (openings.length + 1);
  let x = margin + gap;
  return openings.map((op) => {
    const positioned = { ...op, x };
    x += op.width + gap;
    return positioned;
  });
}

/** Build 4 walls for a rectangular building */
function buildRectangularWalls(
  width: number,
  depth: number,
  wallHeight: number,
  wallBase: number,
  openingsByDir: Map<Direction, Opening3D[]>,
  wallSegments: { direction: string; length: number }[]
): Wall3D[] {
  // Determine wall lengths from segments or fallback to building dimensions
  const segmentMap = new Map<Direction, number>();
  for (const seg of wallSegments) {
    const dir = normalizeDirection(seg.direction);
    segmentMap.set(dir, seg.length / 1000);
  }

  const walls: {
    dir: Direction;
    length: number;
    pos: [number, number, number];
    rotY: number;
  }[] = [
    {
      dir: "south",
      length: segmentMap.get("south") || width,
      pos: [0, wallBase + wallHeight / 2, depth / 2],
      rotY: 0,
    },
    {
      dir: "north",
      length: segmentMap.get("north") || width,
      pos: [0, wallBase + wallHeight / 2, -depth / 2],
      rotY: Math.PI,
    },
    {
      dir: "east",
      length: segmentMap.get("east") || depth,
      pos: [width / 2, wallBase + wallHeight / 2, 0],
      rotY: -Math.PI / 2,
    },
    {
      dir: "west",
      length: segmentMap.get("west") || depth,
      pos: [-width / 2, wallBase + wallHeight / 2, 0],
      rotY: Math.PI / 2,
    },
  ];

  return walls.map((w, i) => {
    const rawOpenings = openingsByDir.get(w.dir) || [];
    const distributed = distributeOpenings(rawOpenings, w.length);
    const grossArea = w.length * wallHeight;
    const openingArea = distributed.reduce((s, o) => s + o.width * o.height, 0);

    return {
      id: `wall-${w.dir}-${i}`,
      direction: w.dir,
      position: w.pos,
      rotationY: w.rotY,
      width: w.length,
      height: wallHeight,
      thickness: WALL_THICKNESS,
      openings: distributed,
      grossArea: round2(grossArea),
      openingArea: round2(openingArea),
      netArea: round2(Math.max(0, grossArea - openingArea)),
    };
  });
}

function buildRoof(
  type: "gable" | "hip" | "flat" | "shed",
  width: number,
  depth: number,
  ridgeHeight: number,
  slope: number,
  eaveY: number
): Roof3D | null {
  if (ridgeHeight <= 0 && type !== "flat") return null;

  return {
    type,
    width,
    depth,
    ridgeHeight: type === "flat" ? 0.15 : ridgeHeight,
    eaveOverhang: EAVE_OVERHANG,
    slope,
    eaveY,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
