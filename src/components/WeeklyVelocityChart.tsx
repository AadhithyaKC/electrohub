'use client';

import {
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface WeeklyVelocityPoint {
  label: string;
  posts: number;
  replies: number;
}

interface WeeklyVelocityChartProps {
  data: WeeklyVelocityPoint[];
  maxWeeklyTotal: number;
  className?: string;
}

const DEG = Math.PI / 180;
const YAW_3D = 22 * DEG;
const PITCH_3D = 24 * DEG;
const YAW_LIMIT = 40 * DEG;
const PITCH_LIMIT = 45 * DEG;
const STIFFNESS = 140;
const DAMPING = 2 * Math.sqrt(STIFFNESS);
const REST_EPSILON = 0.0005;

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

type Rgb = [number, number, number];
const BASE_ZERO: Rgb = [37, 39, 45];
const BASE_ACTIVE: Rgb = [59, 130, 246];
const BASE_HOVER: Rgb = [147, 197, 253];

function shade([r, g, b]: Rgb, factor: number) {
  return `rgb(${Math.round(r * factor)},${Math.round(g * factor)},${Math.round(b * factor)})`;
}

function project(
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number,
  x: number,
  y: number,
  z: number
): [number, number] {
  const cyaw = Math.cos(yaw);
  const syaw = Math.sin(yaw);
  const cpitch = Math.cos(pitch);
  const spitch = Math.sin(pitch);

  const xr = x * cyaw - z * syaw;
  const zr = x * syaw + z * cyaw;
  const yr = y * cpitch - zr * spitch;

  return [cx + xr * scale, cy - yr * scale];
}

function inside(points: [number, number][], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      hit = !hit;
    }
  }
  return hit;
}

function drawPolygon(ctx: CanvasRenderingContext2D, points: [number, number][]) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.closePath();
}

