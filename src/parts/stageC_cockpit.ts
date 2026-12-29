import * as THREE from 'three';
import { TEJAS_DIMS } from './airframeProfile';
import type { TejasMaterials } from './materials';
import type { PartsRegistry } from './types';

function createBubbleCanopyGeometry(
  zStart: number,
  zEnd: number,
  isFrameOnly: boolean
): THREE.BufferGeometry {
  if (!isFrameOnly) {
    // Sculpted teardrop bubble canopy mesh blending cleanly into rear dorsal spine
    const zSegs = 28;
    const aSegs = 20;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= zSegs; iz++) {
      const u = iz / zSegs; // 0 = front windscreen base, 1 = rear fairing
      const z = zStart + (zEnd - zStart) * u;
      // Sill curve rises smoothly at rear into dorsal spine blend
      const sillY = 0.27 + 0.08 * Math.sin(u * Math.PI) + 0.14 * Math.pow(u, 2.6);
      // Tall teardrop bubble arch peaking around u = 0.42, blending onto spine at rear
      const archEnv =
        Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.75) * (1 - 0.16 * u) +
        0.16 * Math.pow(u, 2.0);
      const height = 0.72 * archEnv;
      // Width narrows cleanly at front windscreen and tapers smoothly onto dorsal spine width
      const halfW =
        0.375 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.56) +
        0.04 +
        0.12 * Math.pow(u, 2.4);

      for (let ia = 0; ia <= aSegs; ia++) {
        const va = ia / aSegs;
        const ang = -Math.PI * 0.5 + va * Math.PI;
        const sinA = Math.sin(ang);
        const cosA = Math.cos(ang);
        const x = halfW * sinA * (1 + 0.08 * (1 - cosA));
        const y = sillY + height * Math.pow(Math.max(0, cosA), 0.82);

        positions.push(x, y, z);
        uvs.push(va, u);
      }
    }

    const cols = aSegs + 1;
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ia = 0; ia < aSegs; ia++) {
        const a = iz * cols + ia;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Canopy sill frame + front windscreen bow + rear canopy arch hoop
  const curvePts: THREE.Vector3[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const z = zStart + (zEnd - zStart) * u;
    const sillY = 0.27 + 0.08 * Math.sin(u * Math.PI) + 0.14 * Math.pow(u, 2.6);
    const halfW =
      0.375 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.56) +
      0.04 +
      0.12 * Math.pow(u, 2.4);
    curvePts.push(new THREE.Vector3(halfW, sillY, z));
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const z = zStart + (zEnd - zStart) * u;
    const sillY = 0.27 + 0.08 * Math.sin(u * Math.PI) + 0.14 * Math.pow(u, 2.6);
    const halfW =
      0.375 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.56) +
      0.04 +
      0.12 * Math.pow(u, 2.4);
    curvePts.push(new THREE.Vector3(-halfW, sillY, z));
  }
  const sillCurve = new THREE.CatmullRomCurve3(curvePts, true);
  return new THREE.TubeGeometry(sillCurve, 48, 0.024, 8, true);
}

