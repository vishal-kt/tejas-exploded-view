import * as THREE from 'three';
import type { TejasMaterials } from './materials';
import type { PartsRegistry } from './types';

export interface EngineAnimatedHooks {
  fanBladesInstanced: THREE.InstancedMesh;
  fanBladeCount: number;
  fanRotorGroup: THREE.Group;
  nozzlePetalPivots: THREE.Group[];
  setFanAssemblyProgress: (t: number) => void;
}

export function buildStageBEngine(
  registry: PartsRegistry,
  mats: TejasMaterials
): EngineAnimatedHooks {
  const engineY = 0.0;

  // 1. Engine Core Casing (3 layered titanium/steel cylindrical modules)
  const makeCasingRing = (
    zCenter: number,
    length: number,
    rFront: number,
    rBack: number,
    flanges: number
  ): THREE.Group => {
    const grp = new THREE.Group();
    grp.position.set(0, engineY, zCenter);

    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(rFront, rBack, length, 28, 1, false),
      mats.engineBrushedSteel
    );
    drum.rotation.x = Math.PI / 2;
    grp.add(drum);

    // Structural stiffening flanges
    for (let i = 0; i < flanges; i++) {
      const fz = -length * 0.42 + (i / Math.max(1, flanges - 1)) * length * 0.84;
      const r = rFront + ((rBack - rFront) * (fz + length / 2)) / length + 0.022;
      const flange = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.016, 8, 28),
        mats.titaniumDark
      );
      flange.position.z = fz;
      grp.add(flange);
    }
    return grp;
  };

  registry.register({
    id: 'engine_core_casing_fwd',
    stage: 'B_ENGINE',
    label: 'GE F404 Fan Casing',
    object: makeCasingRing(1.55, 1.05, 0.42, 0.41, 3),
    explodedOffset: [-2.4, 2.2, 2.2],
    explodedRotation: [0.3, -0.5, 0.25],
    startTime: 4.55,
    duration: 0.9,
  });

  registry.register({
    id: 'engine_core_casing_mid',
    stage: 'B_ENGINE',
    label: 'GE F404 High-Pressure Core Casing',
    object: makeCasingRing(2.8, 1.35, 0.41, 0.43, 4),
    explodedOffset: [2.5, 2.4, 2.4],
    explodedRotation: [-0.25, 0.5, -0.25],
    startTime: 4.8,
    duration: 0.9,
  });

  registry.register({
    id: 'engine_core_casing_aft',
    stage: 'B_ENGINE',
    label: 'Afterburner Duct Casing',
    object: makeCasingRing(4.25, 1.45, 0.43, 0.44, 4),
    explodedOffset: [0, 2.7, 3.6],
    explodedRotation: [0.2, 0.3, 0],
    startTime: 5.05,
    duration: 0.9,
    soundCue: 'heavy',
  });

  // 2. Turbine Fan Hub + 32 Instanced Twisted Fan Blades (at z = +1.02)
  const fanRotorGroup = new THREE.Group();
  fanRotorGroup.position.set(0, engineY, 1.02);

  const hubDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.14, 24),
    mats.titaniumDark
  );
  hubDisc.rotation.x = Math.PI / 2;
  const spinnerCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.135, 0.26, 24),
    mats.darkChassisMetal
  );
  spinnerCone.rotation.x = -Math.PI / 2;
  spinnerCone.position.z = -0.18;
  fanRotorGroup.add(hubDisc, spinnerCone);

  registry.register({
    id: 'turbine_fan_hub',
    stage: 'B_ENGINE',
    label: 'Turbofan Spinner & Hub',
    object: fanRotorGroup,
    explodedOffset: [0, 1.2, 3.4],
    explodedRotation: [0.2, 0.4, 1.4],
    startTime: 3.65,
    duration: 0.85,
  });

  // 32 individual twisted fan blades via InstancedMesh
  const fanBladeCount = 32;
  const bladeGeo = new THREE.BoxGeometry(0.052, 0.245, 0.012);
  // Shift pivot to blade root
  bladeGeo.translate(0, 0.122, 0);
  const fanBladesInstanced = new THREE.InstancedMesh(
    bladeGeo,
    mats.turbineBladeMetal,
    fanBladeCount
  );
  fanBladesInstanced.castShadow = true;
  fanBladesInstanced.receiveShadow = true;
  fanBladesInstanced.name = 'turbine_fan_blades';
  // Attach directly to fanRotorGroup so blades spin cleanly with the rotor!
  fanRotorGroup.add(fanBladesInstanced);

  const dummy = new THREE.Object3D();
  const setFanAssemblyProgress = (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    fanBladesInstanced.visible = clamped > 0.005;
    for (let i = 0; i < fanBladeCount; i++) {
      // Stagger each blade slightly around the ring
      const stagger = (i / fanBladeCount) * 0.35;
      const localT = Math.max(0, Math.min(1, (clamped - stagger) / (1 - 0.35)));
      const eased = 1 - Math.pow(1 - localT, 3);
      const angle = (i / fanBladeCount) * Math.PI * 2;
      const radialDist = 0.13 + (1 - eased) * 1.45;
      const zOffset = (1 - eased) * -0.9;

      dummy.position.set(
        Math.cos(angle) * radialDist,
        Math.sin(angle) * radialDist,
        zOffset
      );
      dummy.rotation.set(0, 0, angle - Math.PI / 2);
      // Fan blade pitch twist (~34 degrees) + extra spin during fly-in
      dummy.rotateY(0.58 + (1 - eased) * 1.2);
      const s = 0.85 + 0.15 * eased;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      fanBladesInstanced.setMatrixAt(i, dummy.matrix);
    }
    fanBladesInstanced.instanceMatrix.needsUpdate = true;
  };
  setFanAssemblyProgress(0);

  // 3. Three Decreasing Compressor Stage Discs (z = 1.42, 1.72, 2.02)
  const compConfigs = [
    { id: 'compressor_stage_1', z: 1.42, r: 0.36, time: 3.9, offset: [-2.0, 1.8, 2.6] as [number, number, number] },
    { id: 'compressor_stage_2', z: 1.74, r: 0.32, time: 4.08, offset: [2.0, 1.9, 2.7] as [number, number, number] },
    { id: 'compressor_stage_3', z: 2.06, r: 0.28, time: 4.26, offset: [-1.8, 2.1, 2.9] as [number, number, number] },
  ];

  for (const cc of compConfigs) {
    const grp = new THREE.Group();
    grp.position.set(0, engineY, cc.z);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(cc.r, cc.r, 0.09, 24),
      mats.engineBrushedSteel
    );
    disc.rotation.x = Math.PI / 2;
    const rotorRim = new THREE.Mesh(
      new THREE.TorusGeometry(cc.r * 0.94, 0.022, 8, 24),
      mats.turbineBladeMetal
    );
    grp.add(disc, rotorRim);

    // 18 radial blade fins on rotor perimeter
    for (let b = 0; b < 18; b++) {
      const ang = (b / 18) * Math.PI * 2;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, cc.r * 0.32, 0.06),
        mats.turbineBladeMetal
      );
      fin.position.set(Math.cos(ang) * cc.r * 0.84, Math.sin(ang) * cc.r * 0.84, 0);
      fin.rotation.set(0, 0.45, ang - Math.PI / 2);
      grp.add(fin);
    }

    registry.register({
      id: cc.id,
      stage: 'B_ENGINE',
      label: 'Axial Compressor Rotor Stage',
      object: grp,
      explodedOffset: cc.offset,
      explodedRotation: [0.3, 0.3, 1.1],
      startTime: cc.time,
      duration: 0.78,
    });
  }

  // 4. Combustion Section Ring + 12 Fuel Injector Nozzles (z = 2.65)
  const combustorGroup = new THREE.Group();
  combustorGroup.position.set(0, engineY, 2.65);
  const combRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.075, 14, 28),
    mats.brassCombustor
  );
  combustorGroup.add(combRing);

  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const inj = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.028, 0.14, 8),
      mats.engineBrushedSteel
    );
    inj.position.set(Math.cos(ang) * 0.36, Math.sin(ang) * 0.36, 0);
    inj.rotation.z = ang - Math.PI / 2;
    combustorGroup.add(inj);
  }

  registry.register({
    id: 'combustion_section',
    stage: 'B_ENGINE',
    label: 'Annular Combustor & Injectors',
    object: combustorGroup,
    explodedOffset: [0, 2.4, 3.1],
    explodedRotation: [0.4, -0.5, 0.8],
    startTime: 4.45,
    duration: 0.85,
  });

  // 5. Afterburner Flame-Holder Liner (z = 3.65)
  const abGroup = new THREE.Group();
  abGroup.position.set(0, engineY, 3.65);
  const abRing1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.028, 10, 28),
    mats.brassCombustor
  );
  const abRing2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.02, 8, 24),
    mats.titaniumDark
  );
  abRing2.position.z = 0.25;
  const abCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.39, 1.1, 24, 1, true),
    mats.darkInterior
  );
  abCone.rotation.x = Math.PI / 2;
  abCone.position.z = 0.35;
  abGroup.add(abRing1, abRing2, abCone);

  registry.register({
    id: 'afterburner_flameholder',
    stage: 'B_ENGINE',
    label: 'Afterburner Flame-Holder Liner',
    object: abGroup,
    explodedOffset: [1.8, -1.6, 3.4],
    explodedRotation: [-0.3, 0.5, 0.4],
    startTime: 4.95,
    duration: 0.85,
  });

  // 6. Exhaust Nozzle Collar + 16 Articulated Heat-Tinted Petals (z = 5.20 to 6.50)
  const nozzleCollar = new THREE.Group();
  nozzleCollar.position.set(0, engineY, 5.22);
  const collarRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.43, 0.34, 30),
    mats.titaniumDark
  );
  collarRing.rotation.x = Math.PI / 2;
  const actuatorRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.445, 0.022, 10, 30),
    mats.engineBrushedSteel
  );
  actuatorRing.position.z = 0.14;
  nozzleCollar.add(collarRing, actuatorRing);

  registry.register({
    id: 'exhaust_nozzle_collar',
    stage: 'B_ENGINE',
    label: 'Variable Exhaust Nozzle Collar',
    object: nozzleCollar,
    explodedOffset: [0, 1.6, 4.2],
    explodedRotation: [0.3, 0.2, 0.4],
    startTime: 5.35,
    duration: 0.85,
  });

  // 16 individual articulated heat-tinted nozzle petals
  const petalCount = 16;
  const nozzlePetalPivots: THREE.Group[] = [];
  const petalGeo = new THREE.BoxGeometry(0.168, 0.024, 1.05);
  // Shift petal geometry so hinge is at z = 0 extending backward to +1.05
  petalGeo.translate(0, 0, 0.52);

  for (let i = 0; i < petalCount; i++) {
    const ang = (i / petalCount) * Math.PI * 2;
    const petalWrapper = new THREE.Group();
    petalWrapper.position.set(
      Math.cos(ang) * 0.435,
      engineY + Math.sin(ang) * 0.435,
      5.38
    );
    petalWrapper.rotation.set(0, 0, ang - Math.PI / 2);

    const petalPivot = new THREE.Group();
    // Convergent pitch angle (~10 deg inward)
    petalPivot.rotation.x = 0.16;
    const petalMesh = new THREE.Mesh(petalGeo, mats.nozzleHeatTinted);
    // Outer actuator rib on every second petal
    if (i % 2 === 0) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.034, 0.52),
        mats.titaniumDark
      );
      rib.position.set(0, 0.014, 0.28);
      petalPivot.add(rib);
    }
    petalPivot.add(petalMesh);
    petalWrapper.add(petalPivot);
    nozzlePetalPivots.push(petalPivot);

    registry.register({
      id: `exhaust_nozzle_petal_${i + 1}`,
      stage: 'B_ENGINE',
      label: `Exhaust Nozzle Petal #${i + 1}`,
      object: petalWrapper,
      explodedOffset: [
        Math.cos(ang) * 1.9,
        Math.sin(ang) * 1.9 + 0.5,
        3.8,
      ],
      explodedRotation: [0.5, 0.3, 0.3],
      startTime: 5.55 + i * 0.055,
      duration: 0.75,
    });
  }

  // 7. Engine Mounts & Colored Fuel / Hydraulic Conduits
  for (const [idx, zPos] of [1.45, 4.45].entries()) {
    const mount = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.028, 10, 28),
      mats.keelAlloy
    );
    mount.position.set(0, engineY, zPos);
    registry.register({
      id: idx === 0 ? 'engine_mount_front' : 'engine_mount_rear',
      stage: 'B_ENGINE',
      label: 'Titanium Engine Trunnion Mount',
      object: mount,
      explodedOffset: [idx === 0 ? -2.2 : 2.2, 2.2, 1.5],
      explodedRotation: [0.4, 0.4, 0],
      startTime: 4.35 + idx * 0.2,
      duration: 0.7,
    });
  }

  const pipeSpecs = [
    {
      id: 'engine_fuel_line_1',
      pts: [
        new THREE.Vector3(-0.34, 0.28, 1.1),
        new THREE.Vector3(-0.46, 0.14, 2.2),
        new THREE.Vector3(-0.44, -0.15, 3.6),
        new THREE.Vector3(-0.36, -0.26, 4.9),
      ],
      mat: mats.wireRed,
      t: 6.1,
      off: [-2.4, 1.2, 1.8] as [number, number, number],
    },
    {
      id: 'engine_fuel_line_2',
      pts: [
        new THREE.Vector3(0.34, 0.28, 1.1),
        new THREE.Vector3(0.46, 0.18, 2.4),
        new THREE.Vector3(0.45, -0.12, 3.9),
        new THREE.Vector3(0.34, -0.28, 4.8),
      ],
      mat: mats.wireYellow,
      t: 6.2,
      off: [2.4, 1.2, 1.8] as [number, number, number],
    },
    {
      id: 'engine_hydraulic_pipe_L',
      pts: [
        new THREE.Vector3(-0.22, -0.38, 1.2),
        new THREE.Vector3(-0.42, -0.26, 2.6),
        new THREE.Vector3(-0.46, 0.05, 4.1),
        new THREE.Vector3(-0.38, 0.24, 5.0),
      ],
      mat: mats.wireBlue,
      t: 6.3,
      off: [-2.2, -1.3, 2.0] as [number, number, number],
    },
    {
      id: 'engine_hydraulic_pipe_R',
      pts: [
        new THREE.Vector3(0.22, -0.38, 1.2),
        new THREE.Vector3(0.42, -0.26, 2.6),
        new THREE.Vector3(0.46, 0.05, 4.1),
        new THREE.Vector3(0.38, 0.24, 5.0),
      ],
      mat: mats.wireOrange,
      t: 6.4,
      off: [2.2, -1.3, 2.0] as [number, number, number],
    },
  ];

  for (const ps of pipeSpecs) {
    const curve = new THREE.CatmullRomCurve3(ps.pts);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.02, 8, false),
      ps.mat
    );
    registry.register({
      id: ps.id,
      stage: 'B_ENGINE',
      label: 'Engine Fuel & Hydraulic Manifold',
      object: tube,
      explodedOffset: ps.off,
      explodedRotation: [0.2, 0.3, 0.3],
      startTime: ps.t,
      duration: 0.7,
    });
  }

  return {
    fanBladesInstanced,
    fanBladeCount,
    fanRotorGroup,
    nozzlePetalPivots,
    setFanAssemblyProgress,
  };
}
