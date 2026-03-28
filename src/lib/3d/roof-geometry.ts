import * as THREE from "three";

/**
 * Creates gable roof geometry (two sloped planes meeting at a ridge).
 * The geometry sits at y=0, extending upward to ridgeHeight.
 * Width runs along X, depth along Z.
 */
export function createGableRoofGeometry(
  width: number,
  depth: number,
  ridgeHeight: number,
  overhang: number
): THREE.BufferGeometry {
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const rh = ridgeHeight;

  // 6 vertices: 4 eave corners + 2 ridge points
  const vertices = new Float32Array([
    // South slope (front)
    -hw, 0, hd,       // 0: bottom-left eave
    hw, 0, hd,        // 1: bottom-right eave
    hw, rh, 0,        // 2: top-right ridge
    -hw, 0, hd,       // 3: bottom-left eave (dup)
    hw, rh, 0,        // 4: top-right ridge (dup)
    -hw, rh, 0,       // 5: top-left ridge

    // North slope (back)
    hw, 0, -hd,       // 6: bottom-right eave
    -hw, 0, -hd,      // 7: bottom-left eave
    -hw, rh, 0,       // 8: top-left ridge
    hw, 0, -hd,       // 9: bottom-right eave (dup)
    -hw, rh, 0,       // 10: top-left ridge (dup)
    hw, rh, 0,        // 11: top-right ridge

    // East gable end triangle
    hw, 0, hd,        // 12
    hw, 0, -hd,       // 13
    hw, rh, 0,        // 14

    // West gable end triangle
    -hw, 0, -hd,      // 15
    -hw, 0, hd,       // 16
    -hw, rh, 0,       // 17

    // Bottom closing face (south)
    -hw, 0, hd,       // 18
    hw, 0, hd,        // 19
    hw, 0, -hd,       // 20

    -hw, 0, hd,       // 21
    hw, 0, -hd,       // 22
    -hw, 0, -hd,      // 23
  ]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();

  return geometry;
}

/**
 * Creates a flat roof geometry (simple slab).
 */
export function createFlatRoofGeometry(
  width: number,
  depth: number,
  overhang: number,
  thickness: number = 0.15
): THREE.BoxGeometry {
  return new THREE.BoxGeometry(
    width + overhang * 2,
    thickness,
    depth + overhang * 2
  );
}

/**
 * Creates a hip roof geometry (4 sloped faces meeting at a ridge).
 * Ridge runs along the longer axis.
 */
export function createHipRoofGeometry(
  width: number,
  depth: number,
  ridgeHeight: number,
  overhang: number
): THREE.BufferGeometry {
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const rh = ridgeHeight;

  // For hip roof, ridge is shorter than the full length
  // Ridge endpoints are offset inward from the gable ends
  const ridgeHalfLen = Math.max(0, hd - hw);

  const vertices = new Float32Array([
    // South slope
    -hw, 0, hd,
    hw, 0, hd,
    ridgeHalfLen > 0 ? hw - overhang : 0, rh, ridgeHalfLen,
    -hw, 0, hd,
    ridgeHalfLen > 0 ? hw - overhang : 0, rh, ridgeHalfLen,
    ridgeHalfLen > 0 ? -(hw - overhang) : 0, rh, ridgeHalfLen,

    // North slope
    hw, 0, -hd,
    -hw, 0, -hd,
    ridgeHalfLen > 0 ? -(hw - overhang) : 0, rh, -ridgeHalfLen,
    hw, 0, -hd,
    ridgeHalfLen > 0 ? -(hw - overhang) : 0, rh, -ridgeHalfLen,
    ridgeHalfLen > 0 ? hw - overhang : 0, rh, -ridgeHalfLen,

    // East slope
    hw, 0, hd,
    hw, 0, -hd,
    ridgeHalfLen > 0 ? hw - overhang : 0, rh, -ridgeHalfLen,
    hw, 0, hd,
    ridgeHalfLen > 0 ? hw - overhang : 0, rh, -ridgeHalfLen,
    ridgeHalfLen > 0 ? hw - overhang : 0, rh, ridgeHalfLen,

    // West slope
    -hw, 0, -hd,
    -hw, 0, hd,
    ridgeHalfLen > 0 ? -(hw - overhang) : 0, rh, ridgeHalfLen,
    -hw, 0, -hd,
    ridgeHalfLen > 0 ? -(hw - overhang) : 0, rh, ridgeHalfLen,
    ridgeHalfLen > 0 ? -(hw - overhang) : 0, rh, -ridgeHalfLen,
  ]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();

  return geometry;
}

/**
 * Creates a shed roof geometry (single slope).
 */
export function createShedRoofGeometry(
  width: number,
  depth: number,
  ridgeHeight: number,
  overhang: number
): THREE.BufferGeometry {
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;

  const vertices = new Float32Array([
    // Top slope face
    -hw, ridgeHeight, -hd,
    hw, ridgeHeight, -hd,
    hw, 0, hd,
    -hw, ridgeHeight, -hd,
    hw, 0, hd,
    -hw, 0, hd,

    // East side triangle
    hw, ridgeHeight, -hd,
    hw, 0, -hd,
    hw, 0, hd,

    // West side triangle
    -hw, 0, -hd,
    -hw, ridgeHeight, -hd,
    -hw, 0, hd,

    // Back face
    -hw, ridgeHeight, -hd,
    -hw, 0, -hd,
    hw, 0, -hd,
    -hw, ridgeHeight, -hd,
    hw, 0, -hd,
    hw, ridgeHeight, -hd,
  ]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();

  return geometry;
}
