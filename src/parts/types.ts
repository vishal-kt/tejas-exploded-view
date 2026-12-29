import * as THREE from 'three';

export type PartStage =
  | 'A_CHASSIS'
  | 'B_ENGINE'
  | 'C_COCKPIT'
  | 'D_CORE'
  | 'E_WING_SKELETON'
  | 'F_SKINNING';

export type SoundCueType = 'lock' | 'whoosh' | 'heavy' | 'glass';

export interface AssemblyPart {
  /** Unique identifier in the registry and Three.js scene graph */
  id: string;
  /** Assembly stage this part belongs to */
  stage: PartStage;
  /** Human-readable name */
  label: string;
  /** The Three.js Object3D (Group or Mesh) */
  object: THREE.Object3D;
  /** Assembled local transform relative to aircraftRoot */
  finalPosition: THREE.Vector3;
  finalRotation: THREE.Euler;
  finalScale: THREE.Vector3;
  /** Exploded offset relative to finalPosition */
  explodedOffset: THREE.Vector3;
  /** Additional rotation applied in exploded state */
  explodedRotation: THREE.Euler;
  /** Mid-flight quadratic Bezier arc offset for curved trajectories */
  arcLift: THREE.Vector3;
  /** Start time in seconds on the 26s master timeline */
  startTime: number;
  /** Fly-in duration in seconds */
  duration: number;
  /** Large skin panels hover briefly (0.05s) and snap with back.out(1.2) */
  isLargePanel?: boolean;
  /** Decals fade opacity in after surface skinning completes */
  isDecal?: boolean;
  /** Sound cue category when part locks */
  soundCue?: SoundCueType;
}

export interface RegisterPartOptions {
  id: string;
  stage: PartStage;
  label: string;
  object: THREE.Object3D;
  explodedOffset: [number, number, number];
  explodedRotation?: [number, number, number];
  arcLift?: [number, number, number];
  startTime: number;
  duration: number;
  isLargePanel?: boolean;
  isDecal?: boolean;
  soundCue?: SoundCueType;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/**
 * Central parts registry holding all individually animated Tejas components.
 * Edit startTime, duration, or explodedOffset per entry to tune assembly choreography.
 */
export class PartsRegistry {
  public readonly parts: AssemblyPart[] = [];
  private readonly byId = new Map<string, AssemblyPart>();
  private readonly root: THREE.Group;

  constructor(root: THREE.Group) {
    this.root = root;
  }

  public register(opts: RegisterPartOptions): AssemblyPart {
    const obj = opts.object;
    obj.name = opts.id;

    const castShadow = opts.castShadow ?? !opts.isDecal;
    const receiveShadow = opts.receiveShadow ?? !opts.isDecal;

    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
      }
    });

    const finalPosition = obj.position.clone();
    const finalRotation = obj.rotation.clone();
    const finalScale = obj.scale.clone();

    const explodedOffset = new THREE.Vector3(...opts.explodedOffset);
    const explodedRotation = new THREE.Euler(...(opts.explodedRotation ?? [0, 0, 0]));
    const arcLift = new THREE.Vector3(
      ...(opts.arcLift ?? [
        explodedOffset.x * 0.12,
        Math.max(0.45, Math.abs(explodedOffset.y) * 0.25 + 0.35),
        explodedOffset.z * 0.08,
      ])
    );

    const part: AssemblyPart = {
      id: opts.id,
      stage: opts.stage,
      label: opts.label,
      object: obj,
      finalPosition,
      finalRotation,
      finalScale,
      explodedOffset,
      explodedRotation,
      arcLift,
      startTime: opts.startTime,
      duration: opts.duration,
      isLargePanel: opts.isLargePanel,
      isDecal: opts.isDecal,
      soundCue: opts.soundCue ?? (opts.isLargePanel ? 'heavy' : 'lock'),
    };

    // Place initially in exploded state so t=0 never flashes assembled aircraft
    this.applyPartProgress(part, 0);

    this.root.add(obj);
    this.parts.push(part);
    this.byId.set(part.id, part);
    return part;
  }

  public get(id: string): AssemblyPart | undefined {
    return this.byId.get(id);
  }

  public getByStage(stage: PartStage): AssemblyPart[] {
    return this.parts.filter((p) => p.stage === stage);
  }

  /**
   * Positions a part along its quadratic Bezier curve for progress t in [0, 1].
   * t = 0 -> fully exploded; t = 1 -> locked in final assembled pose.
   */
  public applyPartProgress(
    part: AssemblyPart,
    t: number,
    scaleOvershoot = 1,
    forceVisible = false
  ): void {
    const startX = part.finalPosition.x + part.explodedOffset.x;
    const startY = part.finalPosition.y + part.explodedOffset.y;
    const startZ = part.finalPosition.z + part.explodedOffset.z;

    const endX = part.finalPosition.x;
    const endY = part.finalPosition.y;
    const endZ = part.finalPosition.z;

    // Control point midway with artistic arc lift
    const ctrlX = (startX + endX) * 0.5 + part.arcLift.x;
    const ctrlY = (startY + endY) * 0.5 + part.arcLift.y;
    const ctrlZ = (startZ + endZ) * 0.5 + part.arcLift.z;

    const u = 1 - t;
    const b0 = u * u;
    const b1 = 2 * u * t;
    const b2 = t * t;

    part.object.position.set(
      b0 * startX + b1 * ctrlX + b2 * endX,
      b0 * startY + b1 * ctrlY + b2 * endY,
      b0 * startZ + b1 * ctrlZ + b2 * endZ
    );

    part.object.rotation.set(
      part.finalRotation.x + part.explodedRotation.x * u,
      part.finalRotation.y + part.explodedRotation.y * u,
      part.finalRotation.z + part.explodedRotation.z * u
    );

    const s = (0.9 + 0.1 * Math.min(1, Math.max(0, t))) * scaleOvershoot;
    part.object.scale.set(
      part.finalScale.x * s,
      part.finalScale.y * s,
      part.finalScale.z * s
    );

    // Hide cleanly if completely far / unstarted decal, or fade decals
    if (part.isDecal) {
      const opacity = forceVisible
        ? Math.min(1, Math.max(0, (t - 0.82) / 0.18))
        : Math.min(1, Math.max(0, (t - 0.15) / 0.85));
      part.object.visible = opacity > 0.01;
      part.object.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material;
          if (mat && !Array.isArray(mat) && 'opacity' in mat) {
            (mat as THREE.MeshStandardMaterial).opacity = opacity;
          }
        }
      });
    } else {
      part.object.visible = forceVisible || t > 0.002;
    }
  }
}
