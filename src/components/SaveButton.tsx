"use client";

import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export interface SaveButtonProps {
  defaultSaved?: boolean;
  onToggle?: (saved: boolean) => void;
  className?: string;
}

/** A bookmark whose ink drops in from the top like a ribbon when saved. */
function Ribbon({
  saved,
  reduceMotion,
}: {
  saved: boolean;
  reduceMotion: boolean;
}) {
  const clip = useId();
  let ribbonTransition: object = { duration: 0.18, ease: EASE_OUT };
  if (reduceMotion) {
    ribbonTransition = { duration: 0 };
  } else if (saved) {
    ribbonTransition = { type: "spring", stiffness: 520, damping: 24 };
  }
  return (
    <svg
      aria-hidden
      className="size-3.5 overflow-visible"
      fill="none"
      viewBox="0 0 16 16"
    >
      <title>Bookmark</title>
      <defs>
        <clipPath id={clip}>
          <path d="M3.5 2.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v11.2l-4.5-3-4.5 3z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <m.rect
          animate={{ y: saved ? 0 : -16 }}
          className="fill-current"
          height="16"
          initial={false}
          transition={ribbonTransition}
          width="16"
          x="0"
          y="0"
        />
      </g>
      <path
        className="stroke-current"
        d="M3.5 2.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v11.2l-4.5-3-4.5 3z"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export default function SaveButton({
  defaultSaved = false,
  onToggle,
  className,
}: SaveButtonProps) {
  const [saved, setSaved] = useState(defaultSaved);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setSaved(defaultSaved);
    });
    return () => {
      active = false;
    };
  }, [defaultSaved]);

  const handleClick = () => {
    const next = !saved;
    setSaved(next);
    onToggle?.(next);
  };

  const swap = reduceMotion
    ? { duration: 0 }
    : { duration: 0.2, ease: EASE_OUT };

  return (
    <button
      aria-pressed={saved}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium outline-none cursor-pointer",
        "transition-colors duration-150 ease-out",
        "focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950",
        saved
          ? "border-[#141517] bg-[#141517] text-[#FAF9F6] hover:bg-[#2A2C30] dark:border-[#FAF9F6] dark:bg-[#FAF9F6] dark:text-[#08090A] dark:hover:bg-white"
          : "border-[#E6E4DD] bg-[#FFFFFF] text-[#52565E] hover:bg-[#F4F3EF] hover:text-[#141517] dark:border-[#222326] dark:bg-[#101113] dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#FAF9F6]",
        className
      )}
      onClick={handleClick}
      type="button"
    >
      <Ribbon reduceMotion={reduceMotion} saved={saved} />
      <span className="relative inline-flex overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          <m.span
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: saved ? -14 : 14, opacity: 0 }}
            initial={{ y: saved ? 14 : -14, opacity: 0 }}
            key={saved ? "saved" : "save"}
            transition={swap}
          >
            {saved ? "Saved" : "Save"}
          </m.span>
        </AnimatePresence>
      </span>
    </button>
  );
}
