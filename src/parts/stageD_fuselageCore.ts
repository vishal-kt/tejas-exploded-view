import * as THREE from 'three';
import type { TejasMaterials } from './materials';
import type { PartsRegistry } from './types';

function createIntakeAssembly(side: -1 | 1, mats: TejasMaterials): THREE.Group {
  const grp = new THREE.Group();

  // Wing-shielded bifurcated side intake (z = -2.50 to +1.05, tucked beneath wing root)
  // Built as a lofted swept D-shaped outer shroud + dark inner duct
  const zSegs = 10;
  const aSegs = 16;
  const positions: number[] = [];
  const indices: number[] = [];

  const sampleIntakeRing = (u: number, ang: number, isInner: boolean) => {
    const zBase = -2.42 + u * 3.45;
    // Slight swept-back top lip like real Tejas intake (~12 deg top overhang)
    const sweepZ = -0.14 * Math.sin(ang) * (1 - u);
    const z = zBase + sweepZ;

    // Cross section tapers inward smoothly as it blends into the fuselage flank
    const taper = 1 - 0.34 * Math.pow(u, 1.4);
    const cx = side * (0.79 - 0.23 * Math.pow(u, 1.5));
    const cy = -0.10 + 0.08 * Math.pow(u, 1.2);

    const hw = (isInner ? 0.145 : 0.195) * taper;
    const hh = (isInner ? 0.21 : 0.265) * taper;

    // D-shaped fighter intake (flatter inboard wall next to splitter, curved outboard cowl)
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    let lx = cosA * hw;
    const ly = sinA * hh;
    if (cosA * side < 0) {
      // Flatten inboard face parallel to fuselage splitter
      lx *= 0.65;
    } else {
      // Smooth rounded D outer lip
      lx *= 1.1;
    }
    return { x: cx + lx, y: cy + ly, z };
  };

  // Outer shell + inner duct shell
  const cols = aSegs + 1;
  const countPerShell = (zSegs + 1) * cols;

  for (const isInner of [false, true]) {
    for (let iz = 0; iz <= zSegs; iz++) {
      const u = iz / zSegs;
      for (let ia = 0; ia <= aSegs; ia++) {
        const ang = (ia / aSegs) * Math.PI * 2;
        const p = sampleIntakeRing(u, ang, isInner);
        positions.push(p.x, p.y, p.z);
      }
    }
  }

  // Outer faces (outward normals)
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const a = iz * cols + ia;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Inner throat faces (inward normals facing into intake duct)
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const a = countPerShell + iz * cols + ia;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Front bevel ring connecting outer & inner lip at iz = 0
  for (let ia = 0; ia < aSegs; ia++) {
    const o0 = ia;
    const o1 = ia + 1;
    const i0 = countPerShell + ia;
    const i1 = countPerShell + ia + 1;
    indices.push(o0, i0, o1, o1, i0, i1);
  }

  const cowlGeo = new THREE.BufferGeometry();
  cowlGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  cowlGeo.setIndex(indices);
  cowlGeo.computeVertexNormals();
  const cowlMesh = new THREE.Mesh(cowlGeo, mats.airframeLightGrey);

  // Dark recessed S-duct interior curving inward to the engine fan face
  const ductCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.78, -0.10, -2.32),
    new THREE.Vector3(side * 0.72, -0.07, -1.05),
    new THREE.Vector3(side * 0.50, -0.02, 0.15),
    new THREE.Vector3(side * 0.20, 0.0, 0.98),
  ]);
  const innerDuct = new THREE.Mesh(
    new THREE.TubeGeometry(ductCurve, 22, 0.165, 14, false),
    mats.darkInterior
  );
  innerDuct.scale.set(0.84, 1.15, 1);

  // Sleek dark diverter splitter wedge separating intake from fuselage boundary layer
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.36, 0.55),
    mats.titaniumDark
  );
  splitter.position.set(side * 0.61, -0.10, -2.14);

  grp.add(cowlMesh, innerDuct, splitter);
  return grp;
}

