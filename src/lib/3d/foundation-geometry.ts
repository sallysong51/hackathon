import * as THREE from "three";

/**
 * Creates a foundation/socket geometry as a hollow box frame.
 * Uses Shape + Holes to create walls without a floor.
 *
 * The geometry sits at y=0, extending upward to y=height (visible plinth/socket).
 * Centered at origin in XZ.
 */
export function createFoundationGeometry(
  width: number,
  depth: number,
  height: number,
  wallThickness: number = 0.2
): THREE.ExtrudeGeometry {
  // Outer rectangle
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -depth / 2);
  shape.lineTo(width / 2, -depth / 2);
  shape.lineTo(width / 2, depth / 2);
  shape.lineTo(-width / 2, depth / 2);
  shape.closePath();

  // Inner hole (makes it hollow)
  const hole = new THREE.Path();
  const iw = width / 2 - wallThickness;
  const id = depth / 2 - wallThickness;
  hole.moveTo(-iw, -id);
  hole.lineTo(iw, -id);
  hole.lineTo(iw, id);
  hole.lineTo(-iw, id);
  hole.closePath();
  shape.holes.push(hole);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
  });

  // Rotate to stand upright and position below ground
  geometry.rotateX(-Math.PI / 2);

  return geometry;
}
