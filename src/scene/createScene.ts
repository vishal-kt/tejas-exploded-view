import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createStudioEnvironment } from './studioEnvironment';

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  aircraftRoot: THREE.Group;
  contactShadowPlane: THREE.Mesh;
  softAoDisc: THREE.Mesh;
  softAoMat: THREE.MeshBasicMaterial;
  shadowMat: THREE.ShadowMaterial;
  glintLight: THREE.DirectionalLight;
  isUserInteracting: () => boolean;
  getLastInteractionTime: () => number;
  resetInteractionTimer: () => void;
  dispose: () => void;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Dual-layer studio contact shadow gradient: wide diffuse ambient + tight core
  const outer = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.04,
    size / 2,
    size / 2,
    size * 0.48
  );
  outer.addColorStop(0.0, 'rgba(14, 18, 26, 0.58)');
  outer.addColorStop(0.32, 'rgba(14, 18, 26, 0.34)');
  outer.addColorStop(0.68, 'rgba(14, 18, 26, 0.10)');
  outer.addColorStop(1.0, 'rgba(14, 18, 26, 0.0)');

  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const GROUND_Y = -1.25;

export function createScene(container: HTMLElement): SceneContext {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf8f8f6);

  // 35-40mm lens feel (FOV 35)
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 200);
  camera.position.set(-7.0, 0.55, -9.8);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // Required for clean MediaRecorder & frame inspection
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const envTex = createStudioEnvironment(renderer);
  scene.environment = envTex;

  // Studio Three-Point Lighting
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe7ebf0, 0.72);
  scene.add(hemiLight);

  // Large soft top-left key light casting grounded studio shadows
  const keyLight = new THREE.DirectionalLight(0xfffdf7, 2.3);
  keyLight.position.set(-8.5, 14.0, -6.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 36;
  keyLight.shadow.camera.left = -9.0;
  keyLight.shadow.camera.right = 9.0;
  keyLight.shadow.camera.top = 9.0;
  keyLight.shadow.camera.bottom = -9.0;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.018;
  keyLight.shadow.radius = 4.5;
  scene.add(keyLight);

  // Soft cool fill light from right
  const fillLight = new THREE.DirectionalLight(0xeef4ff, 1.05);
  fillLight.position.set(12.0, 5.5, -4.0);
  scene.add(fillLight);

  // Crisp rear rim light to separate delta edges, vertical fin & metallic engine
  const rimLight = new THREE.DirectionalLight(0xffffff, 1.55);
  rimLight.position.set(2.5, 8.0, 12.5);
  scene.add(rimLight);

  // Subtle hero canopy glint light (animated during final 24-26s hero reveal)
  const glintLight = new THREE.DirectionalLight(0xfff9ee, 0.0);
  glintLight.position.set(5.0, 9.0, -10.0);
  scene.add(glintLight);

  // Invisible shadow-receiving ground plane
  const shadowPlaneGeo = new THREE.PlaneGeometry(42, 42);
  shadowPlaneGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.ShadowMaterial({
    color: 0x10141c,
    opacity: 0.19,
    transparent: true,
  });
  const contactShadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  contactShadowPlane.position.y = GROUND_Y;
  contactShadowPlane.receiveShadow = true;
  scene.add(contactShadowPlane);

  // Soft studio ambient occlusion contact pool beneath the Tejas delta footprint
  const softAoTex = createSoftShadowTexture();
  const softAoGeo = new THREE.PlaneGeometry(10.5, 14.2);
  softAoGeo.rotateX(-Math.PI / 2);
  const softAoMat = new THREE.MeshBasicMaterial({
    map: softAoTex,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const softAoDisc = new THREE.Mesh(softAoGeo, softAoMat);
  softAoDisc.position.set(0, GROUND_Y + 0.002, 0.35);
  scene.add(softAoDisc);

  // Root container for all procedural HAL Tejas sub-assemblies
  const aircraftRoot = new THREE.Group();
  aircraftRoot.name = 'HAL_Tejas_Root';
  scene.add(aircraftRoot);

  // OrbitControls with auto-camera pause & 3s idle resume
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 5.5;
  controls.maxDistance = 30.0;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.target.set(0, -0.2, 0);

  let userDragging = false;
  let lastInteractionTime = -9999;

  const markInteracted = () => {
    lastInteractionTime = performance.now();
  };

  const onStart = () => {
    userDragging = true;
    markInteracted();
  };
  const onEnd = () => {
    userDragging = false;
    markInteracted();
  };
  const onChange = () => {
    if (userDragging) markInteracted();
  };

  controls.addEventListener('start', onStart);
  controls.addEventListener('end', onEnd);
  controls.addEventListener('change', onChange);

  const onWheel = () => markInteracted();
  renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

  const dispose = () => {
    controls.removeEventListener('start', onStart);
    controls.removeEventListener('end', onEnd);
    controls.removeEventListener('change', onChange);
    renderer.domElement.removeEventListener('wheel', onWheel);
    controls.dispose();
    envTex.dispose();
    softAoTex.dispose();
    shadowPlaneGeo.dispose();
    shadowMat.dispose();
    softAoGeo.dispose();
    softAoMat.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    scene,
    camera,
    renderer,
    controls,
    aircraftRoot,
    contactShadowPlane,
    softAoDisc,
    softAoMat,
    shadowMat,
    glintLight,
    isUserInteracting: () => userDragging,
    getLastInteractionTime: () => lastInteractionTime,
    resetInteractionTimer: () => {
      lastInteractionTime = -9999;
    },
    dispose,
  };
}
