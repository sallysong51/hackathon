// ─── 3D Model Types ────────────────────────────────────────────

export type Direction = "north" | "south" | "east" | "west";

export interface Opening3D {
  type: "window" | "door";
  code: string;
  /** Left edge position from left edge of wall (m) */
  x: number;
  /** Vertical offset from bottom of wall (m) */
  y: number;
  width: number; // m
  height: number; // m
}

export interface Wall3D {
  id: string;
  direction: Direction;
  /** World position of the wall center */
  position: [number, number, number];
  /** Y-axis rotation in radians */
  rotationY: number;
  /** Wall length along its face (m) */
  width: number;
  /** Wall height (m) */
  height: number;
  /** Visual wall thickness (m) */
  thickness: number;
  openings: Opening3D[];
  grossArea: number; // m2
  openingArea: number; // m2
  netArea: number; // m2
}

export interface Roof3D {
  type: "gable" | "hip" | "flat" | "shed";
  /** Building width at eave level (m) */
  width: number;
  /** Building depth at eave level (m) */
  depth: number;
  /** Ridge height above eave (m) */
  ridgeHeight: number;
  /** Eave overhang distance (m) */
  eaveOverhang: number;
  /** Roof slope in degrees */
  slope: number;
  /** Y position of eave level (m) */
  eaveY: number;
}

export interface Foundation3D {
  width: number; // m
  depth: number; // m
  height: number; // socket height (m)
}

export interface Building3DModel {
  walls: Wall3D[];
  roof: Roof3D | null;
  foundation: Foundation3D | null;
  /** Overall bounding dimensions (m) */
  dimensions: {
    width: number;
    depth: number;
    totalHeight: number;
  };
}
