import * as THREE from 'three';

/**
 * Exact HAL Tejas Mk1/Mk1A Dimensional Constants (1 unit = 1 meter):
 * - Total Length: 13.20 m (radome tip z = -6.70 to exhaust exit z = +6.50)
 * - Wingspan:     8.20 m (x = -4.10 to +4.10)
 * - Total Height: 4.40 m (ground y = -1.25 to tail fin tip y = +3.15)
 * - Compound Delta Leading Edge Sweep: 50° inboard, 62.5° outboard
 * - Trailing Edge Sweep: -4° forward sweep
 */
export const TEJAS_DIMS = {
  NOSE_TIP_Z: -6.95,
  RADOME_BASE_Z: -4.8,
  COCKPIT_START_Z: -4.62,
  COCKPIT_END_Z: -2.28,
  INTAKE_START_Z: -2.45,
  WING_ROOT_X: 0.66,
  WING_CRANK_X: 1.96,
  WING_TIP_X: 4.1,
  WING_ROOT_LE_Z: -2.02,
  WING_ROOT_TE_Z: 4.86,
  FUSELAGE_AFT_Z: 5.25,
  NOZZLE_EXIT_Z: 6.5,
  GROUND_Y: -1.25,
  TAIL_TIP_Y: 3.15,
} as const;

const SWEEP_INBOARD_TAN = Math.tan((50 * Math.PI) / 180);
const SWEEP_OUTBOARD_TAN = Math.tan((62.5 * Math.PI) / 180);
const TE_FORWARD_SWEEP_TAN = Math.tan((4 * Math.PI) / 180);

/** Leading-edge Z coordinate for |x| in [0.66, 4.10] */
export function getWingLeadingZ(absX: number): number {
  const x = Math.max(TEJAS_DIMS.WING_ROOT_X, Math.min(TEJAS_DIMS.WING_TIP_X, absX));
  if (x <= TEJAS_DIMS.WING_CRANK_X) {
    return TEJAS_DIMS.WING_ROOT_LE_Z + (x - TEJAS_DIMS.WING_ROOT_X) * SWEEP_INBOARD_TAN;
  }
  const crankZ =
    TEJAS_DIMS.WING_ROOT_LE_Z +
    (TEJAS_DIMS.WING_CRANK_X - TEJAS_DIMS.WING_ROOT_X) * SWEEP_INBOARD_TAN;
  return crankZ + (x - TEJAS_DIMS.WING_CRANK_X) * SWEEP_OUTBOARD_TAN;
}

/** Trailing-edge Z coordinate (-4 deg forward sweep) */
export function getWingTrailingZ(absX: number): number {
  const x = Math.max(TEJAS_DIMS.WING_ROOT_X, Math.min(TEJAS_DIMS.WING_TIP_X, absX));
  return TEJAS_DIMS.WING_ROOT_TE_Z - (x - TEJAS_DIMS.WING_ROOT_X) * TE_FORWARD_SWEEP_TAN;
}

