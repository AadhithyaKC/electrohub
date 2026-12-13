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
  }>({ ready: false, dpr: 0.85 });

  useEffect(() => {
    const isMobile =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 ||
        window.matchMedia('(pointer: coarse)').matches);

    let cancelled = false;
    const activate = () => {
      if (!cancelled) {
        setMountConfig({ ready: true, dpr: isMobile ? 0.75 : 0.85 });
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number }
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (win.requestIdleCallback) {
      const idleId = win.requestIdleCallback(activate, {
        timeout: isMobile ? 400 : 200,
      });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timer = window.setTimeout(activate, isMobile ? 300 : 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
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
          glow={0.35}
          brightness={0.85}
          opacity={0.45}
          dpr={mountConfig.dpr}
          lightMode={false}
          mouseInteraction
          clickBurst
        />
      )}
    </div>
  );
}
