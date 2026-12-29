/**
 * Master Animation Tunables — modify these values to adjust pacing,
 * exploded spread, camera spline beats, or snap feel.
 */
export const ANIMATION_CONFIG = {
  /** Total assembly film duration in seconds at 1x speed */
  DURATION: 26.0,

  /** Default stagger spacing between repetitive elements (ribs, petals) */
  STAGGER: 0.08,

  /** Global multiplier applied to every part's exploded offset vector */
  EXPLODE_DISTANCE: 1.0,

  /** Brief pre-lock hover pause (seconds) before large skin panels snap down */
  HOVER_DURATION: 0.055,

  /** Subtle camera shake amplitude (meters) when large panels snap home */
  SHAKE_INTENSITY: 0.022,

  /** Seconds of user inactivity after manual drag before auto-camera resumes */
  CAMERA_RESUME_IDLE_MS: 3000,

  /** Stage progress label windows across the 26s timeline */
  STAGE_WINDOWS: [
    { start: 0.0, end: 2.6, label: 'Landing Gear & Chassis' },
    { start: 2.6, end: 7.0, label: 'GE F404 Turbofan' },
    { start: 7.0, end: 11.0, label: 'Cockpit & Intakes' },
    { start: 11.0, end: 16.0, label: 'Compound Delta Wing' },
    { start: 16.0, end: 22.0, label: 'Composite Airframe Skin' },
    { start: 22.0, end: 24.3, label: 'Canopy & IAF Markings' },
    { start: 24.3, end: 26.1, label: 'Complete — HAL Tejas' },
  ] as const,

  /**
   * Continuous single-take orbiting camera keyframes.
   * Time in [0..26], camera position [x,y,z], and lookAt target [x,y,z].
   */
  CAMERA_PATH: [
    { t: 0.0, pos: [-6.8, 0.35, -9.6] as [number, number, number], target: [0.0, -0.35, -0.4] as [number, number, number] },
    { t: 2.6, pos: [-1.2, 0.95, -12.0] as [number, number, number], target: [0.0, -0.25, -0.4] as [number, number, number] },
    { t: 5.8, pos: [10.4, 3.0, 11.0] as [number, number, number], target: [0.0, 0.1, 3.4] as [number, number, number] },
    { t: 9.8, pos: [12.8, 2.1, -0.8] as [number, number, number], target: [0.0, 0.1, -0.9] as [number, number, number] },
    { t: 14.3, pos: [5.4, 14.0, 14.0] as [number, number, number], target: [0.3, -0.5, 0.8] as [number, number, number] },
    { t: 18.8, pos: [10.4, 6.0, -1.8] as [number, number, number], target: [0.0, 0.2, 0.3] as [number, number, number] },
    { t: 22.6, pos: [9.4, 3.25, -10.8] as [number, number, number], target: [0.0, 0.32, -0.3] as [number, number, number] },
    { t: 26.0, pos: [9.5, 3.1, -13.0] as [number, number, number], target: [0.0, 0.42, -0.1] as [number, number, number] },
  ] as const,
} as const;

export function getStageLabelAtTime(timeSec: number): string {
  for (const w of ANIMATION_CONFIG.STAGE_WINDOWS) {
    if (timeSec >= w.start && timeSec < w.end) {
      return w.label;
    }
  }
  return 'Complete — HAL Tejas';
}
