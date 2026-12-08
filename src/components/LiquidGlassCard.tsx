import type { ReactNode } from 'react';

interface LiquidGlassCardProps {
  title: string;
  description: string;
  tag: string;
  children?: ReactNode;
}

export function LiquidGlassCard({
  title,
  description,
  tag,
  children,
}: LiquidGlassCardProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-6 text-white shadow-lg backdrop-blur-xl transition-transform duration-200 hover:border-white/30">
      {/* Subtle top-edge specular highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
      />

      <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium tracking-wide text-white/90">
        {tag}
      </span>

      <h3 className="mt-4 text-xl font-semibold tracking-tight text-white">
        {title}
      </h3>

      <p className="mt-2 text-sm leading-relaxed text-white/80">
        {description}
      </p>

      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export default function LiquidGlassCardShowcase() {
  return (
    <div className="relative flex min-h-[360px] w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 p-8">
      {/* Ambient gradient orbs behind the glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-16 h-64 w-64 rounded-full bg-cyan-400/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -bottom-16 h-64 w-64 rounded-full bg-violet-500/30 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-sm">
        <LiquidGlassCard
          tag="Embedded Systems"
          title="STM32 Telemetry Node"
          description="Low-power LoRa sensor board with real-time IMU fusion, LiPo power management, and over-the-air firmware updates."
        />
      </div>
    </div>
  );
}
