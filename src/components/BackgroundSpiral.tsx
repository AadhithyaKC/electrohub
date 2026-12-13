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
    let idleId: number | undefined;
    let timer: number | undefined;

    const win = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number }
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const activate = () => {
      if (!cancelled) {
        setMountConfig({ ready: true, dpr: isMobile ? 0.65 : 0.85 });
      }
    };

    const scheduleIdle = () => {
      if (cancelled) return;
      if (win.requestIdleCallback) {
        idleId = win.requestIdleCallback(activate, {
          timeout: isMobile ? 500 : 200,
        });
      } else {
        timer = window.setTimeout(activate, isMobile ? 350 : 100);
      }
    };

    if (document.readyState === 'complete') {
      scheduleIdle();
    } else {
      window.addEventListener('load', scheduleIdle, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', scheduleIdle);
      if (idleId !== undefined) win.cancelIdleCallback?.(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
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
