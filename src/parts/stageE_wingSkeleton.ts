import * as THREE from 'three';
import {
  TEJAS_DIMS,
  getWingAirfoilY,
  getWingLeadingZ,
  getWingTrailingZ,
} from './airframeProfile';
import type { TejasMaterials } from './materials';
import type { PartsRegistry } from './types';

/**
 * Creates a tapered wing spar beam spanning through the carry-through and both delta wings
 * along chord fraction uChord, staying safely inside the airfoil skin envelope.
 */
function createSweptWingSparMesh(
  uChord: number,
  thicknessX: number,
  mat: THREE.Material
): THREE.Mesh {
  const segs = 28;
  const xPoints: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const f = (i / segs) * 2 - 1; // -1 .. +1
    xPoints.push(f * (TEJAS_DIMS.WING_TIP_X - 0.16));
  }
  // Ensure exact kink & root stations exist
  const stations = Array.from(
    new Set([
      ...xPoints,
      -TEJAS_DIMS.WING_CRANK_X,
      -TEJAS_DIMS.WING_ROOT_X,
      TEJAS_DIMS.WING_ROOT_X,
      TEJAS_DIMS.WING_CRANK_X,
    ])
  ).sort((a, b) => a - b);

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < stations.length; i++) {
    const x = stations[i];
    const absX = Math.max(TEJAS_DIMS.WING_ROOT_X, Math.abs(x));
    const z = getWingLeadingZ(absX) + (getWingTrailingZ(absX) - getWingLeadingZ(absX)) * uChord;
    const { yTop, yBottom } = getWingAirfoilY(absX, uChord);
    const yMax = yTop - 0.024;
    const yMin = yBottom + 0.024;
    const halfZ = thicknessX * 0.5;

    // 4 vertices per cross section: top-front, top-back, bot-back, bot-front
    positions.push(
      x, yMax, z - halfZ,
      x, yMax, z + halfZ,
      x, yMin, z + halfZ,
      x, yMin, z - halfZ
    );
  }

  for (let i = 0; i < stations.length - 1; i++) {
    const b = i * 4;
    const n = (i + 1) * 4;
    // Top face
    indices.push(b + 0, n + 0, b + 1, b + 1, n + 0, n + 1);
    // Back face
    indices.push(b + 1, n + 1, b + 2, b + 2, n + 1, n + 2);
    // Bottom face
    indices.push(b + 2, n + 2, b + 3, b + 3, n + 2, n + 3);
    // Front face
    indices.push(b + 3, n + 3, b + 0, b + 0, n + 3, n + 0);
  }
  // End caps
  const last = (stations.length - 1) * 4;
  indices.push(0, 1, 2, 0, 2, 3);
  indices.push(last, last + 2, last + 1, last, last + 3, last + 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds an airfoil-shaped wing rib at spanwise station |x| with lightning holes.
 */
function createWingRibMesh(absX: number, side: -1 | 1, mat: THREE.Material): THREE.Mesh {
  const zLE = getWingLeadingZ(absX) + 0.08;
  const zTE = getWingLeadingZ(absX) + (getWingTrailingZ(absX) - getWingLeadingZ(absX)) * 0.81;
  const shape = new THREE.Shape();
  const samples = 14;

  // Build rib profile in (z, y) coordinates (slightly inset from outer skins)
  for (let i = 0; i <= samples; i++) {
    const u = 0.02 + (i / samples) * 0.78;
    const z = getWingLeadingZ(absX) + (getWingTrailingZ(absX) - getWingLeadingZ(absX)) * u;
    const { yTop } = getWingAirfoilY(absX, u);
    const y = yTop - 0.022;
    if (i === 0) shape.moveTo(z, y);
    else shape.lineTo(z, y);
  }
  for (let i = samples; i >= 0; i--) {
    const u = 0.02 + (i / samples) * 0.78;
    const z = getWingLeadingZ(absX) + (getWingTrailingZ(absX) - getWingLeadingZ(absX)) * u;
    const { yBottom } = getWingAirfoilY(absX, u);
    const y = yBottom + 0.022;
    shape.lineTo(z, y);
  }
  shape.closePath();

  // Punch structural lightening holes in ribs wide enough to support them
  const chordLen = zTE - zLE;
  if (chordLen > 2.0) {
    for (const frac of [0.34, 0.56]) {
      const holeZ = zLE + chordLen * frac;
      const { yTop, yBottom } = getWingAirfoilY(absX, frac);
      const r = Math.min(0.08, (yTop - yBottom) * 0.28);
      if (r > 0.022) {
        const hole = new THREE.Path();
        hole.absarc(holeZ, (yTop + yBottom) * 0.5, r, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -0.014);
  // Rotate so shape X (Z world) maps to +Z and Extrude depth maps to X
  geo.rotateY(-Math.PI / 2);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(side * absX, 0, 0);
  return mesh;
}

export function buildStageEWingSkeleton(
  registry: PartsRegistry,
  mats: TejasMaterials
): void {
  // 1. Three Full-Span Wing Spars (11.1s - 11.7s)
  const spars = [
    { id: 'wing_spar_front', u: 0.20, w: 0.045, t: 11.1, off: [0, 3.0, -2.5] as [number, number, number] },
    { id: 'wing_spar_main', u: 0.45, w: 0.065, t: 11.3, off: [0, 3.4, 0.0] as [number, number, number] },
    { id: 'wing_spar_rear', u: 0.74, w: 0.05, t: 11.5, off: [0, 3.0, 2.5] as [number, number, number] },
  ];

  for (const sp of spars) {
    const sparMesh = createSweptWingSparMesh(sp.u, sp.w, mats.keelAlloy);
    registry.register({
      id: sp.id,
      stage: 'E_WING_SKELETON',
      label: 'Compound Delta Wing Spar',
      object: sparMesh,
      explodedOffset: sp.off,
      explodedRotation: [0.16, 0.2, 0.08],
      startTime: sp.t,
      duration: 0.95,
      soundCue: 'heavy',
    });
  }

  // 2. 20 Wing Ribs (10 Left + 10 Right, alternating outward root -> tip!)
  const ribCountPerSide = 10;
  for (let i = 0; i < ribCountPerSide; i++) {
    const f = (i + 0.4) / ribCountPerSide;
    const absX =
      TEJAS_DIMS.WING_ROOT_X + 0.16 + f * (TEJAS_DIMS.WING_TIP_X - TEJAS_DIMS.WING_ROOT_X - 0.34);

    // Left Rib
    const ribL = createWingRibMesh(absX, -1, mats.wingRibAlloy);
    registry.register({
      id: `wing_rib_L_${i + 1}`,
      stage: 'E_WING_SKELETON',
      label: `Port Wing Rib #${i + 1}`,
      object: ribL,
      explodedOffset: [-2.2 - i * 0.24, 2.4 + (i % 2) * 0.4, 0.2],
      explodedRotation: [0.25, -0.3, 0.45],
      startTime: 11.75 + i * 0.19,
      duration: 0.65,
    });

    // Right Rib
    const ribR = createWingRibMesh(absX, 1, mats.wingRibAlloy);
    registry.register({
      id: `wing_rib_R_${i + 1}`,
      stage: 'E_WING_SKELETON',
      label: `Starboard Wing Rib #${i + 1}`,
      object: ribR,
      explodedOffset: [2.2 + i * 0.24, 2.4 + (i % 2) * 0.4, 0.2],
      explodedRotation: [0.25, 0.3, -0.45],
      startTime: 11.84 + i * 0.19,
      duration: 0.65,
    });
  }

  // 3. Wing Boundary-Layer Fences (low-profile aerodynamic strakes near crank)
  for (const side of [-1, 1] as const) {
    const fenceX = side * 2.02;
    const zLE = getWingLeadingZ(2.02);
    const fenceShape = new THREE.Shape();
    fenceShape.moveTo(zLE + 0.14, 0.11);
    fenceShape.lineTo(zLE + 1.18, 0.11);
    fenceShape.lineTo(zLE + 1.08, 0.19);
    fenceShape.lineTo(zLE + 0.28, 0.17);
    fenceShape.closePath();

    const fenceGeo = new THREE.ExtrudeGeometry(fenceShape, { depth: 0.016, bevelEnabled: false });
    fenceGeo.translate(0, 0, -0.008);
    fenceGeo.rotateY(-Math.PI / 2);
    const fence = new THREE.Mesh(fenceGeo, mats.airframeDarkTrim);
    fence.position.x = fenceX;

    registry.register({
      id: side === -1 ? 'wing_fence_L' : 'wing_fence_R',
      stage: 'E_WING_SKELETON',
      label: 'Aerodynamic Wing Fence',
      object: fence,
      explodedOffset: [side * 2.0, 2.6, -0.4],
      explodedRotation: [0.3, side * 0.4, 0.2],
      startTime: 14.05 + (side === 1 ? 0.1 : 0),
      duration: 0.65,
    });
  }

  // 4. Vertical Tail Fin Skeleton (swept spars & 5 airfoil ribs up to y = 3.15)
  const tailSkelGroup = new THREE.Group();
  const finLeadingBottom = new THREE.Vector3(0, 0.66, 2.15);
  const finLeadingTop = new THREE.Vector3(0, TEJAS_DIMS.TAIL_TIP_Y - 0.12, 5.45);
  const finTrailingBottom = new THREE.Vector3(0, 0.56, 5.38);
  const finTrailingTop = new THREE.Vector3(0, TEJAS_DIMS.TAIL_TIP_Y - 0.12, 5.98);

  const addBeam = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 8), m);
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    tailSkelGroup.add(mesh);
  };

  addBeam(finLeadingBottom, finLeadingTop, 0.032, mats.keelAlloy);
  addBeam(
    new THREE.Vector3(0, 0.62, 3.85),
    new THREE.Vector3(0, TEJAS_DIMS.TAIL_TIP_Y - 0.12, 5.72),
    0.036,
    mats.darkChassisMetal
  );
  addBeam(finTrailingBottom, finTrailingTop, 0.028, mats.wingRibAlloy);

  // 5 horizontal tail ribs
  for (let i = 0; i < 5; i++) {
    const f = 0.16 + i * 0.19;
    const y = 0.62 + f * (TEJAS_DIMS.TAIL_TIP_Y - 0.74);
    const zF = finLeadingBottom.z + f * (finLeadingTop.z - finLeadingBottom.z);
    const zB = finTrailingBottom.z + f * (finTrailingTop.z - finTrailingBottom.z);
    addBeam(new THREE.Vector3(0, y, zF), new THREE.Vector3(0, y, zB), 0.02, mats.wingRibAlloy);
  }

  registry.register({
    id: 'vertical_tail_skeleton',
    stage: 'E_WING_SKELETON',
    label: 'Vertical Tail Fin Skeleton',
    object: tailSkelGroup,
    explodedOffset: [0, 2.2, 1.3],
    explodedRotation: [-0.28, 0.25, 0.18],
    startTime: 14.25,
    duration: 0.95,
    soundCue: 'heavy',
  });

  // 5. Rudder Skeleton Frame
  const rudderSkelGroup = new THREE.Group();
  const rudTopZ = 6.02;
  const rudBotZ = 5.44;
  const rudTrailTopZ = 6.42;
  const rudTrailBotZ = 5.98;
  const rTopY = TEJAS_DIMS.TAIL_TIP_Y - 0.22;
  const rBotY = 0.78;

  const addRudBeam = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, dir.length(), 8),
      mats.wingRibAlloy
    );
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    rudderSkelGroup.add(mesh);
  };
  addRudBeam(new THREE.Vector3(0, rBotY, rudBotZ), new THREE.Vector3(0, rTopY, rudTopZ), 0.024);
  addRudBeam(new THREE.Vector3(0, rBotY, rudTrailBotZ), new THREE.Vector3(0, rTopY, rudTrailTopZ), 0.018);
  for (let i = 0; i < 4; i++) {
    const f = i / 3;
    const y = rBotY + f * (rTopY - rBotY);
    addRudBeam(
      new THREE.Vector3(0, y, rudBotZ + f * (rudTopZ - rudBotZ)),
      new THREE.Vector3(0, y, rudTrailBotZ + f * (rudTrailTopZ - rudTrailBotZ)),
      0.016
    );
  }

  registry.register({
    id: 'rudder_skeleton',
    stage: 'E_WING_SKELETON',
    label: 'Composite Rudder Frame',
    object: rudderSkelGroup,
    explodedOffset: [0, 3.0, 3.4],
    explodedRotation: [-0.25, -0.3, 0.2],
    startTime: 14.75,
    duration: 0.8,
  });

  // 6. Twin Ventral Fins (small downward stability strakes under rear engine bay)
  for (const side of [-1, 1] as const) {
    const vfShape = new THREE.Shape();
    vfShape.moveTo(4.2, -0.45);
    vfShape.lineTo(5.32, -0.44);
    vfShape.lineTo(5.52, -0.92);
    vfShape.lineTo(4.78, -0.92);
    vfShape.closePath();

    const vfGeo = new THREE.ExtrudeGeometry(vfShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    vfGeo.translate(0, 0, -0.012);
    vfGeo.rotateY(-Math.PI / 2);

    const vfMesh = new THREE.Mesh(vfGeo, mats.airframeMediumGrey);
    vfMesh.position.set(side * 0.34, 0, 0);
    // Outward cant (~18 deg) characteristic of Tejas ventral fins
    vfMesh.rotation.z = side * 0.31;

    registry.register({
      id: side === -1 ? 'ventral_fin_L' : 'ventral_fin_R',
      stage: 'E_WING_SKELETON',
      label: 'Ventral Stability Strake',
      object: vfMesh,
      explodedOffset: [side * 2.2, -1.5, 2.2],
      explodedRotation: [0.3, side * 0.3, side * -0.4],
      startTime: 15.1 + (side === 1 ? 0.12 : 0),
      duration: 0.75,
    });
  }
}
