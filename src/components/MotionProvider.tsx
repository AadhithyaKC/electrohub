'use client';

import { LazyMotion, MotionConfig } from 'motion/react';
import { createContext, useContext, type ReactNode } from 'react';
import { APPLE_SPRING } from '@/lib/motion';

const loadMotionFeatures = () =>
  import('motion/react').then((mod) => mod.domMax);

const SpiralRevealContext = createContext(true);

export function useSpiralRevealed() {
  return useContext(SpiralRevealContext);
}

export default function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadMotionFeatures}>
      <MotionConfig reducedMotion="user" transition={APPLE_SPRING}>
        <SpiralRevealContext.Provider value={true}>
          <div className="relative z-10 flex min-h-full flex-1 flex-col">
            {children}
          </div>
        </SpiralRevealContext.Provider>
      </MotionConfig>
    </LazyMotion>
  );
}