export default function WeeklyVelocityChart({
  data,
  maxWeeklyTotal,
  className,
}: WeeklyVelocityChartProps) {
  const [flat, setFlat] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sim = useRef({
    yaw: YAW_3D,
    yawSpeed: 0,
    yawTarget: YAW_3D,
    pitch: PITCH_3D,
    pitchSpeed: 0,
    pitchTarget: PITCH_3D,
    hovered: -1,
    width: 0,
    height: 0,
    dpr: 1,
    drag: null as null | {
      id: number;
      x: number;
      y: number;
      yaw: number;
      pitch: number;
      moved: boolean;
    },
    raf: 0,
    last: 0,
  });

  const bars = useMemo(() => {
    const safeMax = Math.max(1, maxWeeklyTotal);
    return data.map((pt, idx) => {
      const total = pt.posts + pt.replies;
      const height =
        total === 0 ? 0.14 : 0.35 + (total / safeMax) * 3.1;
      return { ...pt, idx, total, height };
    });
  }, [data, maxWeeklyTotal]);

  const barsRef = useRef(bars);

  const draw = useCallback(() => {
    const s = sim.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!(canvas && ctx && s.width)) return;

    const list = barsRef.current;
    const n = Math.max(1, list.length);
    const maxH = 3.5;

    const isDark = document.documentElement.classList.contains('dark');
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    ctx.clearRect(0, 0, s.width, s.height);

    const scale = Math.min((s.width - 40) / (n * 1.15), (s.height - 52) / 4.2);
    const cx = s.width / 2;
    const cy = s.height * 0.72;

    const proj = (x: number, y: number, z: number) =>
      project(s.yaw, s.pitch, scale, cx, cy, x, y, z);

    // Subtle horizontal grid lines
    const gridRows = 4;
    ctx.strokeStyle = isDark
      ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(20, 21, 23, 0.09)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= gridRows; g++) {
      const gy = (g / gridRows) * maxH;
      const p0 = proj(-n / 2 - 0.15, gy, -0.5);
      const p1 = proj(n / 2 + 0.15, gy, -0.5);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
    }

    // Order bars back-to-front by yaw
    const ordered = [...list].sort((a, b) => {
      const ax = a.idx + 0.5 - n / 2;
      const bx = b.idx + 0.5 - n / 2;
      return Math.sin(s.yaw) >= 0 ? bx - ax : ax - bx;
    });

    const barWidth = 0.62;
    const barDepth = 0.62;

    for (const bar of ordered) {
      const x0 = bar.idx - n / 2 + (1 - barWidth) / 2;
      const x1 = x0 + barWidth;
      const z0 = -barDepth / 2;
      const z1 = barDepth / 2;
      const h = bar.height;

      const rgb: Rgb =
        bar.idx === s.hovered
          ? BASE_HOVER
          : bar.total === 0
          ? isDark
            ? BASE_ZERO
            : [220, 223, 228]
          : BASE_ACTIVE;

      const faces: { points: [number, number][]; factor: number; isFront?: boolean }[] = [];

      // Front face (z = z1)
      faces.push({
        points: [proj(x0, 0, z1), proj(x1, 0, z1), proj(x1, h, z1), proj(x0, h, z1)],
        factor: 0.92,
        isFront: true,
      });

      // Side face based on yaw
      if (Math.sin(s.yaw) > 0.01) {
        faces.push({
          points: [proj(x0, 0, z0), proj(x0, 0, z1), proj(x0, h, z1), proj(x0, h, z0)],
          factor: 0.68,
        });
      } else if (Math.sin(s.yaw) < -0.01) {
        faces.push({
          points: [proj(x1, 0, z0), proj(x1, 0, z1), proj(x1, h, z1), proj(x1, h, z0)],
          factor: 0.68,
        });
      }

      // Top face when pitched
      if (s.pitch > 0.02) {
        faces.push({
          points: [proj(x0, h, z0), proj(x1, h, z0), proj(x1, h, z1), proj(x0, h, z1)],
          factor: 1.0,
        });
      }

      for (const face of faces) {
        drawPolygon(ctx, face.points);
        ctx.fillStyle = shade(rgb, face.factor);
        ctx.fill();
        ctx.strokeStyle = isDark
          ? bar.total === 0
            ? 'rgba(255, 255, 255, 0.15)'
            : 'rgba(255, 255, 255, 0.2)'
          : bar.total === 0
          ? 'rgba(20, 21, 23, 0.14)'
          : 'rgba(20, 21, 23, 0.16)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }

      // Week label below bar
      const [lx, ly] = proj(x0 + barWidth / 2, -0.35, z1);
      ctx.fillStyle =
        bar.idx === s.hovered
          ? isDark
            ? '#FAF9F6'
            : '#141517'
          : isDark
          ? '#B2B7C0'
          : '#52565E';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`W${bar.idx + 1}`, lx, ly);
    }
  }, []);

  const tickRef = useRef<(now: number) => void>(() => {});

  const tick = useCallback(
    (now: number) => {
      const s = sim.current;
      s.raf = 0;
      const dt = s.last ? Math.min((now - s.last) / 1000, 1 / 30) : 1 / 60;
      s.last = now;

      let energy = 0;
      if (!s.drag) {
        const yForce = (s.yawTarget - s.yaw) * STIFFNESS - s.yawSpeed * DAMPING;
        s.yawSpeed += yForce * dt;
        s.yaw += s.yawSpeed * dt;

        const pForce = (s.pitchTarget - s.pitch) * STIFFNESS - s.pitchSpeed * DAMPING;
        s.pitchSpeed += pForce * dt;
        s.pitch += s.pitchSpeed * dt;

        energy = Math.max(
          Math.abs(s.yawSpeed),
          Math.abs(s.yawTarget - s.yaw),
          Math.abs(s.pitchSpeed),
          Math.abs(s.pitchTarget - s.pitch)
        );
      }

      draw();
      if (s.drag || energy > REST_EPSILON) {
        s.raf = requestAnimationFrame((t) => tickRef.current(t));
      } else {
        s.last = 0;
      }
    },
    [draw]
  );

  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const wake = useCallback(() => {
    const s = sim.current;
    if (!s.raf) {
      s.raf = requestAnimationFrame((t) => tickRef.current(t));
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const s = sim.current;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      s.width = entry.contentRect.width;
      s.height = entry.contentRect.height;
      s.dpr = dpr;
      canvas.width = Math.round(entry.contentRect.width * dpr);
      canvas.height = Math.round(entry.contentRect.height * dpr);
      draw();
    });
    ro.observe(canvas);
    const themeObserver = new MutationObserver(() => {
      draw();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => {
      themeObserver.disconnect();
      ro.disconnect();
      cancelAnimationFrame(s.raf);
    };
  }, [draw]);

  useEffect(() => {
    barsRef.current = bars;
    draw();
  }, [bars, draw]);

  const toggleView = () => {
    const nextFlat = !flat;
    setFlat(nextFlat);
    sim.current.yawTarget = nextFlat ? 0 : YAW_3D;
    sim.current.pitchTarget = nextFlat ? 0 : PITCH_3D;
    wake();
  };

  const hitTest = (x: number, y: number) => {
    const s = sim.current;
    const list = barsRef.current;
    const n = Math.max(1, list.length);
    const scale = Math.min((s.width - 40) / (n * 1.15), (s.height - 52) / 4.2);
    const cx = s.width / 2;
    const cy = s.height * 0.72;
    const proj = (px: number, py: number, pz: number) =>
      project(s.yaw, s.pitch, scale, cx, cy, px, py, pz);

    for (let i = list.length - 1; i >= 0; i--) {
      const bar = list[i];
      const x0 = bar.idx - n / 2 + 0.19;
      const x1 = x0 + 0.62;
      const z1 = 0.31;
      const poly = [
        proj(x0, 0, z1),
        proj(x1, 0, z1),
        proj(x1, bar.height, z1),
        proj(x0, bar.height, z1),
      ];
      if (inside(poly, x, y)) return bar.idx;
    }
    return -1;
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sim.current.drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      yaw: sim.current.yaw,
      pitch: sim.current.pitch,
      moved: false,
    };
    setDragging(true);
    wake();
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = sim.current;
    if (s.drag && s.drag.id === e.pointerId) {
      const dx = e.clientX - s.drag.x;
      const dy = e.clientY - s.drag.y;
      if (!s.drag.moved && Math.hypot(dx, dy) > 4) {
        s.drag.moved = true;
      }
      s.yaw = clamp(s.drag.yaw - dx * 0.35 * DEG, -YAW_LIMIT, YAW_LIMIT);
      s.pitch = clamp(s.drag.pitch + dy * 0.35 * DEG, 0, PITCH_LIMIT);
      s.yawTarget = s.yaw;
      s.pitchTarget = s.pitch;
      draw();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (hit !== s.hovered) {
      s.hovered = hit;
      setHoveredIdx(hit >= 0 ? hit : null);
      draw();
    }
  };

  const finishDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = sim.current;
    const d = s.drag;
    if (!d || d.id !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    s.drag = null;
    setDragging(false);
    if (d.moved) {
      const nextFlat = s.pitch < PITCH_3D * 0.35;
      setFlat(nextFlat);
      s.yawTarget = nextFlat ? 0 : YAW_3D;
      s.pitchTarget = nextFlat ? 0 : PITCH_3D;
    } else {
      s.yawTarget = flat ? 0 : YAW_3D;
      s.pitchTarget = flat ? 0 : PITCH_3D;
    }
    wake();
  };

  const activeBar = hoveredIdx !== null ? bars[hoveredIdx] : null;

  return (
    <div
      className={cn(
        'flex flex-col justify-between border-t border-[#E6E4DD] pt-6 pb-2 select-none xl:border-t-0 xl:border-l xl:pt-2 xl:pl-6 dark:border-white/[0.08]',
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#3B82F6]" />
          <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
            Weekly Velocity
          </h2>
        </div>

        <button
          type="button"
          onClick={toggleView}
          className="rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-1 font-mono text-[11px] text-[#52565E] transition-colors hover:bg-[#F4F3EF] hover:text-[#141517] cursor-pointer dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08] dark:hover:text-[#FAF9F6]"
        >
          {flat ? '3D Bars' : '2D Bars'}
        </button>
      </div>

      <div className="relative mt-2 h-64 w-full">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="Weekly velocity chart"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onPointerLeave={() => {
            if (sim.current.hovered !== -1) {
              sim.current.hovered = -1;
              setHoveredIdx(null);
              draw();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleView();
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              if (bars.length === 0) return;
              const cur = sim.current.hovered;
              const next =
                e.key === 'ArrowRight'
                  ? cur < 0
                    ? 0
                    : Math.min(bars.length - 1, cur + 1)
                  : cur < 0
                  ? bars.length - 1
                  : Math.max(0, cur - 1);
              sim.current.hovered = next;
              setHoveredIdx(next);
              draw();
            } else if (e.key === 'ArrowUp' && flat) {
              e.preventDefault();
              toggleView();
            } else if (e.key === 'ArrowDown' && !flat) {
              e.preventDefault();
              toggleView();
            }
          }}
          className={cn(
            'h-full w-full touch-none outline-none',
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          )}
        />
      </div>

      <div className="mt-2 flex min-h-5 items-center justify-between gap-3 font-mono text-[11px] text-[#52565E] dark:text-zinc-300">
        <span>
          {activeBar
            ? `W${activeBar.idx + 1} · ${activeBar.posts} posts, ${activeBar.replies} replies`
            : 'Drag to orbit · Hover to inspect'}
        </span>
        <span className="text-[10px] text-[#6E7075] dark:text-[#B2B7C0]">posts + replies</span>
      </div>
    </div>
  );
}
