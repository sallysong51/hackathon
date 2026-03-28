import * as THREE from "three";
import type { Opening3D } from "./types";

/**
 * Creates a wall geometry with rectangular openings cut out.
 * Uses Three.js Shape + Path holes + ExtrudeGeometry.
 *
 * The geometry is centered at origin, extending:
 *   X: -width/2 to +width/2
 *   Y: 0 to height
 *   Z: -thickness/2 to +thickness/2
 */
export function createWallGeometry(
  width: number,
  height: number,
  thickness: number,
  openings: Opening3D[]
): THREE.ExtrudeGeometry {
  // Create wall outline shape
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.closePath();

  // Cut holes for each opening
  for (const op of openings) {
    const hole = new THREE.Path();
    const left = op.x - width / 2;
    const bottom = op.y;
    hole.moveTo(left, bottom);
    hole.lineTo(left + op.width, bottom);
    hole.lineTo(left + op.width, bottom + op.height);
    hole.lineTo(left, bottom + op.height);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
  });

  // Center along Z axis
  geometry.translate(0, 0, -thickness / 2);

  return geometry;
}

/**
 * Creates a simple flat plane geometry for a wall face (no cutouts).
 * Used as a fallback or for walls without openings.
 */
export function createSimpleWallGeometry(
  width: number,
  height: number,
  thickness: number
): THREE.BoxGeometry {
  return new THREE.BoxGeometry(width, height, thickness);
}
