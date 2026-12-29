import * as THREE from 'three';

function createPanelBumpAndRoughnessTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, size, size);

  // Subtle composite panel seams & access hatch lines
  ctx.strokeStyle = '#484848';
  ctx.lineWidth = 2;

  const gridLines = [0, 128, 256, 384];
  for (const pos of gridLines) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Secondary panel inspection hatches
  ctx.strokeStyle = '#626262';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(32, 32, 64, 48);
  ctx.strokeRect(288, 160, 72, 60);
  ctx.strokeRect(160, 300, 64, 80);

  // Subtle flush rivet dots along major seams
  ctx.fillStyle = '#5a5a5a';
  for (let i = 16; i < size; i += 24) {
    for (const pos of [8, 136, 264, 392]) {
      ctx.fillRect(pos, i, 1.5, 1.5);
      ctx.fillRect(i, pos, 1.5, 1.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

function createNozzleHeatTintTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Heat-cycled titanium/Inconel gradient from metallic steel -> bronze -> tempered blue
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#727882');
  grad.addColorStop(0.35, '#595d68');
  grad.addColorStop(0.62, '#6d5e58');
  grad.addColorStop(0.84, '#475269');
  grad.addColorStop(1.0, '#363b47');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine axial thermal ribbing streaks
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = 4; x < w; x += 10) {
    ctx.fillRect(x, 0, 2, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface TejasMaterials {
  airframeLightGrey: THREE.MeshStandardMaterial;
  airframeMediumGrey: THREE.MeshStandardMaterial;
  airframeDarkTrim: THREE.MeshStandardMaterial;
  radomeGrey: THREE.MeshStandardMaterial;
  darkChassisMetal: THREE.MeshStandardMaterial;
  keelAlloy: THREE.MeshStandardMaterial;
  titaniumDark: THREE.MeshStandardMaterial;
  engineBrushedSteel: THREE.MeshStandardMaterial;
  nozzleHeatTinted: THREE.MeshStandardMaterial;
  turbineBladeMetal: THREE.MeshStandardMaterial;
  brassCombustor: THREE.MeshStandardMaterial;
  tyreRubber: THREE.MeshStandardMaterial;
  wheelHubAlloy: THREE.MeshStandardMaterial;
  strutWhite: THREE.MeshStandardMaterial;
  strutChrome: THREE.MeshStandardMaterial;
  canopyGlass: THREE.MeshPhysicalMaterial;
  canopyFrameMat: THREE.MeshStandardMaterial;
  fuelTankTranslucent: THREE.MeshPhysicalMaterial;
  wireRed: THREE.MeshStandardMaterial;
  wireYellow: THREE.MeshStandardMaterial;
  wireBlue: THREE.MeshStandardMaterial;
  wireOrange: THREE.MeshStandardMaterial;
  darkInterior: THREE.MeshStandardMaterial;
  cockpitTubMat: THREE.MeshStandardMaterial;
  ejectionSeatMat: THREE.MeshStandardMaterial;
  seatCushionMat: THREE.MeshStandardMaterial;
  mfdScreenEmissive: THREE.MeshStandardMaterial;
  hudGlass: THREE.MeshPhysicalMaterial;
  navRed: THREE.MeshStandardMaterial;
  navGreen: THREE.MeshStandardMaterial;
  beaconWhite: THREE.MeshStandardMaterial;
  wingRibAlloy: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createTejasMaterials(): TejasMaterials {
  const panelBump = createPanelBumpAndRoughnessTexture();
  const nozzleTex = createNozzleHeatTintTexture();

  const allMaterials: THREE.Material[] = [];
  const track = <T extends THREE.Material>(mat: T): T => {
    allMaterials.push(mat);
    return mat;
  };

  // IAF Tejas matte two-tone airframe greys (tactical low-vis matte composite finish)
  const airframeLightGrey = track(
    new THREE.MeshStandardMaterial({
      color: 0xb9bec5,
      roughness: 0.62,
      metalness: 0.15,
      bumpMap: panelBump,
      bumpScale: 0.008,
      envMapIntensity: 0.9,
    })
  );

  const airframeMediumGrey = track(
    new THREE.MeshStandardMaterial({
      color: 0x939aa4,
      roughness: 0.65,
      metalness: 0.16,
      bumpMap: panelBump,
      bumpScale: 0.008,
      envMapIntensity: 0.85,
    })
  );

  const airframeDarkTrim = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c636d,
      roughness: 0.58,
      metalness: 0.25,
    })
  );

  const radomeGrey = track(
    new THREE.MeshStandardMaterial({
      color: 0xd0d4da,
      roughness: 0.46,
      metalness: 0.06,
      envMapIntensity: 1.0,
    })
  );

  const darkChassisMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c1f24,
      roughness: 0.58,
      metalness: 0.62,
    })
  );

  const keelAlloy = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c313a,
      roughness: 0.45,
      metalness: 0.78,
    })
  );

  const titaniumDark = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b515c,
      roughness: 0.36,
      metalness: 0.86,
    })
  );

  const engineBrushedSteel = track(
    new THREE.MeshStandardMaterial({
      color: 0x8e95a0,
      roughness: 0.32,
      metalness: 0.91,
      envMapIntensity: 1.3,
    })
  );

  const nozzleHeatTinted = track(
    new THREE.MeshStandardMaterial({
      map: nozzleTex,
      roughness: 0.28,
      metalness: 0.92,
      envMapIntensity: 1.4,
    })
  );

  const turbineBladeMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x353b45,
      roughness: 0.28,
      metalness: 0.92,
      envMapIntensity: 1.25,
    })
  );

  const brassCombustor = track(
    new THREE.MeshStandardMaterial({
      color: 0xb58b52,
      roughness: 0.34,
      metalness: 0.86,
    })
  );

  const tyreRubber = track(
    new THREE.MeshStandardMaterial({
      color: 0x181a1d,
      roughness: 0.95,
      metalness: 0.02,
    })
  );

  const wheelHubAlloy = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4d8de,
      roughness: 0.32,
      metalness: 0.75,
    })
  );

  const strutWhite = track(
    new THREE.MeshStandardMaterial({
      color: 0xdde1e7,
      roughness: 0.44,
      metalness: 0.22,
    })
  );

  const strutChrome = track(
    new THREE.MeshStandardMaterial({
      color: 0xebeff5,
      roughness: 0.1,
      metalness: 0.97,
      envMapIntensity: 1.5,
    })
  );

  // Gold/amber tinted teardrop bubble canopy (transparent so ejection seat & MFD shine through!)
  const canopyGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdba040,
      roughness: 0.05,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.95,
      ior: 1.52,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.85,
    })
  );

  const canopyFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a2e35,
      roughness: 0.42,
      metalness: 0.55,
    })
  );

  const fuelTankTranslucent = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc93b2b,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.4,
      transparent: true,
      opacity: 0.82,
    })
  );

  const wireRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xd93829,
      roughness: 0.4,
      metalness: 0.2,
    })
  );

  const wireYellow = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6a817,
      roughness: 0.4,
      metalness: 0.2,
    })
  );

  const wireBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.4,
      metalness: 0.2,
    })
  );

  const wireOrange = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.4,
      metalness: 0.2,
    })
  );

  const darkInterior = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d0f13,
      roughness: 0.92,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );

  const cockpitTubMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a2f37,
      roughness: 0.72,
      metalness: 0.28,
    })
  );

  const ejectionSeatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1d22,
      roughness: 0.65,
      metalness: 0.35,
    })
  );

  const seatCushionMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4138,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  const mfdScreenEmissive = track(
    new THREE.MeshStandardMaterial({
      color: 0x0a2924,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.45,
      roughness: 0.2,
      metalness: 0.1,
    })
  );

  const hudGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 0.4,
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    })
  );

  const navRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    })
  );

  const navGreen = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    })
  );

  const beaconWhite = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xff9933,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );

  const wingRibAlloy = track(
    new THREE.MeshStandardMaterial({
      color: 0x717884,
      roughness: 0.42,
      metalness: 0.72,
    })
  );

  const dispose = () => {
    panelBump.dispose();
    nozzleTex.dispose();
    allMaterials.forEach((m) => m.dispose());
  };

  return {
    airframeLightGrey,
    airframeMediumGrey,
    airframeDarkTrim,
    radomeGrey,
    darkChassisMetal,
    keelAlloy,
    titaniumDark,
    engineBrushedSteel,
    nozzleHeatTinted,
    turbineBladeMetal,
    brassCombustor,
    tyreRubber,
    wheelHubAlloy,
    strutWhite,
    strutChrome,
    canopyGlass,
    canopyFrameMat,
    fuelTankTranslucent,
    wireRed,
    wireYellow,
    wireBlue,
    wireOrange,
    darkInterior,
    cockpitTubMat,
    ejectionSeatMat,
    seatCushionMat,
    mfdScreenEmissive,
    hudGlass,
    navRed,
    navGreen,
    beaconWhite,
    wingRibAlloy,
    dispose,
  };
}
