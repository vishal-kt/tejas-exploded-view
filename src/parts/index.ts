import * as THREE from 'three';
import { createTejasMaterials, type TejasMaterials } from './materials';
import { buildStageAChassis } from './stageA_chassis';
import { buildStageBEngine, type EngineAnimatedHooks } from './stageB_engine';
import { buildStageCCockpit } from './stageC_cockpit';
import { buildStageDFuselageCore } from './stageD_fuselageCore';
import { buildStageEWingSkeleton } from './stageE_wingSkeleton';
import { buildStageFSkinning } from './stageF_skinning';
import { PartsRegistry } from './types';

export interface TejasAssembly {
  registry: PartsRegistry;
  materials: TejasMaterials;
  engineHooks: EngineAnimatedHooks;
  gearCompressionParts: THREE.Object3D[];
  canopyMesh: THREE.Mesh;
  dispose: () => void;
}

/**
 * Procedurally constructs the entire HAL Tejas Mk1 / Mk1A assembly (115+ individually
 * animated named parts) from pure parametric geometry, splines, and CanvasTexture decals.
 */
export function buildTejasAircraft(aircraftRoot: THREE.Group): TejasAssembly {
  const materials = createTejasMaterials();
  const registry = new PartsRegistry(aircraftRoot);

  const stageA = buildStageAChassis(registry, materials);
  const engineHooks = buildStageBEngine(registry, materials);
  const stageC = buildStageCCockpit(registry, materials);
  buildStageDFuselageCore(registry, materials);
  buildStageEWingSkeleton(registry, materials);
  const stageF = buildStageFSkinning(registry, materials);

  const dispose = () => {
    stageF.disposeDecals();
    aircraftRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
    materials.dispose();
  };

  return {
    registry,
    materials,
    engineHooks,
    gearCompressionParts: stageA.gearCompressionGroupParts,
    canopyMesh: stageC.canopyMesh,
    dispose,
  };
}
