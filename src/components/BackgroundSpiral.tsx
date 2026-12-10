'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

const LineSpiral = dynamic(() => import('@/components/LineSpiral'), {
  ssr: false,
});

export default function BackgroundSpiral() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMounted(true);
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {mounted && (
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
          dpr={0.85}
          lightMode={false}
          mouseInteraction
          clickBurst
        />
      )}
    </div>
  );
}
