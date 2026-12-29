import * as THREE from 'three';
import { TEJAS_DIMS, sampleFuselagePoint } from './airframeProfile';
import type { TejasMaterials } from './materials';
import type { PartsRegistry } from './types';

function createStrutBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  radialSegments = 8
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function createWheelAssembly(
  radius: number,
  width: number,
  mats: TejasMaterials
): THREE.Group {
  const group = new THREE.Group();

  // Outer sculpted tyre profile via LatheGeometry (rounded shoulder, flat tread)
  const rimR = radius * 0.52;
  const halfW = width * 0.5;
  const pts = [
    new THREE.Vector2(rimR, -halfW * 0.78),
    new THREE.Vector2(radius * 0.86, -halfW),
    new THREE.Vector2(radius, -halfW * 0.62),
    new THREE.Vector2(radius, halfW * 0.62),
    new THREE.Vector2(radius * 0.86, halfW),
    new THREE.Vector2(rimR, halfW * 0.78),
  ];
  const tyreGeo = new THREE.LatheGeometry(pts, 28);
  tyreGeo.rotateZ(Math.PI / 2);
  const tyre = new THREE.Mesh(tyreGeo, mats.tyreRubber);
  group.add(tyre);

  // Machined alloy hub + center cap
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.98, rimR * 0.98, width * 0.84, 20);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.wheelHubAlloy);
  group.add(hub);

  const capGeo = new THREE.CylinderGeometry(rimR * 0.36, rimR * 0.36, width * 0.94, 14);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, mats.darkChassisMetal);
  group.add(cap);

  // Brake caliper / bolts ring
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const lugGeo = new THREE.CylinderGeometry(0.014, 0.014, width * 0.88, 6);
    lugGeo.rotateZ(Math.PI / 2);
    const lug = new THREE.Mesh(lugGeo, mats.titaniumDark);
    lug.position.set(0, Math.cos(ang) * rimR * 0.66, Math.sin(ang) * rimR * 0.66);
    group.add(lug);
  }

  return group;
}

function createBulkheadMesh(
  z: number,
  innerScale: number,
  thickness: number,
  mats: TejasMaterials
): THREE.Mesh {
  const outerShape = new THREE.Shape();
  const segs = 36;
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const p = sampleFuselagePoint(z, theta);
    const ox = p.x * 0.93;
    const oy = p.y * 0.93;
    if (i === 0) outerShape.moveTo(ox, oy);
    else outerShape.lineTo(ox, oy);
  }

  // Central duct / spine cut-out hole
  const hole = new THREE.Path();
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const p = sampleFuselagePoint(z, theta);
    const ix = p.x * innerScale;
    const iy = p.y * innerScale;
    if (i === 0) hole.moveTo(ix, iy);
    else hole.lineTo(ix, iy);
  }
  outerShape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(geo, mats.darkChassisMetal);
  mesh.position.set(0, 0, z);
  return mesh;
}

