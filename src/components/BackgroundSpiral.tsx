'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

const LineSpiral = dynamic(() => import('@/components/LineSpiral'), {
  ssr: false,
});

export default function BackgroundSpiral() {
  const [mountConfig, setMountConfig] = useState<{
    ready: boolean;
    dpr: number;
    glow: number;
  }>({ ready: false, dpr: 0.7, glow: 0.25 });

  useEffect(() => {
    const isMobile =
      window.innerWidth < 768 ||
      window.matchMedia('(pointer: coarse)').matches;

    const frame = window.requestAnimationFrame(() => {
      setMountConfig({
        ready: true,
        dpr: isMobile ? 0.55 : 0.7,
        glow: isMobile ? 0 : 0.25,
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {mountConfig.ready && (
        <LineSpiral
          colors={['#ffffff', '#d4d4d8', '#a1a1aa']}
          lines={5}
          layers={2}
          twist={1}
          speed={1}
          spin={0.2}
          streaks={0.6}
          glow={mountConfig.glow}
          brightness={0.85}
          opacity={0.45}
          dpr={mountConfig.dpr}
          lightMode={false}
          mouseInteraction={false}
          clickBurst={false}
        />
      )}
    </div>
  );
}