export function buildStageCCockpit(
  registry: PartsRegistry,
  mats: TejasMaterials
): { canopyMesh: THREE.Mesh } {
  // 1. Cockpit Pressurized Tub (z = -4.55 to -2.42)
  const tubGroup = new THREE.Group();
  const tubFloor = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.06, 2.0),
    mats.cockpitTubMat
  );
  tubFloor.position.set(0, -0.09, -3.48);

  const sideConsoleL = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.25, 1.85),
    mats.cockpitTubMat
  );
  sideConsoleL.position.set(-0.27, 0.07, -3.48);

  const sideConsoleR = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.25, 1.85),
    mats.cockpitTubMat
  );
  sideConsoleR.position.set(0.27, 0.07, -3.48);

  const rearWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.44, 0.06),
    mats.cockpitTubMat
  );
  rearWall.position.set(0, 0.16, -2.52);

  const consoleLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.015, 0.55),
    mats.mfdScreenEmissive
  );
  consoleLed.position.set(-0.27, 0.20, -3.65);

  tubGroup.add(tubFloor, sideConsoleL, sideConsoleR, rearWall, consoleLed);
  registry.register({
    id: 'cockpit_tub',
    stage: 'C_COCKPIT',
    label: 'Pressurized Cockpit Tub',
    object: tubGroup,
    explodedOffset: [0, 1.1, -0.5],
    explodedRotation: [0.18, -0.15, 0.1],
    startTime: 7.05,
    duration: 0.9,
  });

  // 2. Martin-Baker Zero-Zero Ejection Seat (seated neatly inside bubble canopy)
  const seatGroup = new THREE.Group();
  seatGroup.position.set(0, -0.07, -3.30);

  const seatBucket = new THREE.Mesh(
    new THREE.BoxGeometry(0.30, 0.10, 0.34),
    mats.ejectionSeatMat
  );
  seatBucket.position.set(0, 0.05, -0.05);

  const seatCushion = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.05, 0.28),
    mats.seatCushionMat
  );
  seatCushion.position.set(0, 0.12, -0.06);

  const seatBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.54, 0.11),
    mats.ejectionSeatMat
  );
  seatBack.position.set(0, 0.34, 0.11);
  seatBack.rotation.x = 0.22;

  const backPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.23, 0.44, 0.055),
    mats.seatCushionMat
  );
  backPad.position.set(0, 0.34, 0.045);
  backPad.rotation.x = 0.22;

  const headrest = new THREE.Mesh(
    new THREE.BoxGeometry(0.20, 0.18, 0.14),
    mats.ejectionSeatMat
  );
  headrest.position.set(0, 0.64, 0.16);
  headrest.rotation.x = 0.18;

  for (const sx of [-0.13, 0.13]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.68, 0.042),
      mats.titaniumDark
    );
    rail.position.set(sx, 0.37, 0.19);
    rail.rotation.x = 0.22;
    seatGroup.add(rail);
  }

  const ejectLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.009, 8, 14),
    mats.wireYellow
  );
  ejectLoop.position.set(0, 0.14, -0.22);
  ejectLoop.rotation.x = 0.6;

  seatGroup.add(seatBucket, seatCushion, seatBack, backPad, headrest, ejectLoop);
  registry.register({
    id: 'ejection_seat',
    stage: 'C_COCKPIT',
    label: 'Zero-Zero Ejection Seat',
    object: seatGroup,
    explodedOffset: [0, 2.1, -0.5],
    explodedRotation: [-0.22, 0.3, 0.1],
    startTime: 7.35,
    duration: 0.9,
  });

  // 3. Instrument Panel + Glowing MFDs + HUD Combiner
  const panelGroup = new THREE.Group();
  panelGroup.position.set(0, 0.22, -4.16);

  const glareshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.20, 0.24),
    mats.ejectionSeatMat
  );
  glareshield.rotation.x = 0.35;

  for (const mx of [-0.115, 0, 0.115]) {
    const mfd = new THREE.Mesh(
      new THREE.PlaneGeometry(0.09, 0.08),
      mats.mfdScreenEmissive
    );
    mfd.position.set(mx, 0.01, 0.125);
    mfd.rotation.y = Math.PI;
    mfd.rotation.x = -0.35;
    panelGroup.add(mfd);
  }

  const hudFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.038, 0.13),
    mats.titaniumDark
  );
  hudFrame.position.set(0, 0.13, -0.02);

  const hudCombiner = new THREE.Mesh(
    new THREE.PlaneGeometry(0.13, 0.12),
    mats.hudGlass
  );
  hudCombiner.position.set(0, 0.21, 0.02);
  hudCombiner.rotation.x = 0.55;

  panelGroup.add(glareshield, hudFrame, hudCombiner);
  registry.register({
    id: 'instrument_panel',
    stage: 'C_COCKPIT',
    label: 'Glass Cockpit MFDs & HUD',
    object: panelGroup,
    explodedOffset: [-1.8, 2.4, -1.8],
    explodedRotation: [0.3, -0.4, 0.2],
    startTime: 7.65,
    duration: 0.8,
  });

  // 4. HOTAS Control Stick & Throttle Quadrant
  const stickGroup = new THREE.Group();
  stickGroup.position.set(0, -0.02, -3.72);
  const stickShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.02, 0.20, 10),
    mats.darkChassisMetal
  );
  stickShaft.position.set(0, 0.10, 0);
  stickShaft.rotation.x = 0.15;
  const stickGrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.075, 0.05),
    mats.ejectionSeatMat
  );
  stickGrip.position.set(0, 0.20, 0.02);
  const throttle = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.085, 0.12),
    mats.titaniumDark
  );
  throttle.position.set(-0.26, 0.21, -0.02);
  stickGroup.add(stickShaft, stickGrip, throttle);

  registry.register({
    id: 'control_stick',
    stage: 'C_COCKPIT',
    label: 'HOTAS Flight Control Stick',
    object: stickGroup,
    explodedOffset: [1.6, 2.2, -1.5],
    explodedRotation: [0.4, 0.3, -0.3],
    startTime: 7.85,
    duration: 0.7,
  });

  // 5. Stacked Nose Avionics LRUs (Digital FBW & Mission Computer Boxes)
  const avionicsConfigs = [
    { id: 'avionics_box_1', pos: [0, -0.15, -4.62] as [number, number, number], size: [0.36, 0.15, 0.26] as [number, number, number], t: 8.05, off: [-2.0, 1.5, -2.0] as [number, number, number] },
    { id: 'avionics_box_2', pos: [-0.14, 0.03, -4.65] as [number, number, number], size: [0.22, 0.16, 0.24] as [number, number, number], t: 8.18, off: [-2.2, 2.0, -2.2] as [number, number, number] },
    { id: 'avionics_box_3', pos: [0.14, 0.03, -4.65] as [number, number, number], size: [0.22, 0.16, 0.24] as [number, number, number], t: 8.3, off: [2.2, 2.0, -2.2] as [number, number, number] },
  ];

  for (const av of avionicsConfigs) {
    const grp = new THREE.Group();
    grp.position.set(...av.pos);
    const box = new THREE.Mesh(new THREE.BoxGeometry(...av.size), mats.darkChassisMetal);
    const heatSinks = new THREE.Mesh(
      new THREE.BoxGeometry(av.size[0] * 0.85, av.size[1] * 0.15, av.size[2] * 0.9),
      mats.titaniumDark
    );
    heatSinks.position.y = av.size[1] * 0.52;
    const statusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.02, 0.02),
      mats.wireOrange
    );
    statusLed.position.set(0, 0, -av.size[2] * 0.51);
    grp.add(box, heatSinks, statusLed);

    registry.register({
      id: av.id,
      stage: 'C_COCKPIT',
      label: 'DFCC & Mission Avionics LRU',
      object: grp,
      explodedOffset: av.off,
      explodedRotation: [0.3, 0.4, 0.3],
      startTime: av.t,
      duration: 0.72,
    });
  }

  // 6. AESA / Multimode Fire-Control Radar Dish (inside nose cone behind z = -5.06)
  const radarGroup = new THREE.Group();
  radarGroup.position.set(0, -0.10, -5.02);
  const gimbal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.15, 0.20, 16),
    mats.titaniumDark
  );
  gimbal.rotation.x = Math.PI / 2;
  gimbal.position.z = 0.14;
  const dishPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.035, 28),
    mats.brassCombustor
  );
  dishPlate.rotation.x = Math.PI / 2 + 0.08;
  for (let r = -3; r <= 3; r++) {
    const barW = Math.sqrt(Math.max(0.01, 0.25 * 0.25 - (r * 0.068) ** 2)) * 1.85;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(barW, 0.016, 0.042),
      mats.engineBrushedSteel
    );
    bar.position.set(0, r * 0.068, -0.005);
    dishPlate.add(bar);
  }
  radarGroup.add(gimbal, dishPlate);

  registry.register({
    id: 'radar_dish',
    stage: 'C_COCKPIT',
    label: 'AESA / EL/M-2032 Radar Array',
    object: radarGroup,
    explodedOffset: [0, 1.4, -3.2],
    explodedRotation: [0.25, 0.35, 0.5],
    startTime: 8.5,
    duration: 0.75,
  });

  // 7. Pointed Drooped Nose Cone / Radome (z = -4.80 forward to z = -6.95)
  // NOTE: LatheGeometry revolves around +Y; rotateX(-PI/2) maps +Y -> -Z (forward)!
  // So yAxis = 0 is the WIDE base (r = 0.45) at z = -4.80, and yAxis = radomeLen is the SHARP tip (r = 0.014) at z = -6.95!
  const radomeLen = TEJAS_DIMS.RADOME_BASE_Z - TEJAS_DIMS.NOSE_TIP_Z; // 2.15m
  const radomePts: THREE.Vector2[] = [];
  const rSteps = 24;
  // Close rear face slightly so open base looks solid during fly-in
  radomePts.push(new THREE.Vector2(0.41, 0));
  for (let i = 0; i <= rSteps; i++) {
    const t = i / rSteps; // 0 = wide fuselage bulkhead base, 1 = sharp nose tip
    const yAxis = t * radomeLen;
    // Sleek tangent-ogive fighter radome tapering cleanly to tip
    const r = 0.014 + 0.436 * Math.pow(1 - t, 0.74);
    radomePts.push(new THREE.Vector2(r, yAxis));
  }
  const radomeGeo = new THREE.LatheGeometry(radomePts, 36);
  radomeGeo.rotateX(-Math.PI / 2);
  // Subtle authentic Tejas nose droop (-2.3 deg downward tilt toward -Y)
  radomeGeo.rotateX(-0.04);

  const radomeMesh = new THREE.Mesh(radomeGeo, mats.radomeGrey);
  radomeMesh.position.set(0, -0.10, TEJAS_DIMS.RADOME_BASE_Z);

  registry.register({
    id: 'nose_cone_radome',
    stage: 'C_COCKPIT',
    label: 'Dielectric Composite Radome',
    object: radomeMesh,
    explodedOffset: [0, 0.45, -3.6],
    explodedRotation: [0.12, 0.2, 0.25],
    startTime: 9.0,
    duration: 1.0,
    isLargePanel: true,
    soundCue: 'heavy',
  });

  // 8. Nose Pitot Tube (attached cleanly to drooped radome tip at z = -6.95)
  const pitotGroup = new THREE.Group();
  pitotGroup.position.set(0, -0.186, TEJAS_DIMS.NOSE_TIP_Z);
  const pitotBase = new THREE.Mesh(
    new THREE.ConeGeometry(0.02, 0.16, 12),
    mats.titaniumDark
  );
  pitotBase.rotation.x = -Math.PI / 2;
  pitotBase.position.z = -0.07;
  const pitotShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.012, 0.62, 10),
    mats.engineBrushedSteel
  );
  pitotShaft.rotation.x = -Math.PI / 2;
  pitotShaft.position.z = -0.42;
  pitotGroup.add(pitotBase, pitotShaft);

  registry.register({
    id: 'pitot_tube',
    stage: 'C_COCKPIT',
    label: 'Nose Air-Data Pitot Boom',
    object: pitotGroup,
    explodedOffset: [0, 0.25, -3.8],
    explodedRotation: [0.15, 0, 0.3],
    startTime: 9.6,
    duration: 0.75,
  });

  // 9. Canopy Frame (sill + front windscreen bow)
  const frameGroup = new THREE.Group();
  const sillMesh = new THREE.Mesh(
    createBubbleCanopyGeometry(TEJAS_DIMS.COCKPIT_START_Z, TEJAS_DIMS.COCKPIT_END_Z, true),
    mats.canopyFrameMat
  );

  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.30, -4.02),
    new THREE.Vector3(-0.24, 0.69, -3.96),
    new THREE.Vector3(0, 0.82, -3.92),
    new THREE.Vector3(0.24, 0.69, -3.96),
    new THREE.Vector3(0.34, 0.30, -4.02),
  ]);
  const bowMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bowCurve, 20, 0.024, 8, false),
    mats.canopyFrameMat
  );
  frameGroup.add(sillMesh, bowMesh);

  registry.register({
    id: 'canopy_frame',
    stage: 'C_COCKPIT',
    label: 'Carbon-Composite Canopy Frame',
    object: frameGroup,
    explodedOffset: [0, 3.2, -0.5],
    explodedRotation: [0.18, -0.15, 0],
    startTime: 10.1,
    duration: 0.85,
  });

  // 10. Tall Teardrop Gold/Amber Bubble Canopy Glass (lowers slowly & seals at 22.0-23.5s!)
  const canopyMesh = new THREE.Mesh(
    createBubbleCanopyGeometry(TEJAS_DIMS.COCKPIT_START_Z, TEJAS_DIMS.COCKPIT_END_Z, false),
    mats.canopyGlass
  );
  registry.register({
    id: 'canopy_glass',
    stage: 'F_SKINNING',
    label: 'Gold-Tinted Bubble Canopy',
    object: canopyMesh,
    explodedOffset: [0, 5.4, -0.6],
    explodedRotation: [-0.08, 0, 0],
    arcLift: [0, 0.35, 0],
    startTime: 22.05,
    duration: 1.45,
    soundCue: 'glass',
  });

  // 11. Starboard Fixed In-Flight Refuelling Probe (Cobham IFR probe on right side of nose)
  const probeGroup = new THREE.Group();
  const probeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.45, -0.02, -3.85),
    new THREE.Vector3(0.54, 0.02, -4.45),
    new THREE.Vector3(0.50, 0.01, -5.05),
    new THREE.Vector3(0.45, -0.02, -5.65),
  ]);
  const probeTube = new THREE.Mesh(
    new THREE.TubeGeometry(probeCurve, 20, 0.032, 10, false),
    mats.airframeLightGrey
  );
  const probeNozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.032, 0.16, 12),
    mats.engineBrushedSteel
  );
  probeNozzle.rotation.x = Math.PI / 2;
  probeNozzle.position.set(0.45, -0.02, -5.72);

  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.06, 0.34),
    mats.airframeDarkTrim
  );
  bracket.position.set(0.40, -0.02, -3.95);
  probeGroup.add(probeTube, probeNozzle, bracket);

  registry.register({
    id: 'refuelling_probe',
    stage: 'F_SKINNING',
    label: 'In-Flight Refuelling Probe',
    object: probeGroup,
    explodedOffset: [2.4, 0.9, -1.2],
    explodedRotation: [0.15, 0.4, -0.25],
    startTime: 22.65,
    duration: 0.75,
  });

  return { canopyMesh };
}
