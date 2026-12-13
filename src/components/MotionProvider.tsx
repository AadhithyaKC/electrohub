'use client';

import { LazyMotion, MotionConfig } from 'motion/react';
import * as m from 'motion/react-m';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { APPLE_SPRING, EXPO_OUT } from '@/lib/motion';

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
    const fallback = window.setTimeout(reveal, 1600);

    return () => {
      window.removeEventListener('eh:spiral-edge-ready', reveal);
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <LazyMotion features={loadMotionFeatures}>
      <MotionConfig reducedMotion="user" transition={APPLE_SPRING}>
        <SpiralRevealContext.Provider value={revealed}>
          <m.div
            initial={false}
            animate={{ opacity: revealed ? 1 : 0, y: revealed ? 0 : 6 }}
            transition={{ duration: 0.45, ease: EXPO_OUT }}
            className="relative z-10 flex min-h-full flex-1 flex-col"
          >
            {children}
          </m.div>
        </SpiralRevealContext.Provider>
      </MotionConfig>
    </LazyMotion>
  );
}