export function buildStageDFuselageCore(
  registry: PartsRegistry,
  mats: TejasMaterials
): void {
  // 1. Internal Translucent / Red-Tinted Fuel Tanks (visible inside core before skinning!)
  const fwdTank = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.36, 1.75),
    mats.fuelTankTranslucent
  );
  fwdTank.position.set(0, -0.02, -1.15);
  registry.register({
    id: 'fuel_tank_internal_fwd',
    stage: 'D_CORE',
    label: 'Forward Fuselage Fuel Cell',
    object: fwdTank,
    explodedOffset: [0, 3.0, -0.4],
    explodedRotation: [0.2, 0.35, 0.15],
    startTime: 2.85,
    duration: 0.85,
  });

  const aftTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.26, 1.25, 16),
    mats.fuelTankTranslucent
  );
  aftTank.rotation.x = Math.PI / 2;
  aftTank.position.set(0, 0.28, 0.55);
  registry.register({
    id: 'fuel_tank_internal_aft',
    stage: 'D_CORE',
    label: 'Saddle Spine Fuel Cell',
    object: aftTank,
    explodedOffset: [0, 3.4, 0.8],
    explodedRotation: [-0.25, -0.3, 0.2],
    startTime: 3.05,
    duration: 0.85,
  });

  // 2. Nose-to-Tail Multi-Color Wiring Harnesses & Hydraulic Bundles
  const harnessSpecs = [
    {
      id: 'wiring_harness_L',
      pts: [
        new THREE.Vector3(-0.26, 0.04, -4.7),
        new THREE.Vector3(-0.42, 0.02, -2.5),
        new THREE.Vector3(-0.46, 0.12, 0.2),
        new THREE.Vector3(-0.38, 0.08, 3.8),
      ],
      mat: mats.wireRed,
      t: 3.15,
      off: [-2.4, 1.4, -0.5] as [number, number, number],
    },
    {
      id: 'wiring_harness_R',
      pts: [
        new THREE.Vector3(0.26, 0.04, -4.7),
        new THREE.Vector3(0.42, 0.02, -2.5),
        new THREE.Vector3(0.46, 0.12, 0.2),
        new THREE.Vector3(0.38, 0.08, 3.8),
      ],
      mat: mats.wireBlue,
      t: 3.25,
      off: [2.4, 1.4, -0.5] as [number, number, number],
    },
    {
      id: 'wiring_harness_spine',
      pts: [
        new THREE.Vector3(0.05, 0.22, -2.4),
        new THREE.Vector3(0.08, 0.36, -0.2),
        new THREE.Vector3(0.05, 0.42, 2.2),
        new THREE.Vector3(0.02, 0.32, 4.4),
      ],
      mat: mats.wireYellow,
      t: 3.35,
      off: [0, 3.3, 0.5] as [number, number, number],
    },
    {
      id: 'hydraulic_bundle_belly',
      pts: [
        new THREE.Vector3(-0.12, -0.30, -3.8),
        new THREE.Vector3(-0.16, -0.32, -1.0),
        new THREE.Vector3(-0.14, -0.30, 1.6),
        new THREE.Vector3(-0.12, -0.28, 4.2),
      ],
      mat: mats.wireOrange,
      t: 3.45,
      off: [-1.4, -2.2, 0.4] as [number, number, number],
    },
  ];

  for (const hs of harnessSpecs) {
    const curve = new THREE.CatmullRomCurve3(hs.pts);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, 0.022, 8, false),
      hs.mat
    );
    registry.register({
      id: hs.id,
      stage: 'D_CORE',
      label: 'Fly-by-Wire Avionics Harness',
      object: tube,
      explodedOffset: hs.off,
      explodedRotation: [0.15, 0.2, 0.15],
      startTime: hs.t,
      duration: 0.78,
    });
  }

  // 3. Structural Fuselage Spine & Dorsal Fairing Backbone
  const spineGroup = new THREE.Group();
  const spineBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.18, 6.8),
    mats.keelAlloy
  );
  spineBeam.position.set(0, 0.52, 1.15);
  // Cross stiffeners along dorsal spine
  for (let z = -1.8; z <= 4.2; z += 0.85) {
    const clamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.12, 0.06),
      mats.darkChassisMetal
    );
    clamp.position.set(0, 0.48, z);
    spineGroup.add(clamp);
  }
  spineGroup.add(spineBeam);

  registry.register({
    id: 'fuselage_spine',
    stage: 'D_CORE',
    label: 'Upper Dorsal Spine Truss',
    object: spineGroup,
    explodedOffset: [0, 3.8, 0.8],
    explodedRotation: [-0.2, 0.15, 0],
    startTime: 8.65,
    duration: 0.9,
  });

  // Internal dorsal avionics spine shroud running behind cockpit canopy toward tail root
  const fairingShape = new THREE.Shape();
  fairingShape.moveTo(-0.22, 0);
  fairingShape.quadraticCurveTo(-0.15, 0.22, 0, 0.25);
  fairingShape.quadraticCurveTo(0.15, 0.22, 0.22, 0);
  fairingShape.closePath();
  const fairingGeo = new THREE.ExtrudeGeometry(fairingShape, {
    depth: 5.4,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  const dorsalFairing = new THREE.Mesh(fairingGeo, mats.titaniumDark);
  dorsalFairing.position.set(0, 0.46, -2.05);

  registry.register({
    id: 'dorsal_fairing',
    stage: 'D_CORE',
    label: 'Dorsal Avionics Spine Fairing',
    object: dorsalFairing,
    explodedOffset: [0, 3.6, 1.2],
    explodedRotation: [-0.15, 0.25, 0],
    startTime: 8.95,
    duration: 0.9,
    isLargePanel: true,
  });

  // 4. Side Air Intakes (Left & Right simultaneous mirror symmetry moment at 9.45s!)
  const intakeL = createIntakeAssembly(-1, mats);
  registry.register({
    id: 'intake_L',
    stage: 'D_CORE',
    label: 'Bifurcated Air Intake (Port)',
    object: intakeL,
    explodedOffset: [-4.1, 0.35, -0.4],
    explodedRotation: [0.1, -0.4, 0.25],
    arcLift: [-0.4, 0.45, -0.2],
    startTime: 9.45,
    duration: 1.05,
    isLargePanel: true,
    soundCue: 'heavy',
  });

  const intakeR = createIntakeAssembly(1, mats);
  registry.register({
    id: 'intake_R',
    stage: 'D_CORE',
    label: 'Bifurcated Air Intake (Starboard)',
    object: intakeR,
    explodedOffset: [4.1, 0.35, -0.4],
    explodedRotation: [0.1, 0.4, -0.25],
    arcLift: [0.4, 0.45, -0.2],
    startTime: 9.45,
    duration: 1.05,
    isLargePanel: true,
    soundCue: 'heavy',
  });
}
