import * as THREE from 'three';
import {
  TEJAS_DIMS,
  createLoftedFuselagePatchGeometry,
  createWingSkinGeometry,
  getWingAirfoilY,
  getWingLeadingZ,
  getWingTrailingZ,
} from './airframeProfile';
import {
  createIAFFinFlashTexture,
  createIAFRoundelTexture,
  createTextDecalTexture,
} from './decals';
import type { TejasMaterials } from './materials';
import type { PartsRegistry } from './types';

function createElevonGeometry(
  side: -1 | 1,
  xInner: number,
  xOuter: number
): THREE.BufferGeometry {
  const segs = 6;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const absX = xInner + (xOuter - xInner) * f;
    const x = side * absX;
    const zLE = getWingLeadingZ(absX);
    const zTE = getWingTrailingZ(absX);
    const zFront = zLE + (zTE - zLE) * 0.835;
    const zBack = zTE;
    const { yTop, yBottom } = getWingAirfoilY(absX, 0.835);
    const yMid = (yTop + yBottom) * 0.5;

    // Wedge profile: 0: top-front, 1: bottom-front, 2: trailing-edge sharp tip
    positions.push(
      x, yTop, zFront,
      x, yBottom, zFront,
      x, yMid, zBack
    );
  }

  for (let i = 0; i < segs; i++) {
    const b = i * 3;
    const n = (i + 1) * 3;
    if (side === 1) {
      // Top surface (+Y)
      indices.push(b + 0, b + 2, n + 0, n + 0, b + 2, n + 2);
      // Bottom surface (-Y)
      indices.push(b + 1, n + 1, b + 2, n + 1, n + 2, b + 2);
      // Front hinge face (-Z)
      indices.push(b + 0, n + 0, b + 1, b + 1, n + 0, n + 1);
    } else {
      indices.push(b + 0, n + 0, b + 2, n + 0, n + 2, b + 2);
      indices.push(b + 1, b + 2, n + 1, n + 1, b + 2, n + 2);
      indices.push(b + 0, b + 1, n + 0, b + 1, n + 1, n + 0);
    }
  }

  // Root & tip end caps
  const last = segs * 3;
  if (side === 1) {
    indices.push(0, 1, 2);
    indices.push(last, last + 2, last + 1);
  } else {
    indices.push(0, 2, 1);
    indices.push(last, last + 1, last + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createVerticalFinSkinMesh(mats: TejasMaterials): THREE.Group {
  const grp = new THREE.Group();

  // Sculpted airfoil vertical tail fin (z = 2.00..6.04, y = 0.56..3.15)
  const finShape = new THREE.Shape();
  finShape.moveTo(1.98, 0.58);
  finShape.lineTo(5.38, TEJAS_DIMS.TAIL_TIP_Y);
  finShape.lineTo(6.04, TEJAS_DIMS.TAIL_TIP_Y - 0.04);
  finShape.lineTo(5.45, 0.56);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  finGeo.translate(0, 0, -0.04);
  finGeo.rotateY(-Math.PI / 2);

  const finMesh = new THREE.Mesh(finGeo, mats.airframeMediumGrey);

  // Characteristic Tejas fin-tip bullet / RWR ECM antenna fairing
  const tipPod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.85, 14),
    mats.airframeDarkTrim
  );
  tipPod.rotation.x = Math.PI / 2;
  tipPod.position.set(0, TEJAS_DIMS.TAIL_TIP_Y - 0.02, 5.72);

  grp.add(finMesh, tipPod);
  return grp;
}

function createRudderSkinMesh(mats: TejasMaterials): THREE.Group {
  const grp = new THREE.Group();

  const rudShape = new THREE.Shape();
  rudShape.moveTo(5.45, 0.72);
  rudShape.lineTo(6.02, TEJAS_DIMS.TAIL_TIP_Y - 0.14);
  rudShape.lineTo(6.48, TEJAS_DIMS.TAIL_TIP_Y - 0.18);
  rudShape.lineTo(6.05, 0.72);
  rudShape.closePath();

  const rudGeo = new THREE.ExtrudeGeometry(rudShape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  rudGeo.translate(0, 0, -0.028);
  rudGeo.rotateY(-Math.PI / 2);
  const rudMesh = new THREE.Mesh(rudGeo, mats.airframeLightGrey);

  // Signature Tejas brake-parachute housing bullet at base of rudder
  const chutePod = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.78, 16),
    mats.airframeMediumGrey
  );
  chutePod.rotation.x = Math.PI / 2;
  chutePod.position.set(0, 0.56, 5.78);

  grp.add(rudMesh, chutePod);
  return grp;
}

