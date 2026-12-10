export const APPLE_SPRING = {
  type: 'spring' as const,
  stiffness: 450,
  damping: 34,
  mass: 0.8,
};

export const EXPO_OUT = [0.16, 1, 0.3, 1] as const;

export const MODAL_ENTER_TRANSITION = {
  duration: 0.22,
  ease: EXPO_OUT,
};

export const MODAL_EXIT_TRANSITION = {
  duration: 0.16,
  ease: EXPO_OUT,
};

export const BACKDROP_TRANSITION = {
  duration: 0.18,
  ease: EXPO_OUT,
};

export const MODAL_VARIANTS = {
  initial: { opacity: 0, scale: 0.96, y: 10 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: MODAL_ENTER_TRANSITION,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 6,
    transition: MODAL_EXIT_TRANSITION,
  },
};

export const BACKDROP_VARIANTS = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: BACKDROP_TRANSITION },
  exit: { opacity: 0, transition: MODAL_EXIT_TRANSITION },
};

export const DRAWER_VARIANTS = {
  initial: { x: '-100%' },
  animate: { x: 0, transition: APPLE_SPRING },
  exit: { x: '-100%', transition: { duration: 0.2, ease: EXPO_OUT } },
};

export const POPOVER_VARIANTS = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.18, ease: EXPO_OUT },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: -4,
    transition: { duration: 0.12, ease: EXPO_OUT },
  },
};

export const TAP_FEEDBACK = { scale: 0.975 };