export function buildStageAChassis(registry: PartsRegistry, mats: TejasMaterials): {
  gearCompressionGroupParts: THREE.Object3D[];
} {
  const groundY = TEJAS_DIMS.GROUND_Y;
  const gearCompressionGroupParts: THREE.Object3D[] = [];

  // 1. Twin Nose Wheels (x = +/-0.125, z = -3.85, radius = 0.21)
  const noseWheelR = 0.21;
  const noseWheelY = groundY + noseWheelR;
  const noseZ = -3.85;

  const noseWheelL = createWheelAssembly(noseWheelR, 0.11, mats);
  noseWheelL.position.set(-0.125, noseWheelY, noseZ);
  gearCompressionGroupParts.push(noseWheelL);
  registry.register({
    id: 'nose_wheel_L',
    stage: 'A_CHASSIS',
    label: 'Nose Wheel (Port)',
    object: noseWheelL,
    explodedOffset: [-2.4, -0.7, -1.8],
    explodedRotation: [0.4, -0.6, 0.5],
    arcLift: [-0.6, 0.6, -0.4],
    startTime: 0.05,
    duration: 0.85,
  });

  const noseWheelRMesh = createWheelAssembly(noseWheelR, 0.11, mats);
  noseWheelRMesh.position.set(0.125, noseWheelY, noseZ);
  gearCompressionGroupParts.push(noseWheelRMesh);
  registry.register({
    id: 'nose_wheel_R',
    stage: 'A_CHASSIS',
    label: 'Nose Wheel (Starboard)',
    object: noseWheelRMesh,
    explodedOffset: [2.4, -0.7, -1.8],
    explodedRotation: [-0.4, 0.6, -0.5],
    arcLift: [0.6, 0.6, -0.4],
    startTime: 0.12,
    duration: 0.85,
  });

  // 2. Nose Gear Oleo Strut + Scissors + Taxi Lamp
  const noseStrutGroup = new THREE.Group();
  noseStrutGroup.position.set(0, 0, noseZ);
  // Upper outer cylinder
  const nUpper = createStrutBetween(
    new THREE.Vector3(0, -0.35, 0),
    new THREE.Vector3(0, -0.78, 0),
    0.048,
    mats.strutWhite,
    14
  );
  // Lower chrome oleo piston
  const nPiston = createStrutBetween(
    new THREE.Vector3(0, -0.74, 0),
    new THREE.Vector3(0, noseWheelY, 0),
    0.032,
    mats.strutChrome,
    12
  );
  // Axle
  const nAxle = createStrutBetween(
    new THREE.Vector3(-0.14, noseWheelY, 0),
    new THREE.Vector3(0.14, noseWheelY, 0),
    0.022,
    mats.titaniumDark,
    10
  );
  // Forward drag brace
  const nDrag = createStrutBetween(
    new THREE.Vector3(0, -0.38, -0.32),
    new THREE.Vector3(0, -0.72, -0.02),
    0.022,
    mats.strutWhite,
    8
  );
  // Torque link scissors
  const nScissor1 = createStrutBetween(
    new THREE.Vector3(0, -0.72, 0.04),
    new THREE.Vector3(0, -0.88, 0.11),
    0.014,
    mats.titaniumDark,
    6
  );
  const nScissor2 = createStrutBetween(
    new THREE.Vector3(0, -0.88, 0.11),
    new THREE.Vector3(0, noseWheelY + 0.02, 0.03),
    0.014,
    mats.titaniumDark,
    6
  );
  // Taxi lamp housing
  const lampMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.05, 12),
    mats.wheelHubAlloy
  );
  lampMesh.rotation.x = Math.PI / 2;
  lampMesh.position.set(0, -0.66, -0.06);

  noseStrutGroup.add(nUpper, nPiston, nAxle, nDrag, nScissor1, nScissor2, lampMesh);
  registry.register({
    id: 'nose_gear_strut',
    stage: 'A_CHASSIS',
    label: 'Nose Landing Gear Strut',
    object: noseStrutGroup,
    explodedOffset: [0, 2.2, -2.5],
    explodedRotation: [0.45, 0.2, 0],
    startTime: 0.28,
    duration: 0.9,
  });

  // 3. Main Wheels (x = +/-1.26, z = +1.18, radius = 0.34)
  const mainWheelR = 0.34;
  const mainWheelY = groundY + mainWheelR;
  const mainZ = 1.18;
  const mainTrackX = 1.26;

  const mainWheelL = createWheelAssembly(mainWheelR, 0.20, mats);
  mainWheelL.position.set(-mainTrackX, mainWheelY, mainZ);
  gearCompressionGroupParts.push(mainWheelL);
  registry.register({
    id: 'main_wheel_L',
    stage: 'A_CHASSIS',
    label: 'Main Wheel (Port)',
    object: mainWheelL,
    explodedOffset: [-3.4, -0.6, 0.5],
    explodedRotation: [0.3, -0.7, 0.6],
    arcLift: [-0.8, 0.8, 0.2],
    startTime: 0.18,
    duration: 0.9,
  });

  const mainWheelRMesh = createWheelAssembly(mainWheelR, 0.20, mats);
  mainWheelRMesh.position.set(mainTrackX, mainWheelY, mainZ);
  gearCompressionGroupParts.push(mainWheelRMesh);
  registry.register({
    id: 'main_wheel_R',
    stage: 'A_CHASSIS',
    label: 'Main Wheel (Starboard)',
    object: mainWheelRMesh,
    explodedOffset: [3.4, -0.6, 0.5],
    explodedRotation: [-0.3, 0.7, -0.6],
    arcLift: [0.8, 0.8, 0.2],
    startTime: 0.24,
    duration: 0.9,
  });

  // 4. Main Gear Struts (L & R)
  for (const side of [-1, 1] as const) {
    const strutGroup = new THREE.Group();
    const topAttach = new THREE.Vector3(side * 0.64, -0.22, mainZ - 0.12);
    const midJoint = new THREE.Vector3(side * 1.02, -0.66, mainZ + 0.02);
    const axleEnd = new THREE.Vector3(side * 1.15, mainWheelY, mainZ);

    const upperLeg = createStrutBetween(topAttach, midJoint, 0.058, mats.strutWhite, 14);
    const lowerPiston = createStrutBetween(midJoint, axleEnd, 0.038, mats.strutChrome, 12);
    const hubStub = createStrutBetween(
      axleEnd,
      new THREE.Vector3(side * mainTrackX, mainWheelY, mainZ),
      0.034,
      mats.titaniumDark,
      10
    );
    const sideActuator = createStrutBetween(
      new THREE.Vector3(side * 0.42, -0.34, mainZ + 0.18),
      midJoint,
      0.026,
      mats.strutWhite,
      8
    );
    const fwdBrace = createStrutBetween(
      new THREE.Vector3(side * 0.58, -0.28, mainZ - 0.52),
      midJoint,
      0.024,
      mats.titaniumDark,
      8
    );

    strutGroup.add(upperLeg, lowerPiston, hubStub, sideActuator, fwdBrace);
    registry.register({
      id: side === -1 ? 'main_gear_strut_L' : 'main_gear_strut_R',
      stage: 'A_CHASSIS',
      label: side === -1 ? 'Main Gear Strut (Port)' : 'Main Gear Strut (Starboard)',
      object: strutGroup,
      explodedOffset: [side * 2.8, 2.0, 0.8],
      explodedRotation: [0.35, side * -0.45, side * 0.55],
      startTime: side === -1 ? 0.42 : 0.5,
      duration: 0.9,
    });
  }

  // 5. Gear Doors (6 open bay doors around nose & main gear wells)
  const gearDoorsConfig = [
    {
      id: 'gear_door_nose_L',
      pos: [-0.21, -0.58, noseZ] as [number, number, number],
      size: [0.02, 0.34, 0.82] as [number, number, number],
      rot: [0, 0, 0.25] as [number, number, number],
      offset: [-1.8, -1.2, -1.4] as [number, number, number],
      t: 0.65,
    },
    {
      id: 'gear_door_nose_R',
      pos: [0.21, -0.58, noseZ] as [number, number, number],
      size: [0.02, 0.34, 0.82] as [number, number, number],
      rot: [0, 0, -0.25] as [number, number, number],
      offset: [1.8, -1.2, -1.4] as [number, number, number],
      t: 0.72,
    },
    {
      id: 'gear_door_main_L',
      pos: [-0.88, -0.56, mainZ - 0.08] as [number, number, number],
      size: [0.022, 0.46, 0.96] as [number, number, number],
      rot: [0, 0, 0.22] as [number, number, number],
      offset: [-2.8, -1.1, 0.4] as [number, number, number],
      t: 0.8,
    },
    {
      id: 'gear_door_main_R',
      pos: [0.88, -0.56, mainZ - 0.08] as [number, number, number],
      size: [0.022, 0.46, 0.96] as [number, number, number],
      rot: [0, 0, -0.22] as [number, number, number],
      offset: [2.8, -1.1, 0.4] as [number, number, number],
      t: 0.88,
    },
    {
      id: 'gear_door_inner_L',
      pos: [-0.32, -0.60, mainZ - 0.2] as [number, number, number],
      size: [0.02, 0.38, 1.05] as [number, number, number],
      rot: [0, 0, 0.16] as [number, number, number],
      offset: [-1.4, -1.6, 0.6] as [number, number, number],
      t: 0.95,
    },
    {
      id: 'gear_door_inner_R',
      pos: [0.32, -0.60, mainZ - 0.2] as [number, number, number],
      size: [0.02, 0.38, 1.05] as [number, number, number],
      rot: [0, 0, -0.16] as [number, number, number],
      offset: [1.4, -1.6, 0.6] as [number, number, number],
      t: 1.02,
    },
  ];

  for (const gd of gearDoorsConfig) {
    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(...gd.size),
      mats.airframeLightGrey
    );
    doorMesh.position.set(...gd.pos);
    doorMesh.rotation.set(...gd.rot);
    registry.register({
      id: gd.id,
      stage: 'A_CHASSIS',
      label: 'Landing Gear Bay Door',
      object: doorMesh,
      explodedOffset: gd.offset,
      explodedRotation: [0.5, 0.4, 0.4],
      startTime: gd.t,
      duration: 0.7,
    });
  }

  // 6. Central Keel Beam (structural I-beam along belly centerline)
  const keelGroup = new THREE.Group();
  const keelLen = 8.9;
  const keelCenterZ = 0.25;
  const keelWeb = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.18, keelLen),
    mats.keelAlloy
  );
  keelWeb.position.set(0, -0.34, keelCenterZ);
  const keelBottomFlange = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.035, keelLen),
    mats.darkChassisMetal
  );
  keelBottomFlange.position.set(0, -0.43, keelCenterZ);
  const keelTopFlange = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.03, keelLen * 0.96),
    mats.darkChassisMetal
  );
  keelTopFlange.position.set(0, -0.25, keelCenterZ);
  keelGroup.add(keelWeb, keelBottomFlange, keelTopFlange);

  registry.register({
    id: 'keel_beam',
    stage: 'A_CHASSIS',
    label: 'Central Structural Keel Beam',
    object: keelGroup,
    explodedOffset: [0, 3.6, -1.2],
    explodedRotation: [0.22, 0.12, -0.1],
    startTime: 1.15,
    duration: 1.05,
    soundCue: 'heavy',
  });

  // 7. Central Chassis Lattice / Warren-Truss Spaceframe (split into 3 locking modules)
  const buildTrussSide = (side: -1 | 1): THREE.Group => {
    const grp = new THREE.Group();
    const zNodes = [-3.6, -2.4, -1.2, 0.0, 1.2, 2.4, 3.6, 4.5];
    const xBase = side * 0.34;
    const xTop = side * 0.28;
    const yBot = -0.28;
    const yTop = 0.22;

    for (let i = 0; i < zNodes.length - 1; i++) {
      const z0 = zNodes[i];
      const z1 = zNodes[i + 1];
      const flare0 = i < 2 ? 0.78 : i > 5 ? 0.85 : 1.0;
      const flare1 = i + 1 < 2 ? 0.78 : i + 1 > 5 ? 0.85 : 1.0;

      const b0 = new THREE.Vector3(xBase * flare0, yBot, z0);
      const b1 = new THREE.Vector3(xBase * flare1, yBot, z1);
      const t0 = new THREE.Vector3(xTop * flare0, yTop, z0);
      const t1 = new THREE.Vector3(xTop * flare1, yTop, z1);

      grp.add(
        createStrutBetween(b0, b1, 0.022, mats.darkChassisMetal, 8),
        createStrutBetween(t0, t1, 0.022, mats.darkChassisMetal, 8),
        createStrutBetween(b0, t0, 0.018, mats.darkChassisMetal, 8),
        createStrutBetween(b0, t1, 0.016, mats.keelAlloy, 8)
      );
    }
    return grp;
  };

  registry.register({
    id: 'central_chassis_frame_L',
    stage: 'A_CHASSIS',
    label: 'Chassis Spaceframe Truss (Port)',
    object: buildTrussSide(-1),
    explodedOffset: [-2.8, 3.2, 0.0],
    explodedRotation: [0.15, -0.35, 0.35],
    startTime: 1.35,
    duration: 1.0,
    soundCue: 'heavy',
  });

  registry.register({
    id: 'central_chassis_frame_R',
    stage: 'A_CHASSIS',
    label: 'Chassis Spaceframe Truss (Starboard)',
    object: buildTrussSide(1),
    explodedOffset: [2.8, 3.2, 0.0],
    explodedRotation: [0.15, 0.35, -0.35],
    startTime: 1.45,
    duration: 1.0,
    soundCue: 'heavy',
  });

  // Cross-bracing floor & upper lattice bridge connecting left & right truss
  const crossTruss = new THREE.Group();
  for (const z of [-3.6, -2.4, -1.2, 0.0, 1.2, 2.4, 3.6]) {
    const flare = z < -2.0 ? 0.78 : z > 3.2 ? 0.85 : 1.0;
    crossTruss.add(
      createStrutBetween(
        new THREE.Vector3(-0.34 * flare, -0.28, z),
        new THREE.Vector3(0.34 * flare, -0.28, z),
        0.02,
        mats.darkChassisMetal,
        8
      )
    );
    if (z > -2.0 && z < 1.5) {
      crossTruss.add(
        createStrutBetween(
          new THREE.Vector3(-0.28 * flare, 0.22, z),
          new THREE.Vector3(0.28 * flare, 0.22, z),
          0.018,
          mats.keelAlloy,
          8
        )
      );
    }
  }
  registry.register({
    id: 'central_chassis_crossbrace',
    stage: 'A_CHASSIS',
    label: 'Chassis Cross-Bracing Frame',
    object: crossTruss,
    explodedOffset: [0, 4.0, 0.8],
    explodedRotation: [-0.3, 0.2, 0],
    startTime: 1.6,
    duration: 0.9,
  });

  // 8. Structural Ring Bulkheads (4 machined frames along fuselage)
  const bulkheadSpecs = [
    { id: 'bulkhead_1_fwd', z: -4.72, inner: 0.52, t: 0.06, time: 2.35, offset: [0, 3.2, -2.2] as [number, number, number] },
    { id: 'bulkhead_2_cockpit', z: -2.22, inner: 0.64, t: 0.075, time: 2.55, offset: [-2.2, 2.8, -1.2] as [number, number, number] },
    { id: 'bulkhead_3_main', z: 0.55, inner: 0.68, t: 0.09, time: 2.75, offset: [2.2, 3.0, 0.2] as [number, number, number] },
    { id: 'bulkhead_4_firewall', z: 4.05, inner: 0.72, t: 0.08, time: 2.95, offset: [0, 3.1, 2.4] as [number, number, number] },
  ];

  for (const bh of bulkheadSpecs) {
    const bhMesh = createBulkheadMesh(bh.z, bh.inner, bh.t, mats);
    registry.register({
      id: bh.id,
      stage: 'A_CHASSIS',
      label: 'Structural Frame Bulkhead',
      object: bhMesh,
      explodedOffset: bh.offset,
      explodedRotation: [0.35, 0.4, 0.25],
      startTime: bh.time,
      duration: 0.85,
    });
  }

  return { gearCompressionGroupParts };
}