export function buildStageFSkinning(
  registry: PartsRegistry,
  mats: TejasMaterials
): { disposeDecals: () => void } {
  // 1. Wing Skins (Bottom L/R first, then Top L/R — 16.0s to 17.8s)
  const wingBottomL = new THREE.Mesh(
    createWingSkinGeometry(-1, 'bottom'),
    mats.airframeLightGrey
  );
  registry.register({
    id: 'wing_skin_bottom_L',
    stage: 'F_SKINNING',
    label: 'Port Lower Wing Skin',
    object: wingBottomL,
    explodedOffset: [-2.4, -2.8, 0.2],
    explodedRotation: [0.18, -0.22, -0.25],
    startTime: 16.0,
    duration: 1.05,
    isLargePanel: true,
    soundCue: 'heavy',
  });

  const wingBottomR = new THREE.Mesh(
    createWingSkinGeometry(1, 'bottom'),
    mats.airframeLightGrey
  );
  registry.register({
    id: 'wing_skin_bottom_R',
    stage: 'F_SKINNING',
    label: 'Starboard Lower Wing Skin',
    object: wingBottomR,
    explodedOffset: [2.4, -2.8, 0.2],
    explodedRotation: [0.18, 0.22, 0.25],
    startTime: 16.25,
    duration: 1.05,
    isLargePanel: true,
    soundCue: 'heavy',
  });

  const wingTopL = new THREE.Mesh(
    createWingSkinGeometry(-1, 'top'),
    mats.airframeMediumGrey
  );
  registry.register({
    id: 'wing_skin_top_L',
    stage: 'F_SKINNING',
    label: 'Port Upper Wing Skin',
    object: wingTopL,
    explodedOffset: [-2.2, 3.3, 0.2],
    explodedRotation: [-0.2, -0.25, 0.28],
    startTime: 16.7,
    duration: 1.1,
    isLargePanel: true,
    soundCue: 'heavy',
  });

  const wingTopR = new THREE.Mesh(
    createWingSkinGeometry(1, 'top'),
    mats.airframeMediumGrey
  );
  registry.register({
    id: 'wing_skin_top_R',
    stage: 'F_SKINNING',
    label: 'Starboard Upper Wing Skin',
    object: wingTopR,
    explodedOffset: [2.2, 3.3, 0.2],
    explodedRotation: [-0.2, 0.25, -0.28],
    startTime: 16.95,
    duration: 1.1,
    isLargePanel: true,
    soundCue: 'heavy',
  });

  // 2. Wingtip Missile Rails / Cropped Fairings (x = +/-4.11)
  for (const side of [-1, 1] as const) {
    const railGroup = new THREE.Group();
    const zLE = getWingLeadingZ(4.1);
    const zTE = getWingTrailingZ(4.1);
    const railBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.08, zTE - zLE + 0.16),
      mats.airframeDarkTrim
    );
    railBody.position.set(side * 4.12, 0.01, (zLE + zTE) * 0.5);
    railGroup.add(railBody);

    registry.register({
      id: side === -1 ? 'wingtip_rail_L' : 'wingtip_rail_R',
      stage: 'F_SKINNING',
      label: 'Wingtip Launcher Rail Fairing',
      object: railGroup,
      explodedOffset: [side * 3.4, 0.8, 0.4],
      explodedRotation: [0.2, side * 0.3, side * -0.3],
      startTime: 17.6 + (side === 1 ? 0.1 : 0),
      duration: 0.7,
    });
  }

  // 3. 12 Contiguous Parametric Fuselage Skin Panels (17.7s - 20.3s)
  const PI = Math.PI;
  const fuselagePanels: Array<{
    id: string;
    label: string;
    zMin: number;
    zMax: number;
    tMin: number;
    tMax: number;
    mat: THREE.Material;
    offset: [number, number, number];
    rot: [number, number, number];
    startTime: number;
  }> = [
    {
      id: 'skin_belly_center',
      label: 'Center Belly Skin Panel',
      zMin: -2.42,
      zMax: 2.1,
      tMin: 0.68 * PI,
      tMax: 1.32 * PI,
      mat: mats.airframeLightGrey,
      offset: [0, -2.8, 0.2],
      rot: [0.2, 0.15, 0],
      startTime: 17.75,
    },
    {
      id: 'skin_belly_aft',
      label: 'Aft Belly & Arrestor Fairing',
      zMin: 2.1,
      zMax: 5.25,
      tMin: 0.74 * PI,
      tMax: 1.26 * PI,
      mat: mats.airframeLightGrey,
      offset: [0, -2.6, 1.8],
      rot: [-0.25, -0.15, 0],
      startTime: 17.95,
    },
    {
      id: 'skin_nose_belly',
      label: 'Forward Nose Belly Panel',
      zMin: -4.8,
      zMax: -2.42,
      tMin: 0.72 * PI,
      tMax: 1.28 * PI,
      mat: mats.airframeLightGrey,
      offset: [0, -2.4, -1.6],
      rot: [0.28, 0.1, 0],
      startTime: 18.12,
    },
    {
      id: 'skin_nose_cheek_L',
      label: 'Port Nose Cheek Panel',
      zMin: -4.8,
      zMax: -2.42,
      tMin: -0.72 * PI,
      tMax: -0.25 * PI,
      mat: mats.airframeLightGrey,
      offset: [-3.1, 0.9, -1.6],
      rot: [0.15, -0.35, 0.28],
      startTime: 18.3,
    },
    {
      id: 'skin_nose_cheek_R',
      label: 'Starboard Nose Cheek Panel',
      zMin: -4.8,
      zMax: -2.42,
      tMin: 0.25 * PI,
      tMax: 0.72 * PI,
      mat: mats.airframeLightGrey,
      offset: [3.1, 0.9, -1.6],
      rot: [0.15, 0.35, -0.28],
      startTime: 18.45,
    },
    {
      id: 'skin_fwd_glare_deck',
      label: 'Windscreen Forward Deck',
      zMin: -4.8,
      zMax: -4.55,
      tMin: -0.25 * PI,
      tMax: 0.25 * PI,
      mat: mats.airframeMediumGrey,
      offset: [0, 2.2, -2.2],
      rot: [0.3, 0, 0],
      startTime: 18.6,
    },
    {
      id: 'skin_mid_fuselage_L',
      label: 'Port Mid-Fuselage Shoulder',
      zMin: -2.42,
      zMax: 2.1,
      tMin: -0.68 * PI,
      tMax: -0.16 * PI,
      mat: mats.airframeMediumGrey,
      offset: [-3.3, 1.8, 0.0],
      rot: [-0.12, -0.3, 0.3],
      startTime: 18.78,
    },
    {
      id: 'skin_mid_fuselage_R',
      label: 'Starboard Mid-Fuselage Shoulder',
      zMin: -2.42,
      zMax: 2.1,
      tMin: 0.16 * PI,
      tMax: 0.68 * PI,
      mat: mats.airframeMediumGrey,
      offset: [3.3, 1.8, 0.0],
      rot: [-0.12, 0.3, -0.3],
      startTime: 18.95,
    },
    {
      id: 'skin_dorsal_spine_top',
      label: 'Upper Dorsal Spine Skin',
      zMin: -2.32,
      zMax: 2.1,
      tMin: -0.16 * PI,
      tMax: 0.16 * PI,
      mat: mats.airframeMediumGrey,
      offset: [0, 3.4, 0.0],
      rot: [-0.2, 0.1, 0],
      startTime: 19.12,
    },
    {
      id: 'skin_rear_engine_L',
      label: 'Port Engine Bay Cowling',
      zMin: 2.1,
      zMax: 5.25,
      tMin: -0.74 * PI,
      tMax: -0.14 * PI,
      mat: mats.airframeLightGrey,
      offset: [-3.0, 1.4, 2.2],
      rot: [0.18, -0.35, 0.25],
      startTime: 19.3,
    },
    {
      id: 'skin_rear_engine_R',
      label: 'Starboard Engine Bay Cowling',
      zMin: 2.1,
      zMax: 5.25,
      tMin: 0.14 * PI,
      tMax: 0.74 * PI,
      mat: mats.airframeLightGrey,
      offset: [3.0, 1.4, 2.2],
      rot: [0.18, 0.35, -0.25],
      startTime: 19.45,
    },
    {
      id: 'skin_dorsal_aft',
      label: 'Aft Dorsal Tail Root Fairing',
      zMin: 2.1,
      zMax: 5.25,
      tMin: -0.14 * PI,
      tMax: 0.14 * PI,
      mat: mats.airframeMediumGrey,
      offset: [0, 3.3, 2.1],
      rot: [-0.24, -0.1, 0],
      startTime: 19.62,
    },
  ];

  for (const fp of fuselagePanels) {
    const geo = createLoftedFuselagePatchGeometry(
      fp.zMin,
      fp.zMax,
      fp.tMin,
      fp.tMax,
      14,
      10,
      0.032,
      0.002,
      0.004
    );
    const mesh = new THREE.Mesh(geo, fp.mat);
    registry.register({
      id: fp.id,
      stage: 'F_SKINNING',
      label: fp.label,
      object: mesh,
      explodedOffset: fp.offset,
      explodedRotation: fp.rot,
      startTime: fp.startTime,
      duration: 0.88,
      isLargePanel: true,
      soundCue: 'heavy',
    });
  }

  // 4. Elevons (Inboard + Outboard on Port & Starboard trailing edges, 19.9s - 20.6s)
  const elevonSpecs = [
    { id: 'elevon_inboard_L', side: -1 as const, x0: 0.78, x1: 2.25, t: 19.95, off: [-2.0, 0.8, 2.6] as [number, number, number] },
    { id: 'elevon_inboard_R', side: 1 as const, x0: 0.78, x1: 2.25, t: 20.08, off: [2.0, 0.8, 2.6] as [number, number, number] },
    { id: 'elevon_outboard_L', side: -1 as const, x0: 2.30, x1: 4.02, t: 20.22, off: [-3.2, 0.9, 2.8] as [number, number, number] },
    { id: 'elevon_outboard_R', side: 1 as const, x0: 2.30, x1: 4.02, t: 20.35, off: [3.2, 0.9, 2.8] as [number, number, number] },
  ];

  for (const el of elevonSpecs) {
    const mesh = new THREE.Mesh(
      createElevonGeometry(el.side, el.x0, el.x1),
      mats.airframeLightGrey
    );
    registry.register({
      id: el.id,
      stage: 'F_SKINNING',
      label: 'Composite Wing Elevon',
      object: mesh,
      explodedOffset: el.off,
      explodedRotation: [0.35, el.side * 0.2, el.side * -0.15],
      startTime: el.t,
      duration: 0.75,
    });
  }

  // 5. Vertical Tail Fin Skin & Rudder Skin (20.5s - 21.4s)
  registry.register({
    id: 'vertical_tail_skin',
    stage: 'F_SKINNING',
    label: 'Monolithic Composite Vertical Tail',
    object: createVerticalFinSkinMesh(mats),
    explodedOffset: [0, 3.6, 1.8],
    explodedRotation: [-0.18, 0.2, 0.14],
    startTime: 20.45,
    duration: 0.95,
    isLargePanel: true,
    soundCue: 'heavy',
  });

  registry.register({
    id: 'rudder_skin',
    stage: 'F_SKINNING',
    label: 'Composite Rudder & Chute Housing',
    object: createRudderSkinMesh(mats),
    explodedOffset: [0, 2.4, 3.6],
    explodedRotation: [-0.15, -0.25, 0],
    startTime: 20.85,
    duration: 0.85,
  });

  // 6. Sleek Wing-Root Intake Leading-Edge Fairings & Nose Gear Bay Collar
  for (const side of [-1, 1] as const) {
    const lipShape = new THREE.Shape();
    lipShape.moveTo(-2.46, -0.28);
    lipShape.lineTo(-2.40, 0.18);
    lipShape.lineTo(-1.92, 0.22);
    lipShape.lineTo(-2.05, -0.26);
    lipShape.closePath();

    const lipGeo = new THREE.ExtrudeGeometry(lipShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    lipGeo.translate(0, 0, -0.02);
    lipGeo.rotateY(-Math.PI / 2);

    const lipMesh = new THREE.Mesh(lipGeo, mats.airframeDarkTrim);
    lipMesh.position.set(side * 0.65, -0.06, 0);
    registry.register({
      id: side === -1 ? 'intake_lip_L' : 'intake_lip_R',
      stage: 'F_SKINNING',
      label: 'Intake Splitter Fairing',
      object: lipMesh,
      explodedOffset: [side * 2.2, 0.4, -2.0],
      explodedRotation: [0.2, side * 0.35, 0],
      startTime: 21.15 + (side === 1 ? 0.08 : 0),
      duration: 0.65,
    });
  }

  const bayCollar = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.025, 0.44),
    mats.airframeLightGrey
  );
  bayCollar.position.set(0, -0.49, -3.22);
  registry.register({
    id: 'nose_gear_bay_doors_final',
    stage: 'F_SKINNING',
    label: 'Nose Wheel-Well Aft Door',
    object: bayCollar,
    explodedOffset: [0, -2.2, -1.2],
    explodedRotation: [0.4, 0, 0],
    startTime: 21.45,
    duration: 0.65,
  });

  // 7. Antennas & Formation / Navigation Lights (22.7s - 23.2s)
  const antennaGroup = new THREE.Group();
  const dorsalBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.24, 0.22),
    mats.airframeDarkTrim
  );
  dorsalBlade.position.set(0, 0.94, -0.75);
  dorsalBlade.rotation.x = 0.28;
  const ventralBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.16, 0.16),
    mats.airframeDarkTrim
  );
  ventralBlade.position.set(0, -0.60, -2.25);
  ventralBlade.rotation.x = -0.3;
  antennaGroup.add(dorsalBlade, ventralBlade);

  registry.register({
    id: 'antennas_blade_array',
    stage: 'F_SKINNING',
    label: 'UHF / IFF Blade Antennas',
    object: antennaGroup,
    explodedOffset: [0, 2.4, -0.5],
    explodedRotation: [0.2, 0.3, 0],
    startTime: 22.75,
    duration: 0.6,
  });

  const lightsGroup = new THREE.Group();
  const navLightGeo = new THREE.SphereGeometry(0.036, 10, 10);
  const navL = new THREE.Mesh(navLightGeo, mats.navRed);
  navL.position.set(-4.13, 0.02, 3.68);
  const navR = new THREE.Mesh(navLightGeo, mats.navGreen);
  navR.position.set(4.13, 0.02, 3.68);
  const strobeTop = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), mats.beaconWhite);
  strobeTop.position.set(0, TEJAS_DIMS.TAIL_TIP_Y + 0.03, 5.74);
  lightsGroup.add(navL, navR, strobeTop);

  registry.register({
    id: 'formation_lights',
    stage: 'F_SKINNING',
    label: 'Navigation & Formation Lights',
    object: lightsGroup,
    explodedOffset: [0, 1.8, 0],
    startTime: 22.95,
    duration: 0.55,
    castShadow: false,
  });

  // 8. Procedural Indian Air Force Markings & Decals (CanvasTexture, conformal fit!)
  const roundelTex = createIAFRoundelTexture();
  const finFlashTex = createIAFFinFlashTexture();
  const tejasTextTex = createTextDecalTexture('TEJAS', {
    fontSize: 56,
    italic: true,
    color: '#202630',
    tracking: 10,
  });
  const serialTextTex = createTextDecalTexture('LA-5018', {
    fontSize: 64,
    color: '#1b2028',
    tracking: 6,
  });

  const decalMats: THREE.MeshStandardMaterial[] = [];
  const makeDecalMat = (tex: THREE.CanvasTexture) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      roughness: 0.65,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    decalMats.push(m);
    return m;
  };

  // Helper: conforms a subdivided horizontal decal plane exactly onto the curved delta airfoil surface
  const makeConformalWingDecalGeo = (
    side: -1 | 1,
    centerXAbs: number,
    centerZ: number,
    size: number,
    surface: 'top' | 'bottom'
  ) => {
    const geo = new THREE.PlaneGeometry(size, size, 8, 8);
    geo.rotateX(surface === 'top' ? -Math.PI / 2 : Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const wx = side * centerXAbs + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const absX = Math.max(TEJAS_DIMS.WING_ROOT_X + 0.05, Math.abs(wx));
      const zLE = getWingLeadingZ(absX);
      const zTE = getWingTrailingZ(absX);
      const u = Math.max(0.05, Math.min(0.8, (wz - zLE) / Math.max(0.2, zTE - zLE)));
      const { yTop, yBottom } = getWingAirfoilY(absX, u);
      pos.setXYZ(i, wx, surface === 'top' ? yTop + 0.008 : yBottom - 0.008, wz);
    }
    geo.computeVertexNormals();
    return geo;
  };

  // Wing Roundels (Upper L/R & Lower L/R) positioned cleanly mid-chord away from fences & elevons
  for (const side of [-1, 1] as const) {
    const absX = 2.65;
    const zLE = getWingLeadingZ(absX);
    const zTE = getWingTrailingZ(absX);
    const zMid = zLE + (zTE - zLE) * 0.48;

    const upperR = new THREE.Mesh(
      makeConformalWingDecalGeo(side, absX, zMid, 0.88, 'top'),
      makeDecalMat(roundelTex)
    );
    registry.register({
      id: side === -1 ? 'decal_roundel_wing_L' : 'decal_roundel_wing_R',
      stage: 'F_SKINNING',
      label: 'IAF Upper Wing Roundel',
      object: upperR,
      explodedOffset: [0, 0.6, 0],
      startTime: 23.05,
      duration: 0.75,
      isDecal: true,
    });

    const lowerR = new THREE.Mesh(
      makeConformalWingDecalGeo(side, absX, zMid, 0.88, 'bottom'),
      makeDecalMat(roundelTex)
    );
    registry.register({
      id: side === -1 ? 'decal_roundel_underwing_L' : 'decal_roundel_underwing_R',
      stage: 'F_SKINNING',
      label: 'IAF Underwing Roundel',
      object: lowerR,
      explodedOffset: [0, -0.6, 0],
      startTime: 23.1,
      duration: 0.75,
      isDecal: true,
    });
  }

  // Nose Side Roundels + "TEJAS" Script
  const noseRoundelGeo = new THREE.PlaneGeometry(0.36, 0.36);
  const tejasScriptGeo = new THREE.PlaneGeometry(0.68, 0.17);
  for (const side of [-1, 1] as const) {
    const nr = new THREE.Mesh(noseRoundelGeo, makeDecalMat(roundelTex));
    nr.position.set(side * 0.568, -0.04, -3.52);
    nr.rotation.y = side * (Math.PI / 2);
    registry.register({
      id: side === -1 ? 'decal_roundel_nose_L' : 'decal_roundel_nose_R',
      stage: 'F_SKINNING',
      label: 'IAF Nose Roundel',
      object: nr,
      explodedOffset: [side * 0.5, 0, 0],
      startTime: 23.2,
      duration: 0.7,
      isDecal: true,
    });

    const ts = new THREE.Mesh(tejasScriptGeo, makeDecalMat(tejasTextTex));
    ts.position.set(side * 0.506, -0.06, -4.18);
    ts.rotation.y = side * (Math.PI / 2);
    registry.register({
      id: side === -1 ? 'decal_tejas_script_L' : 'decal_tejas_script_R',
      stage: 'F_SKINNING',
      label: 'TEJAS Stencil Marking',
      object: ts,
      explodedOffset: [side * 0.5, 0, 0],
      startTime: 23.3,
      duration: 0.7,
      isDecal: true,
    });
  }

  // Tail Fin Flash + LA-5018 Serial (Both sides of vertical tail)
  const finFlashGeo = new THREE.PlaneGeometry(0.62, 0.31);
  const serialGeo = new THREE.PlaneGeometry(0.72, 0.18);
  for (const side of [-1, 1] as const) {
    const ff = new THREE.Mesh(finFlashGeo, makeDecalMat(finFlashTex));
    ff.position.set(side * 0.072, 1.85, 4.72);
    ff.rotation.y = side * (Math.PI / 2);
    registry.register({
      id: side === -1 ? 'decal_fin_flash_L' : 'decal_fin_flash_R',
      stage: 'F_SKINNING',
      label: 'IAF Vertical Tail Fin Flash',
      object: ff,
      explodedOffset: [side * 0.5, 0.3, 0],
      startTime: 23.35,
      duration: 0.7,
      isDecal: true,
    });

    const ser = new THREE.Mesh(serialGeo, makeDecalMat(serialTextTex));
    ser.position.set(side * 0.072, 2.24, 5.05);
    ser.rotation.y = side * (Math.PI / 2);
    registry.register({
      id: side === -1 ? 'decal_serial_L' : 'decal_serial_R',
      stage: 'F_SKINNING',
      label: 'IAF Squadron Serial LA-5018',
      object: ser,
      explodedOffset: [side * 0.5, 0.3, 0],
      startTime: 23.42,
      duration: 0.65,
      isDecal: true,
    });
  }

  const disposeDecals = () => {
    roundelTex.dispose();
    finFlashTex.dispose();
    tejasTextTex.dispose();
    serialTextTex.dispose();
    decalMats.forEach((m) => m.dispose());
  };

  return { disposeDecals };
}
