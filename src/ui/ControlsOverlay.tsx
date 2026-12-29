import {
  Boxes,
  CircleDot,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Tag,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface ControlsOverlayProps {
  isPlaying: boolean;
  isComplete: boolean;
  isExploded: boolean;
  progress: number;
  stageLabel: string;
  speed: number;
  soundEnabled: boolean;
  labelsEnabled: boolean;
  reelMode: boolean;
  isRecording: boolean;
  isFullscreen: boolean;
  onTogglePlay: () => void;
  onReplay: () => void;
  onScrub: (norm: number) => void;
  onCycleSpeed: () => void;
  onToggleExplode: () => void;
  onToggleSound: () => void;
  onToggleLabels: () => void;
  onToggleReelMode: () => void;
  onToggleRecordReel: () => void;
  onToggleFullscreen: () => void;
}

export function ControlsOverlay({
  isPlaying,
  isComplete,
  isExploded,
  progress,
  stageLabel,
  speed,
  soundEnabled,
  labelsEnabled,
  reelMode,
  isRecording,
  isFullscreen,
  onTogglePlay,
  onReplay,
  onScrub,
  onCycleSpeed,
  onToggleExplode,
  onToggleSound,
  onToggleLabels,
  onToggleReelMode,
  onToggleRecordReel,
  onToggleFullscreen,
}: ControlsOverlayProps) {
  const pct = Math.round(progress * 100);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Row: Editorial Header (hidden in Reel Mode for clean capture) */}
      <div className="flex items-start justify-between">
        {!reelMode ? (
          <header className="pointer-events-auto select-none">
            <div className="flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#FF9933]" />
              <h1 className="text-xs font-semibold uppercase tracking-[0.28em] text-neutral-900 sm:text-sm">
                HAL TEJAS
              </h1>
            </div>
            <p className="mt-0.5 text-[11px] font-normal tracking-[0.06em] text-neutral-500 sm:text-xs">
              Exploded View — Assembly Animation
            </p>
          </header>
        ) : (
          <div />
        )}

        {/* Reel Mode floating capture bar when 9:16 vertical mode is active */}
        {reelMode && (
          <div className="pointer-events-auto mx-auto flex items-center gap-2 rounded-full border border-black/10 bg-white/85 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <span className="font-mono-tech text-[10px] font-medium uppercase tracking-widest text-neutral-500">
              9:16 Reel
            </span>
            <button
              id="btn-record-reel"
              type="button"
              onClick={onToggleRecordReel}
              title={isRecording ? 'Stop & Download WebM' : 'Record Canvas to WebM'}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                isRecording
                  ? 'bg-[#FF9933] text-white'
                  : 'bg-neutral-900 text-white hover:bg-neutral-800'
              }`}
            >
              {isRecording ? (
                <>
                  <CircleDot className="h-3 w-3 animate-pulse" />
                  <span>Stop & Save</span>
                </>
              ) : (
                <>
                  <Video className="h-3 w-3" />
                  <span>Rec WebM</span>
                </>
              )}
            </button>
            <button
              id="btn-exit-reel"
              type="button"
              onClick={onToggleReelMode}
              title="Exit Reel Mode"
              className="flex h-6 w-6 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-black/5 hover:text-neutral-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Bar: Stage Progress + Controls */}
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-end sm:justify-between">
        {/* Left spacer on desktop so progress bar stays centered */}
        {!reelMode && <div className="hidden w-56 sm:block" />}

        {/* Bottom-Center: Thin assembly progress bar + stage label */}
        <div
          className={`pointer-events-auto w-full rounded-2xl border border-black/10 bg-white/80 px-3.5 py-2 shadow-sm backdrop-blur-md ${
            reelMode ? 'mx-auto max-w-[260px]' : 'max-w-xs sm:max-w-sm'
          }`}
        >
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-medium tracking-[0.04em] text-neutral-800">
              {stageLabel}
            </span>
            <span className="font-mono-tech text-[11px] font-medium text-neutral-500">
              {pct}%
            </span>
          </div>

          <div className="relative flex h-4 items-center">
            <div className="pointer-events-none h-[3px] w-full overflow-hidden rounded-full bg-neutral-900/12">
              <div
                className="h-full rounded-full bg-[#FF9933] transition-[width] duration-75"
                style={{ width: `${pct}%` }}
              />
            </div>
            <input
              id="timeline-scrubber"
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              onInput={(e) => onScrub(Number((e.target as HTMLInputElement).value) / 1000)}
              onChange={(e) => onScrub(Number(e.target.value) / 1000)}
              aria-label="Assembly timeline progress"
              className="timeline-scrubber absolute inset-0 z-10 h-full w-full"
            />
          </div>
        </div>

        {/* Bottom-Right Controls (hidden in Reel Mode for clean 9:16 recording) */}
        {!reelMode && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-black/10 bg-white/75 p-1.5 shadow-sm backdrop-blur-md">
            {/* Play / Pause */}
            <button
              id="btn-play-pause"
              type="button"
              onClick={onTogglePlay}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-800 transition-colors hover:bg-black/5 active:scale-95"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>

            {/* Replay (accented when animation completes) */}
            <button
              id="btn-replay"
              type="button"
              onClick={onReplay}
              title="Replay Assembly (R)"
              aria-label="Replay Assembly"
              className={`flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-all active:scale-95 ${
                isComplete && !isExploded
                  ? 'bg-[#FF9933] text-white shadow-sm hover:bg-[#f08b24]'
                  : 'text-neutral-800 hover:bg-black/5'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isComplete && !isExploded && <span className="hidden sm:inline">Replay</span>}
            </button>

            {/* Speed cycle 0.5x / 1x / 1.5x */}
            <button
              id="btn-speed"
              type="button"
              onClick={onCycleSpeed}
              title="Playback Speed"
              aria-label="Cycle playback speed"
              className="font-mono-tech flex h-9 min-w-[44px] items-center justify-center rounded-xl px-2 text-[11px] font-medium text-neutral-700 transition-colors hover:bg-black/5 active:scale-95"
            >
              {speed}x
            </button>

            <div className="mx-0.5 h-5 w-px bg-black/10" />

            {/* Explode / Reassemble toggle */}
            <button
              id="btn-explode"
              type="button"
              onClick={onToggleExplode}
              title={isExploded ? 'Reassemble Jet (E)' : 'Explode Parts (E)'}
              aria-label={isExploded ? 'Reassemble' : 'Explode'}
              className={`flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors active:scale-95 ${
                isExploded
                  ? 'bg-[#FF9933] text-white shadow-sm'
                  : 'text-neutral-800 hover:bg-black/5'
              }`}
            >
              <Boxes className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {isExploded ? 'Reassemble' : 'Explode'}
              </span>
            </button>

            {/* Optional Labels toggle */}
            <button
              id="btn-labels"
              type="button"
              onClick={onToggleLabels}
              title="Toggle Component Labels"
              aria-label="Toggle Labels"
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors active:scale-95 ${
                labelsEnabled
                  ? 'bg-[#FF9933]/15 text-[#d97706]'
                  : 'text-neutral-700 hover:bg-black/5'
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
            </button>

            {/* Optional Mechanical Synth Sound (OFF by default) */}
            <button
              id="btn-sound"
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute Mechanical Audio' : 'Enable Mechanical Audio'}
              aria-label={soundEnabled ? 'Mute audio' : 'Enable audio'}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors active:scale-95 ${
                soundEnabled
                  ? 'bg-[#FF9933]/15 text-[#d97706]'
                  : 'text-neutral-600 hover:bg-black/5'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>

            {/* 9:16 Reel Mode button */}
            <button
              id="btn-reel"
              type="button"
              onClick={onToggleReelMode}
              title="9:16 Vertical Reel Mode"
              aria-label="Toggle 9:16 Reel Mode"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-700 transition-colors hover:bg-black/5 active:scale-95"
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>

            {/* Fullscreen toggle */}
            <button
              id="btn-fullscreen"
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-700 transition-colors hover:bg-black/5 active:scale-95"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
