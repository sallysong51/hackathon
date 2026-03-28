import * as THREE from "three";

/** Push 3 vertices (a triangle) into a flat number array */
function pushTri(arr: number[], a: [number, number, number], b: [number, number, number], c: [number, number, number]) {
  arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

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
 * Ridge runs along the longer axis (X if width > depth, Z otherwise).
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

  // Ridge runs along the longer dimension
  const ridgeAlongX = hw >= hd;
  const longHalf = Math.max(hw, hd);
  const shortHalf = Math.min(hw, hd);
  // Ridge half-length: difference between long and short sides
  const ridgeHL = longHalf - shortHalf;

  // Ridge endpoints (always along the longer axis)
  let r1x: number, r1z: number, r2x: number, r2z: number;
  if (ridgeAlongX) {
    r1x = ridgeHL;  r1z = 0;
    r2x = -ridgeHL; r2z = 0;
  } else {
    r1x = 0; r1z = ridgeHL;
    r2x = 0; r2z = -ridgeHL;
  }

  const tris: number[] = [];

  // The 4 eave corners
  const eSE: [number, number, number] = [hw, 0, hd];
  const eSW: [number, number, number] = [-hw, 0, hd];
  const eNE: [number, number, number] = [hw, 0, -hd];
  const eNW: [number, number, number] = [-hw, 0, -hd];

  // The 2 ridge endpoints
  const rA: [number, number, number] = [r1x, rh, r1z]; // ridge end 1
  const rB: [number, number, number] = [r2x, rh, r2z]; // ridge end 2

  if (ridgeHL === 0) {
    // Perfect pyramid — 4 triangles meeting at apex
    const apex: [number, number, number] = [0, rh, 0];
    pushTri(tris, eSW, eSE, apex); // south
    pushTri(tris, eNE, eNW, apex); // north
    pushTri(tris, eSE, eNE, apex); // east
    pushTri(tris, eNW, eSW, apex); // west
  } else if (ridgeAlongX) {
    // Ridge runs along X axis
    // South slope: SW → SE → rA, SW → rA → rB (2 tris = quad)
    pushTri(tris, eSW, eSE, rA);
    pushTri(tris, eSW, rA, rB);
    // North slope: NE → NW → rB, NE → rB → rA
    pushTri(tris, eNE, eNW, rB);
    pushTri(tris, eNE, rB, rA);
    // East hip triangle: SE → NE → rA
    pushTri(tris, eSE, eNE, rA);
    // West hip triangle: NW → SW → rB
    pushTri(tris, eNW, eSW, rB);
  } else {
    // Ridge runs along Z axis
    // East slope: SE → NE → rA, SE → rA → rB
    pushTri(tris, eSE, eNE, rA);
    pushTri(tris, eSE, rA, rB);
    // West slope: NW → SW → rB, NW → rB → rA
    pushTri(tris, eNW, eSW, rB);
    pushTri(tris, eNW, rB, rA);
    // South hip triangle: SW → SE → rB
    pushTri(tris, eSW, eSE, rB);
    // North hip triangle: NE → NW → rA
    pushTri(tris, eNE, eNW, rA);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tris), 3));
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
