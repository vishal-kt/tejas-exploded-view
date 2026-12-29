import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { SceneContext } from '../scene/createScene';

export interface TejasLabelAnchor {
  id: string;
  title: string;
  detail: string;
  anchor: [number, number, number];
  offset2D: [number, number];
}

const TEJAS_ANNOTATIONS: TejasLabelAnchor[] = [
  {
    id: 'radome',
    title: 'Radome',
    detail: 'EL/M-2032 / Uttam AESA Nose',
    anchor: [0, -0.11, -5.85],
    offset2D: [90, 42],
  },
  {
    id: 'canopy',
    title: 'Canopy',
    detail: 'Gold-Tinted Teardrop Bubble',
    anchor: [0, 0.78, -3.5],
    offset2D: [55, -86],
  },
  {
    id: 'intake',
    title: 'Side Intake',
    detail: 'Wing-Shielded Bifurcated Duct',
    anchor: [0.84, -0.08, -2.35],
    offset2D: [25, 96],
  },
  {
    id: 'delta-wing',
    title: 'Compound Delta Wing',
    detail: '50° / 62.5° Cranked Leading Edge',
    anchor: [-2.65, 0.08, 2.05],
    offset2D: [-110, -56],
  },
  {
    id: 'elevon',
    title: 'Elevons',
    detail: '-4° Forward-Swept Trailing Control',
    anchor: [-2.45, 0.04, 4.45],
    offset2D: [-115, 36],
  },
  {
    id: 'vertical-tail',
    title: 'Vertical Tail',
    detail: 'Monolithic Composite Fin + RWR',
    anchor: [0, 2.5, 5.1],
    offset2D: [108, -38],
  },
  {
    id: 'engine-nozzle',
    title: 'Engine Nozzle',
    detail: 'GE F404-IN20 Single Turbofan',
    anchor: [0, 0.0, 6.25],
    offset2D: [-115, -16],
  },
  {
    id: 'landing-gear',
    title: 'Tricycle Gear',
    detail: 'Twin Nose + Outward Main Oleo',
    anchor: [1.22, -0.92, 1.18],
    offset2D: [-40, 88],
  },
];

interface LabelsOverlayProps {
  visible: boolean;
  sceneRef: React.RefObject<SceneContext | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export function LabelsOverlay({
  visible,
  sceneRef,
  containerRef,
}: LabelsOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const itemsRef = useRef<Array<HTMLDivElement | null>>([]);
  const linesRef = useRef<Array<SVGLineElement | null>>([]);
  const dotsRef = useRef<Array<SVGCircleElement | null>>([]);

  useEffect(() => {
    const sceneCtx = sceneRef.current;
    if (!visible || !sceneCtx) return;
    const { camera, aircraftRoot } = sceneCtx;

    let rafId = 0;
    const worldVec = new THREE.Vector3();

    const updatePositions = () => {
      const container = containerRef.current;
      if (container) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        camera.updateMatrixWorld();
        aircraftRoot.updateMatrixWorld();

        const projected: Array<{
          sx: number;
          sy: number;
          lx: number;
          ly: number;
          show: boolean;
        }> = [];

        for (let i = 0; i < TEJAS_ANNOTATIONS.length; i++) {
          const item = TEJAS_ANNOTATIONS[i];
          worldVec.set(...item.anchor).applyMatrix4(aircraftRoot.matrixWorld);
          worldVec.project(camera);

          const inFront = worldVec.z < 1;
          const sx = (worldVec.x * 0.5 + 0.5) * w;
          const sy = (-worldVec.y * 0.5 + 0.5) * h;

          const lx = Math.max(105, Math.min(w - 115, sx + item.offset2D[0]));
          const ly = Math.max(70, Math.min(h - 95, sy + item.offset2D[1]));
          const show = inFront && sx > 0 && sx < w && sy > 0 && sy < h;
          projected.push({ sx, sy, lx, ly, show });
        }

        // 2D collision-avoidance pass so callout badges never overlap at any camera angle
        const boxW = 168;
        const boxH = 44;
        for (let iter = 0; iter < 5; iter++) {
          for (let i = 0; i < projected.length; i++) {
            if (!projected[i].show) continue;
            for (let j = i + 1; j < projected.length; j++) {
              if (!projected[j].show) continue;
              const dx = projected[j].lx - projected[i].lx;
              const dy = projected[j].ly - projected[i].ly;
              if (Math.abs(dx) < boxW && Math.abs(dy) < boxH) {
                const pushY = (boxH - Math.abs(dy)) * 0.55;
                const dirY = dy >= 0 ? 1 : -1;
                projected[i].ly = Math.max(70, projected[i].ly - dirY * pushY);
                projected[j].ly = Math.min(h - 95, projected[j].ly + dirY * pushY);
              }
            }
          }
        }

        for (let i = 0; i < TEJAS_ANNOTATIONS.length; i++) {
          const { sx, sy, lx, ly, show } = projected[i];
          const labelEl = itemsRef.current[i];
          const lineEl = linesRef.current[i];
          const dotEl = dotsRef.current[i];

          if (labelEl && lineEl && dotEl) {
            labelEl.style.opacity = show ? '1' : '0';
            labelEl.style.transform = `translate3d(${lx}px, ${ly}px, 0) translate(-50%, -50%)`;

            lineEl.style.opacity = show ? '0.65' : '0';
            lineEl.setAttribute('x1', String(sx));
            lineEl.setAttribute('y1', String(sy));
            lineEl.setAttribute('x2', String(lx));
            lineEl.setAttribute('y2', String(ly));

            dotEl.style.opacity = show ? '1' : '0';
            dotEl.setAttribute('cx', String(sx));
            dotEl.setAttribute('cy', String(sy));
          }
        }
      }
      rafId = requestAnimationFrame(updatePositions);
    };

    rafId = requestAnimationFrame(updatePositions);
    return () => cancelAnimationFrame(rafId);
  }, [visible, sceneRef, containerRef]);

  if (!visible) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden transition-opacity duration-500">
      <svg ref={svgRef} className="absolute inset-0 h-full w-full">
        {TEJAS_ANNOTATIONS.map((item, idx) => (
          <g key={item.id}>
            <line
              ref={(el) => {
                linesRef.current[idx] = el;
              }}
              stroke="#1f2937"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              ref={(el) => {
                dotsRef.current[idx] = el;
              }}
              r="3"
              fill="#FF9933"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </g>
        ))}
      </svg>

      {TEJAS_ANNOTATIONS.map((item, idx) => (
        <div
          key={item.id}
          ref={(el) => {
            itemsRef.current[idx] = el;
          }}
          className="absolute left-0 top-0 rounded-md border border-black/10 bg-white/88 px-2.5 py-1 shadow-sm backdrop-blur-md transition-opacity duration-300"
        >
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-900">
            {item.title}
          </div>
          <div className="text-[9px] tracking-wide text-neutral-500">{item.detail}</div>
        </div>
      ))}
    </div>
  );
}
