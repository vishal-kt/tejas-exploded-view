import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MechanicalAudioSynth } from './animation/audio';
import {
  createTejasTimeline,
  type TejasTimelineController,
} from './animation/timeline';
import { buildTejasAircraft } from './parts';
import { createScene, type SceneContext } from './scene/createScene';
import { ControlsOverlay } from './ui/ControlsOverlay';
import { LabelsOverlay } from './ui/LabelsOverlay';

const SPEED_OPTIONS = [0.5, 1, 1.5] as const;

function getInitialUrlState() {
  if (typeof window === 'undefined') return { initialTime: null as number | null, initialReel: false };
  const params = new URLSearchParams(window.location.search);
  const tParam = params.get('t');
  const parsed = tParam !== null && !Number.isNaN(Number(tParam))
    ? Math.max(0, Math.min(26, Number(tParam)))
    : null;
  return {
    initialTime: parsed,
    initialReel: params.get('reel') === '1',
  };
}

export function App() {
  const rootWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  const sceneRef = useRef<SceneContext | null>(null);
  const timelineRef = useRef<TejasTimelineController | null>(null);
  const audioRef = useRef<MechanicalAudioSynth | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [{ initialTime, initialReel }] = useState(() => getInitialUrlState());
  const [isPlaying, setIsPlaying] = useState(() => initialTime === null);
  const [isComplete, setIsComplete] = useState(false);
  const [isExploded, setIsExploded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageLabel, setStageLabel] = useState('Landing Gear & Chassis');
  const [speedIdx, setSpeedIdx] = useState(1); // 1x default
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [labelsEnabled, setLabelsEnabled] = useState(false);
  const [reelMode, setReelMode] = useState(() => initialReel);
  const [isRecording, setIsRecording] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Resize WebGL viewport cleanly whenever window or Reel Mode frame size changes
  const handleResize = useCallback(() => {
    const ctx = sceneRef.current;
    const host = canvasHostRef.current;
    if (!ctx || !host) return;
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    ctx.camera.aspect = w / Math.max(1, h);
    ctx.camera.updateProjectionMatrix();
    ctx.renderer.setSize(w, h);
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const sceneCtx = createScene(host);
    const assembly = buildTejasAircraft(sceneCtx.aircraftRoot);
    const audio = new MechanicalAudioSynth();

    sceneRef.current = sceneCtx;
    audioRef.current = audio;

    const controller = createTejasTimeline(sceneCtx, assembly, audio, {
      onProgress: (p, _t, label) => {
        setProgress(p);
        setStageLabel(label);
        if (p < 0.995) {
          setIsComplete(false);
        }
      },
      onComplete: () => {
        setIsComplete(true);
        setIsPlaying(false);
      },
      onExplodeChange: (exploded) => {
        setIsExploded(exploded);
      },
    });
    timelineRef.current = controller;

    if (initialTime !== null) {
      controller.pause();
      controller.seekProgress(initialTime / 26);
    }
    if (initialReel) {
      controller.setReelMode(true);
    }

    // Expose safe debug/inspection handle on window for headless screenshot verification
    (window as unknown as Record<string, unknown>).__TEJAS_DEBUG__ = {
      seekSeconds: (s: number) => {
        controller.pause();
        controller.seekProgress(s / 26);
        setIsPlaying(false);
      },
      toggleExplode: () => controller.toggleExplode(),
      setReelMode: (v: boolean) => {
        setReelMode(v);
        controller.setReelMode(v);
      },
      partCount: assembly.registry.parts.length,
    };

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      controller.updateFrame(dt);
      sceneCtx.renderer.render(sceneCtx.scene, sceneCtx.camera);
    };
    rafId = requestAnimationFrame(animate);

    const onWinResize = () => handleResize();
    window.addEventListener('resize', onWinResize);

    const ro = new ResizeObserver(() => handleResize());
    ro.observe(host);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onWinResize);
      ro.disconnect();
      controller.dispose();
      assembly.dispose();
      audio.dispose();
      sceneCtx.dispose();
      sceneRef.current = null;
      timelineRef.current = null;
      audioRef.current = null;
    };
  }, [handleResize, initialReel, initialTime]);

  // Reframe camera & renderer smoothly when Reel Mode toggles
  useEffect(() => {
    timelineRef.current?.setReelMode(reelMode);
    const id = requestAnimationFrame(() => handleResize());
    return () => cancelAnimationFrame(id);
  }, [reelMode, handleResize]);

  // Track browser fullscreen state
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleTogglePlay = useCallback(() => {
    const ctrl = timelineRef.current;
    if (!ctrl) return;
    if (isPlaying) {
      ctrl.pause();
      setIsPlaying(false);
    } else {
      ctrl.play();
      setIsPlaying(true);
    }
  }, [isPlaying]);

  const handleReplay = useCallback(() => {
    const ctrl = timelineRef.current;
    if (!ctrl) return;
    ctrl.replay();
    setIsComplete(false);
    setIsPlaying(true);
  }, []);

  const handleScrub = useCallback((norm: number) => {
    const ctrl = timelineRef.current;
    if (!ctrl) return;
    ctrl.pause();
    ctrl.seekProgress(norm);
    setIsPlaying(false);
  }, []);

  const handleCycleSpeed = useCallback(() => {
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    setSpeedIdx(nextIdx);
    timelineRef.current?.setSpeed(SPEED_OPTIONS[nextIdx]);
  }, [speedIdx]);

  const handleToggleExplode = useCallback(() => {
    const ctrl = timelineRef.current;
    if (!ctrl) return;
    ctrl.toggleExplode();
    setIsPlaying(false);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setEnabled(next);
      return next;
    });
  }, []);

  const handleToggleLabels = useCallback(() => {
    setLabelsEnabled((prev) => !prev);
  }, []);

  const handleToggleReelMode = useCallback(() => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
    }
    setReelMode((prev) => !prev);
  }, [isRecording]);

  const handleToggleRecordReel = useCallback(() => {
    const canvas = sceneRef.current?.renderer.domElement;
    if (!canvas) return;

    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = canvas.captureStream(60);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'hal-tejas-exploded-assembly-reel.webm';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      // Restart from 0 so recording captures full assembly film cleanly
      timelineRef.current?.replay();
      setIsComplete(false);
      setIsPlaying(true);
    } catch {
      setIsRecording(false);
    }
  }, [isRecording]);

  const handleToggleFullscreen = useCallback(() => {
    const el = rootWrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  }, []);

  // Keyboard shortcuts: Space (play/pause), R (replay), E (explode)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReplay();
      } else if (e.key === 'e' || e.key === 'E') {
        handleToggleExplode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleTogglePlay, handleReplay, handleToggleExplode]);

  const showLabels = labelsEnabled && (progress >= 0.9 || isExploded || isComplete);

  return (
    <div
      ref={rootWrapperRef}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden ${
        reelMode ? 'bg-neutral-950/92' : 'bg-[#f8f8f6]'
      }`}
    >
      {/* Viewport Container: Fullscreen normally, crisp 9:16 vertical studio card in Reel Mode */}
      <div
        ref={canvasHostRef}
        className={`relative overflow-hidden transition-all duration-300 ${
          reelMode
            ? 'aspect-[9/16] h-[min(94vh,880px)] max-w-[94vw] rounded-[28px] border border-white/15 bg-[#f8f8f6] shadow-2xl'
            : 'h-full w-full'
        }`}
      >
        {/* Subtle 9:16 framing corner guides in Reel Mode */}
        {reelMode && (
          <div className="pointer-events-none absolute inset-4 z-10 rounded-2xl border border-dashed border-neutral-900/12" />
        )}

        {/* Optional 3D-projected leader-line technical labels */}
        <LabelsOverlay
          visible={showLabels}
          sceneRef={sceneRef}
          containerRef={canvasHostRef}
        />

        {/* Minimal Product-Visualization UI Overlay */}
        <ControlsOverlay
          isPlaying={isPlaying}
          isComplete={isComplete}
          isExploded={isExploded}
          progress={progress}
          stageLabel={stageLabel}
          speed={SPEED_OPTIONS[speedIdx]}
          soundEnabled={soundEnabled}
          labelsEnabled={labelsEnabled}
          reelMode={reelMode}
          isRecording={isRecording}
          isFullscreen={isFullscreen}
          onTogglePlay={handleTogglePlay}
          onReplay={handleReplay}
          onScrub={handleScrub}
          onCycleSpeed={handleCycleSpeed}
          onToggleExplode={handleToggleExplode}
          onToggleSound={handleToggleSound}
          onToggleLabels={handleToggleLabels}
          onToggleReelMode={handleToggleReelMode}
          onToggleRecordReel={handleToggleRecordReel}
          onToggleFullscreen={handleToggleFullscreen}
        />
      </div>
    </div>
  );
}

export default App;
