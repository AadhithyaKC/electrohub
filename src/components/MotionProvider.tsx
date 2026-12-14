'use client';

import { LazyMotion, MotionConfig } from 'motion/react';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { APPLE_SPRING } from '@/lib/motion';

const loadMotionFeatures = () =>
  import('motion/react').then((mod) => mod.domMax);

const SpiralRevealContext = createContext(false);

export function useSpiralRevealed() {
  return useContext(SpiralRevealContext);
}

export default function MotionProvider({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (prefersReduced) {
      Promise.resolve().then(() => setRevealed(true));
      return;
    }

    const reveal = () => setRevealed(true);
    window.addEventListener('eh:spiral-edge-ready', reveal, { once: true });
    const fallback = window.setTimeout(reveal, 850);

    return () => {
      window.removeEventListener('eh:spiral-edge-ready', reveal);
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <LazyMotion features={loadMotionFeatures}>
      <MotionConfig reducedMotion="user" transition={APPLE_SPRING}>
        <SpiralRevealContext.Provider value={revealed}>
          <div
            style={{
              opacity: revealed ? 1 : 0,
              transform: revealed
                ? 'translate3d(0, 0, 0)'
                : 'translate3d(0, 6px, 0)',
              transition:
                'opacity 220ms cubic-bezier(0.16, 1, 0.3, 1), transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="relative z-10 flex min-h-full flex-1 flex-col"
          >
            {children}
          </div>
        </SpiralRevealContext.Provider>
      </MotionConfig>
    </LazyMotion>
  );
}
