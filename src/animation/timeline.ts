import gsap from 'gsap';
import * as THREE from 'three';
import type { TejasAssembly } from '../parts';
import type { SceneContext } from '../scene/createScene';
import type { MechanicalAudioSynth } from './audio';
import { ANIMATION_CONFIG, getStageLabelAtTime } from './config';

export interface TimelineCallbacks {
  onProgress?: (progress: number, timeSec: number, stageLabel: string) => void;
  onComplete?: () => void;
  onExplodeChange?: (exploded: boolean) => void;
}

export interface TejasTimelineController {
  master: gsap.core.Timeline;
  play: () => void;
  pause: () => void;
  replay: () => void;
  seekProgress: (norm: number) => void;
  setSpeed: (rate: number) => void;
  toggleExplode: () => void;
  isExploded: () => boolean;
  setReelMode: (enabled: boolean) => void;
  updateFrame: (dtSec: number) => void;
  dispose: () => void;
}

function easePower3Out(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

function easePower2Out(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - (1 - t) * (1 - t);
}

function easeBackOut(x: number, s = 1.4): number {
  const t = Math.max(0, Math.min(1, x)) - 1;
  return t * t * ((s + 1) * t + s) + 1;
}

/**
 * Single continuous curve for large skin panels:
 * 0.00..0.82 -> smooth power3.out approach to 0.945 (hover threshold)
 * 0.82..0.88 -> deliberate 0.055s mid-air hover
 * 0.88..1.00 -> snappy back.out(1.4) mechanical lock down to 1.0
 */
function evalLargePanelProgress(linearU: number): number {
  const u = Math.max(0, Math.min(1, linearU));
  if (u <= 0.82) {
    return 0.945 * easePower3Out(u / 0.82);
  }
  if (u <= 0.88) {
    const h = (u - 0.82) / 0.06;
    return 0.945 + 0.005 * h;
  }
  const snapU = (u - 0.88) / 0.12;
  return 0.95 + 0.05 * easeBackOut(snapU, 1.4);
}

export function createTejasTimeline(
  sceneCtx: SceneContext,
  assembly: TejasAssembly,
  audio: MechanicalAudioSynth,
  callbacks: TimelineCallbacks = {}
): TejasTimelineController {
  const { registry, engineHooks, gearCompressionParts } = assembly;

  if (ANIMATION_CONFIG.EXPLODE_DISTANCE !== 1.0) {
    for (const part of registry.parts) {
      part.explodedOffset.multiplyScalar(ANIMATION_CONFIG.EXPLODE_DISTANCE);
    }
  }

  const camPosCurve = new THREE.CatmullRomCurve3(
    ANIMATION_CONFIG.CAMERA_PATH.map((k) => new THREE.Vector3(...k.pos)),
    false,
    'centripetal'
  );
  const camTargetCurve = new THREE.CatmullRomCurve3(
    ANIMATION_CONFIG.CAMERA_PATH.map((k) => new THREE.Vector3(...k.target)),
    false,
    'centripetal'
  );

  const keyframes = ANIMATION_CONFIG.CAMERA_PATH;
  const sampleCameraAtTime = (
    timeSec: number,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3
  ) => {
    const t = Math.max(0, Math.min(ANIMATION_CONFIG.DURATION, timeSec));
    let u = 1;
    for (let i = 0; i < keyframes.length - 1; i++) {
      const k0 = keyframes[i];
      const k1 = keyframes[i + 1];
      if (t >= k0.t && t <= k1.t) {
        const local = (t - k0.t) / Math.max(0.0001, k1.t - k0.t);
        u = (i + local) / (keyframes.length - 1);
        break;
      }
    }
    camPosCurve.getPointAt(Math.max(0, Math.min(1, u)), outPos);
    camTargetCurve.getPointAt(Math.max(0, Math.min(1, u)), outTarget);
  };

  let explodedState = false;
  let explodeBlend = 0;
  let explodeTween: gsap.core.Tween | null = null;
  let reelMode = false;
  let currentShake = 0;
  let assembledCompleted = false;
  let idleTime = 0;

  const camPosTmp = new THREE.Vector3();
  const camTargetTmp = new THREE.Vector3();
  const offsetDirTmp = new THREE.Vector3();

  // Read true assembled Y positions from PartsRegistry (not initial exploded transforms)
  const wheelRestY = gearCompressionParts.map(
    (obj) => registry.get(obj.name)?.finalPosition.y ?? obj.position.y
  );

  const proxyState = {
    timeCursor: 0,
  };

  const partFiredCue = new Array<boolean>(registry.parts.length).fill(false);

  /**
   * Pure deterministic evaluator for ANY timeline timestamp t in [0, 26].
   * Guarantees 100% consistent scrubbing, ?t= URL seeking, Replay, and playback!
   */
  const evaluateAssemblyAtTime = (timeSec: number, allowAudioAndShake: boolean) => {
    const t = Math.max(0, Math.min(ANIMATION_CONFIG.DURATION, timeSec));

    for (let i = 0; i < registry.parts.length; i++) {
      const part = registry.parts[i];
      const rawU = (t - part.startTime) / Math.max(0.001, part.duration);
      const u = Math.max(0, Math.min(1, rawU));

      let easedT: number;
      if (part.isLargePanel) {
        easedT = evalLargePanelProgress(u);
        if (allowAudioAndShake && u >= 0.88 && !partFiredCue[i]) {
          partFiredCue[i] = true;
          audio.trigger(part.soundCue ?? 'heavy');
          currentShake = Math.max(currentShake, ANIMATION_CONFIG.SHAKE_INTENSITY);
        }
      } else {
        easedT = part.isDecal ? easePower2Out(u) : easePower3Out(u);
        if (allowAudioAndShake && !part.isDecal) {
          if (part.soundCue === 'glass' && u > 0.02 && !partFiredCue[i]) {
            partFiredCue[i] = true;
            audio.trigger('glass');
          } else if (u >= 0.98 && !partFiredCue[i]) {
            partFiredCue[i] = true;
            audio.trigger(part.soundCue ?? 'lock');
          }
        }
      }

      registry.applyPartProgress(part, easedT, 1, false);
    }

    // 32 Instanced Turbofan Blades (3.55s - 4.70s)
    const fanU = Math.max(0, Math.min(1, (t - 3.55) / 1.15));
    engineHooks.setFanAssemblyProgress(easePower3Out(fanU));

    // Hero Reveal Gear Settle (24.15s - 25.00s)
    const settleU = Math.max(0, Math.min(1, (t - 24.15) / 0.85));
    const settleEase = settleU * settleU * (3 - 2 * settleU);
    const drop = -0.042 * settleEase;
    sceneCtx.aircraftRoot.position.y = drop;
    for (let i = 0; i < gearCompressionParts.length; i++) {
      gearCompressionParts[i].position.y = wheelRestY[i] - drop;
    }

    // Hero Reveal Nozzle Petal Flex (24.40s - 25.70s)
    let nozzleFlex = 0;
    if (t > 24.4 && t <= 24.95) {
      nozzleFlex = easePower2Out((t - 24.4) / 0.55);
    } else if (t > 24.95 && t <= 25.7) {
      nozzleFlex = 1 - easePower2Out((t - 24.95) / 0.75);
    }
    const petalAngle = 0.16 - 0.11 * nozzleFlex;
    for (const p of engineHooks.nozzlePetalPivots) {
      p.rotation.x = petalAngle;
    }

    // Hero Canopy Glint Sweep (24.25s - 25.35s)
    let glint = 0;
    if (t > 24.25 && t < 25.35) {
      glint = Math.sin(((t - 24.25) / 1.1) * Math.PI) * 2.2;
    }
    sceneCtx.glintLight.intensity = glint;
    sceneCtx.glintLight.position.x = 5 - glint * 3.5;

    // Ground Contact Shadow Progression
    const progress = t / ANIMATION_CONFIG.DURATION;
    const s = Math.max(0.15, Math.min(1, progress * 1.15));
    sceneCtx.softAoDisc.scale.set(0.55 + 0.45 * s, 0.55 + 0.45 * s, 1);
    sceneCtx.softAoMat.opacity = 0.08 + 0.30 * Math.pow(progress, 0.85);
    sceneCtx.shadowMat.opacity = 0.12 + 0.11 * progress;

    callbacks.onProgress?.(progress, t, getStageLabelAtTime(t));
  };

  const applyConstellationExplode = (ratio: number) => {
    const tVal = 1 - ratio * 0.54;
    for (const part of registry.parts) {
      registry.applyPartProgress(part, tVal, 1, true);
    }
    engineHooks.setFanAssemblyProgress(1 - ratio * 0.35);
    sceneCtx.softAoMat.opacity = 0.38 - ratio * 0.16;
    sceneCtx.shadowMat.opacity = 0.23 - ratio * 0.08;

    const settleY = -0.042 * (1 - ratio);
    sceneCtx.aircraftRoot.position.y = settleY;
    for (let i = 0; i < gearCompressionParts.length; i++) {
      gearCompressionParts[i].position.y = wheelRestY[i] - settleY;
    }

    callbacks.onProgress?.(
      1 - ratio,
      (1 - ratio) * ANIMATION_CONFIG.DURATION,
      ratio > 0.12 ? 'Exploded Inspection' : 'Complete — HAL Tejas'
    );
  };

  // Master GSAP timeline simply drives proxyState.timeCursor cleanly 0 -> 26s!
  const master = gsap.timeline({
    paused: false,
    onComplete: () => {
      assembledCompleted = true;
      callbacks.onComplete?.();
    },
  });

  master.to(proxyState, {
    timeCursor: ANIMATION_CONFIG.DURATION,
    duration: ANIMATION_CONFIG.DURATION,
    ease: 'none',
    onUpdate: () => {
      if (explodeBlend > 0.001) return;
      evaluateAssemblyAtTime(
        proxyState.timeCursor,
        master.isActive() && !master.reversed()
      );
    },
  });

  // Initialize camera at t = 0
  sampleCameraAtTime(0, camPosTmp, camTargetTmp);
  sceneCtx.camera.position.copy(camPosTmp);
  sceneCtx.controls.target.copy(camTargetTmp);
  sceneCtx.controls.update();

  const updateFrame = (dtSec: number) => {
    const t = proxyState.timeCursor;

    if (t > 4.2 || explodeBlend > 0) {
      engineHooks.fanRotorGroup.rotation.z += dtSec * 1.15;
    }

    const msSinceInteract = performance.now() - sceneCtx.getLastInteractionTime();
    const userPausedCamera =
      sceneCtx.isUserInteracting() ||
      msSinceInteract < ANIMATION_CONFIG.CAMERA_RESUME_IDLE_MS;

    if (!userPausedCamera) {
      const aspect =
        sceneCtx.renderer.domElement.clientWidth /
        Math.max(1, sceneCtx.renderer.domElement.clientHeight);
      const isPortrait = aspect < 1.0 || reelMode;

      const baseDistScale = reelMode
        ? 1.74
        : isPortrait
          ? Math.min(1.9, Math.max(1.2, 1.16 / Math.max(0.45, aspect)))
          : 1.0;
      const distScale = baseDistScale * (1 + explodeBlend * 0.42);

      const targetFov = reelMode || aspect < 0.72 ? 46 : 35;
      if (Math.abs(sceneCtx.camera.fov - targetFov) > 0.05) {
        sceneCtx.camera.fov += (targetFov - sceneCtx.camera.fov) * Math.min(1, dtSec * 6);
        sceneCtx.camera.updateProjectionMatrix();
      }

      const sampleTime = explodedState ? ANIMATION_CONFIG.DURATION : t;
      sampleCameraAtTime(sampleTime, camPosTmp, camTargetTmp);

      if (reelMode || aspect < 0.72) {
        camTargetTmp.y += 0.28;
      }

      if (distScale !== 1.0) {
        offsetDirTmp.subVectors(camPosTmp, camTargetTmp).multiplyScalar(distScale);
        camPosTmp.copy(camTargetTmp).add(offsetDirTmp);
      }

      if (assembledCompleted && !explodedState && master.progress() >= 0.999) {
        idleTime += dtSec;
        const bob = Math.sin(idleTime * 1.35) * 0.018;
        sceneCtx.aircraftRoot.position.y = -0.042 + bob;
        for (let i = 0; i < gearCompressionParts.length; i++) {
          gearCompressionParts[i].position.y = wheelRestY[i] - (-0.042 + bob);
        }
        const orbitAngle = idleTime * 0.09;
        offsetDirTmp.subVectors(camPosTmp, camTargetTmp);
        offsetDirTmp.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitAngle);
        camPosTmp.copy(camTargetTmp).add(offsetDirTmp);
      }

      if (currentShake > 0.0005) {
        camPosTmp.x += (Math.random() - 0.5) * currentShake;
        camPosTmp.y += (Math.random() - 0.5) * currentShake;
        currentShake *= Math.pow(0.001, dtSec);
      } else {
        currentShake = 0;
      }

      const lerpAlpha = Math.min(1, dtSec * 6.5);
      sceneCtx.camera.position.lerp(camPosTmp, lerpAlpha);
      sceneCtx.controls.target.lerp(camTargetTmp, lerpAlpha);
    }

    sceneCtx.controls.update();
  };

  const exitExplodeModeImmediate = () => {
    if (explodeTween) {
      explodeTween.kill();
      explodeTween = null;
    }
    explodeBlend = 0;
    explodedState = false;
    callbacks.onExplodeChange?.(false);
  };

  const play = () => {
    if (explodedState || explodeBlend > 0.001) {
      toggleExplode();
      return;
    }
    if (master.progress() >= 0.999) {
      replay();
      return;
    }
    master.play();
  };

  const pause = () => {
    master.pause();
  };

  const replay = () => {
    exitExplodeModeImmediate();
    assembledCompleted = false;
    idleTime = 0;
    partFiredCue.fill(false);
    proxyState.timeCursor = 0;
    evaluateAssemblyAtTime(0, false);
    sceneCtx.resetInteractionTimer();
    master.seek(0, false);
    master.play(0);
  };

  const seekProgress = (norm: number) => {
    exitExplodeModeImmediate();
    const clamped = Math.max(0, Math.min(1, norm));
    const targetTime = clamped * ANIMATION_CONFIG.DURATION;
    assembledCompleted = clamped >= 0.999;
    partFiredCue.fill(false);
    proxyState.timeCursor = targetTime;
    master.seek(targetTime, false);
    evaluateAssemblyAtTime(targetTime, false);

    // Snap camera immediately when paused/scrubbed so URL ?t=... and scrubber frames render accurately
    sampleCameraAtTime(targetTime, camPosTmp, camTargetTmp);
    const aspect =
      sceneCtx.renderer.domElement.clientWidth /
      Math.max(1, sceneCtx.renderer.domElement.clientHeight);
    const isPortrait = aspect < 1.0 || reelMode;
    const distScale = reelMode
      ? 1.74
      : isPortrait
        ? Math.min(1.9, Math.max(1.2, 1.16 / Math.max(0.45, aspect)))
        : 1.0;
    if (reelMode || aspect < 0.72) camTargetTmp.y += 0.28;
    if (distScale !== 1.0) {
      offsetDirTmp.subVectors(camPosTmp, camTargetTmp).multiplyScalar(distScale);
      camPosTmp.copy(camTargetTmp).add(offsetDirTmp);
    }
    sceneCtx.camera.position.copy(camPosTmp);
    sceneCtx.controls.target.copy(camTargetTmp);
    sceneCtx.controls.update();
  };

  const setSpeed = (rate: number) => {
    master.timeScale(rate);
  };

  const toggleExplode = () => {
    if (explodeTween) {
      explodeTween.kill();
      explodeTween = null;
    }
    master.pause();

    if (!explodedState) {
      if (proxyState.timeCursor < ANIMATION_CONFIG.DURATION - 0.05) {
        proxyState.timeCursor = ANIMATION_CONFIG.DURATION;
        master.seek(ANIMATION_CONFIG.DURATION, false);
        evaluateAssemblyAtTime(ANIMATION_CONFIG.DURATION, false);
      }
      explodedState = true;
      assembledCompleted = false;
      callbacks.onExplodeChange?.(true);
      audio.trigger('whoosh');

      const state = { r: explodeBlend };
      explodeTween = gsap.to(state, {
        r: 1,
        duration: 1.45,
        ease: 'power3.out',
        onUpdate: () => {
          explodeBlend = state.r;
          applyConstellationExplode(explodeBlend);
        },
      });
    } else {
      explodedState = false;
      callbacks.onExplodeChange?.(false);
      audio.trigger('whoosh');

      const state = { r: explodeBlend };
      explodeTween = gsap.to(state, {
        r: 0,
        duration: 1.65,
        ease: 'power3.inOut',
        onUpdate: () => {
          explodeBlend = state.r;
          applyConstellationExplode(explodeBlend);
        },
        onComplete: () => {
          explodeBlend = 0;
          audio.trigger('heavy');
          proxyState.timeCursor = ANIMATION_CONFIG.DURATION;
          master.seek(ANIMATION_CONFIG.DURATION, false);
          evaluateAssemblyAtTime(ANIMATION_CONFIG.DURATION, false);
          assembledCompleted = true;
          callbacks.onComplete?.();
        },
      });
    }
  };

  const setReelMode = (enabled: boolean) => {
    reelMode = enabled;
    if (enabled) {
      sceneCtx.resetInteractionTimer();
    }
  };

  const dispose = () => {
    explodeTween?.kill();
    master.kill();
  };

  return {
    master,
    play,
    pause,
    replay,
    seekProgress,
    setSpeed,
    toggleExplode,
    isExploded: () => explodedState,
    setReelMode,
    updateFrame,
    dispose,
  };
}
