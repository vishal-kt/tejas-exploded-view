# HAL Tejas — Exploded View Assembly Animation

Real-time 3D procedural CGI exploded-view assembly experience of India's **HAL Tejas Light Combat Aircraft**, built with Three.js, GSAP, React, TypeScript, and Tailwind CSS — zero external 3D models, textures, or audio assets.

## Features

- **Procedural HAL Tejas Mk1/Mk1A Airframe**: 13.2 m length, 8.2 m wingspan, 4.4 m height, tailless compound cranked delta wing (`50°` / `62.5°` leading edge sweep, `-4°` forward-swept trailing edge), single central GE F404-style turbofan with 32 instanced fan blades and 16 articulated heat-tinted nozzle petals, bifurcated side intakes, gold-tinted teardrop bubble canopy, starboard IFR refuelling probe, and procedural Indian Air Force markings.
- **26-Second Master Assembly Choreography**: Curved quadratic-Bezier fly-ins, pre-lock hover pause, `back.out` snap, continuous `CatmullRomCurve3` orbiting camera, suspension settle, and post-assembly idle showcase.
- **Interactive Controls**: Play/Pause, Replay, Speed (`0.5x` / `1x` / `1.5x`), CAD **Explode / Reassemble** constellation toggle, optional WebAudio mechanical sound synthesizer (OFF by default), 3D-projected component labels, Fullscreen, and **9:16 Reel Mode** with `MediaRecorder` WebM export.

## Local Development

```bash
npm install
npm run dev
npm run build
```