/** Upper and lower Y coordinate on the Tejas shoulder-mounted delta airfoil */
export function getWingAirfoilY(absX: number, uChord: number): { yTop: number; yBottom: number } {
  const spanT = (absX - TEJAS_DIMS.WING_ROOT_X) / (TEJAS_DIMS.WING_TIP_X - TEJAS_DIMS.WING_ROOT_X);
  const chord = getWingTrailingZ(absX) - getWingLeadingZ(absX);
  // 5.5% max thickness-to-chord at root tapering cleanly to 3.5% at tip
  const maxThickness = chord * (0.056 - 0.02 * spanT);
  // Sharp supersonic biconvex/modified NACA profile peaking at 38% chord
  const u = Math.max(0, Math.min(1, uChord));
  const halfT =
    maxThickness *
    0.5 *
    Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.85);
  // Slight positive camber + shoulder-high mounting (yMid = +0.08 at root -> +0.01 at tip)
  const camber = maxThickness * 0.14 * Math.sin(Math.PI * u);
  const yMid = 0.08 - 0.07 * spanT;
  return {
    yTop: yMid + halfT + camber,
    yBottom: yMid - halfT + camber * 0.4,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a point (x, y) on the continuous parametric HAL Tejas fuselage loft
 * at axial station z in [-4.80, +5.25] and polar angle theta in [0, 2*PI]
 * where theta = 0 is top (+Y), PI/2 is right (+X), PI is bottom (-Y), 3*PI/2 is left (-X).
 */
export function sampleFuselagePoint(z: number, theta: number): { x: number; y: number } {
  // Axial profile envelopes
  const tNose = smoothstep(-4.8, -2.5, z);
  const tMid = smoothstep(-2.5, 0.2, z);
  const tAft = smoothstep(2.4, 5.25, z);

  // Horizontal half-width (blended wing-body widens through center, narrows smoothly to F404 nozzle)
  let rx = 0.45 + 0.17 * tNose + 0.08 * tMid - 0.20 * tAft;
  // Vertical half-height
  let ryTop = 0.44 + 0.14 * tNose + 0.09 * tMid - 0.17 * tAft;
  let ryBot = 0.43 + 0.14 * tNose + 0.05 * tMid - 0.12 * tAft;

  // Nose droop near radome junction (-4.8 -> -3.4)
  const droop = -0.10 * (1 - smoothstep(-4.8, -3.2, z));

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  // Slight flat belly and chine shaping in forward/mid fuselage
  let x = rx * sinT;
  let y = (cosT >= 0 ? ryTop : ryBot) * cosT;

  // Flatter belly underside for avionics & keel bay
  if (cosT < 0) {
    const flatWeight = (1 - tAft) * Math.pow(-cosT, 1.8);
    y = y * (1 - 0.16 * flatWeight);
  }

  // Signature Tejas dorsal spine hump behind cockpit (z = -2.35 to +4.8)
  if (cosT > 0.35 && z > -2.5 && z < 5.05) {
    const spineAxial =
      smoothstep(-2.45, -1.5, z) * (1 - smoothstep(3.8, 5.15, z));
    const spineAngular = Math.pow((cosT - 0.35) / 0.65, 1.6);
    y += 0.28 * spineAxial * spineAngular;
  }

  // Subtle area-ruled shoulder cheek flare near wing root (-2.1 to +2.8)
  if (z > -2.3 && z < 3.2) {
    const rootBlend = smoothstep(-2.3, -1.2, z) * (1 - smoothstep(1.8, 3.3, z));
    const sideWeight = Math.pow(Math.abs(sinT), 2.2);
    x += Math.sign(sinT) * 0.09 * rootBlend * sideWeight;
  }

  return { x, y: y + droop };
}

/**
 * Generates a closed, thick, cleanly-normaled lofted skin panel from the parametric fuselage surface.
 */
export function createLoftedFuselagePatchGeometry(
  zMin: number,
  zMax: number,
  thetaMin: number,
  thetaMax: number,
  zSegs = 14,
  tSegs = 10,
  thickness = 0.032,
  gapZ = 0.008,
  gapTheta = 0.015
): THREE.BufferGeometry {
  const z0 = zMin + gapZ;
  const z1 = zMax - gapZ;
  const a0 = thetaMin + gapTheta;
  const a1 = thetaMax - gapTheta;

  const cols = tSegs + 1;
  const rows = zSegs + 1;
  const countPerShell = cols * rows;

  const positions: number[] = [];
  const uvs: number[] = [];

  // Outer shell vertices (0 .. countPerShell-1)
  for (let iz = 0; iz <= zSegs; iz++) {
    const vz = iz / zSegs;
    const z = z0 + (z1 - z0) * vz;
    for (let it = 0; it <= tSegs; it++) {
      const vt = it / tSegs;
      const theta = a0 + (a1 - a0) * vt;
      const p = sampleFuselagePoint(z, theta);
      positions.push(p.x, p.y, z);
      uvs.push(vt, vz);
    }
  }

  // Inner shell vertices offset radially inward along approximate surface normal
  for (let iz = 0; iz <= zSegs; iz++) {
    const vz = iz / zSegs;
    const z = z0 + (z1 - z0) * vz;
    for (let it = 0; it <= tSegs; it++) {
      const vt = it / tSegs;
      const theta = a0 + (a1 - a0) * vt;
      const p = sampleFuselagePoint(z, theta);
      const len = Math.hypot(p.x, p.y) || 1;
      const inset = thickness;
      positions.push(p.x - (p.x / len) * inset, p.y - (p.y / len) * inset, z);
      uvs.push(vt, vz);
    }
  }

  const indices: number[] = [];

  // Outer surface triangles
  for (let iz = 0; iz < zSegs; iz++) {
    for (let it = 0; it < tSegs; it++) {
      const a = iz * cols + it;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Inner surface triangles (reversed winding)
  for (let iz = 0; iz < zSegs; iz++) {
    for (let it = 0; it < tSegs; it++) {
      const a = countPerShell + iz * cols + it;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Stitch the 4 perimeter edges so panel edges look solid & machined
  // Bottom Z edge (iz = 0)
  for (let it = 0; it < tSegs; it++) {
    const o0 = it;
    const o1 = it + 1;
    const i0 = countPerShell + it;
    const i1 = countPerShell + it + 1;
    indices.push(o0, o1, i0, o1, i1, i0);
  }
  // Top Z edge (iz = zSegs)
  for (let it = 0; it < tSegs; it++) {
    const o0 = zSegs * cols + it;
    const o1 = o0 + 1;
    const i0 = countPerShell + o0;
    const i1 = countPerShell + o1;
    indices.push(o0, i0, o1, o1, i0, i1);
  }
  // Left theta edge (it = 0)
  for (let iz = 0; iz < zSegs; iz++) {
    const o0 = iz * cols;
    const o1 = (iz + 1) * cols;
    const i0 = countPerShell + o0;
    const i1 = countPerShell + o1;
    indices.push(o0, i0, o1, o1, i0, i1);
  }
  // Right theta edge (it = tSegs)
  for (let iz = 0; iz < zSegs; iz++) {
    const o0 = iz * cols + tSegs;
    const o1 = (iz + 1) * cols + tSegs;
    const i0 = countPerShell + o0;
    const i1 = countPerShell + o1;
    indices.push(o0, o1, i0, o1, i1, i0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an airfoil-cambered upper or lower compound-delta wing skin shell.
 * side = -1 (Left/Port) or +1 (Right/Starboard)
 */
export function createWingSkinGeometry(
  side: -1 | 1,
  surface: 'top' | 'bottom',
  spanSegs = 22,
  chordSegs = 14,
  shellThickness = 0.022
): THREE.BufferGeometry {
  // Split span into inboard (root -> crank) and outboard (crank -> tip) cleanly so the crank edge is razor sharp
  const cols = chordSegs + 1;
  const rows = spanSegs + 1;
  const countPerFace = cols * rows;

  const spanPositions: number[] = [];
  const halfIn = Math.floor(spanSegs * 0.38);
  for (let is = 0; is <= spanSegs; is++) {
    let absX: number;
    if (is <= halfIn) {
      const f = is / halfIn;
      absX = TEJAS_DIMS.WING_ROOT_X + (TEJAS_DIMS.WING_CRANK_X - TEJAS_DIMS.WING_ROOT_X) * f;
    } else {
      const f = (is - halfIn) / (spanSegs - halfIn);
      absX = TEJAS_DIMS.WING_CRANK_X + (TEJAS_DIMS.WING_TIP_X - TEJAS_DIMS.WING_CRANK_X) * f;
    }
    spanPositions.push(absX);
  }

  const positions: number[] = [];
  const uvs: number[] = [];

  // Stop chord at 82% because the rear 18% is covered by the animated elevons!
  const maxChordU = 0.83;

  const pushShell = (offsetY: number) => {
    for (let is = 0; is <= spanSegs; is++) {
      const absX = spanPositions[is];
      const x = side * absX;
      const zLE = getWingLeadingZ(absX);
      const zTE = getWingTrailingZ(absX);
      const vSpan = is / spanSegs;

      for (let ic = 0; ic <= chordSegs; ic++) {
        const u = (ic / chordSegs) * maxChordU;
        const z = zLE + (zTE - zLE) * u;
        const { yTop, yBottom } = getWingAirfoilY(absX, u);
        const y = (surface === 'top' ? yTop : yBottom) + offsetY;
        positions.push(x, y, z);
        uvs.push(u, vSpan);
      }
    }
  };

  // Outer surface & inner surface
  pushShell(0);
  pushShell(surface === 'top' ? -shellThickness : shellThickness);

  const indices: number[] = [];
  const flipWinding = (side === 1) === (surface === 'top');

  const pushQuad = (a: number, b: number, c: number, d: number, invert: boolean) => {
    if (invert) {
      indices.push(a, b, c, b, d, c);
    } else {
      indices.push(a, c, b, b, c, d);
    }
  };

  // Outer skin surface
  for (let is = 0; is < spanSegs; is++) {
    for (let ic = 0; ic < chordSegs; ic++) {
      const a = is * cols + ic;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      pushQuad(a, b, c, d, flipWinding);
    }
  }

  // Inner skin surface
  for (let is = 0; is < spanSegs; is++) {
    for (let ic = 0; ic < chordSegs; ic++) {
      const a = countPerFace + is * cols + ic;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      pushQuad(a, b, c, d, !flipWinding);
    }
  }

  // Stitch perimeter edges
  for (let ic = 0; ic < chordSegs; ic++) {
    const o0 = ic;
    const o1 = ic + 1;
    const i0 = countPerFace + o0;
    const i1 = countPerFace + o1;
    pushQuad(o0, o1, i0, i1, !flipWinding);

    const o2 = spanSegs * cols + ic;
    const o3 = o2 + 1;
    const i2 = countPerFace + o2;
    const i3 = countPerFace + o3;
    pushQuad(o2, o3, i2, i3, flipWinding);
  }
  for (let is = 0; is < spanSegs; is++) {
    const o0 = is * cols;
    const o1 = (is + 1) * cols;
    const i0 = countPerFace + o0;
    const i1 = countPerFace + o1;
    pushQuad(o0, i0, o1, i1, !flipWinding);

    const o2 = is * cols + chordSegs;
    const o3 = (is + 1) * cols + chordSegs;
    const i2 = countPerFace + o2;
    const i3 = countPerFace + o3;
    pushQuad(o2, i2, o3, i3, flipWinding);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
