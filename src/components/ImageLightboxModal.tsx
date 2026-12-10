'use client';

import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { BACKDROP_VARIANTS, MODAL_VARIANTS } from '@/lib/motion';

interface ImageLightboxModalProps {
  images: string[];
  currentIndex: number;
  title: string;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}

export default function ImageLightboxModal({
  images,
  currentIndex,
  title,
  onChangeIndex,
  onClose,
}: ImageLightboxModalProps) {
  const src = images[currentIndex];
  if (!src) return null;

  return (
    <motion.div
      variants={BACKDROP_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      onClick={() => {
        onClose();
      }}
    >
      <motion.div
        variants={MODAL_VARIANTS}
        initial="initial"
        animate="animate"
        exit="exit"
        className="relative flex max-h-[90vh] max-w-4xl flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex w-full items-center justify-between text-xs text-white/85">
          <span className="font-mono">
            {currentIndex + 1} / {images.length}
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            aria-label="Close photo viewer"
            className="rounded-md bg-white/10 p-1.5 text-white transition-colors hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex items-center justify-center">
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => {
                onChangeIndex((currentIndex - 1 + images.length) % images.length);
              }}
              aria-label="Previous photo"
              className="mr-3 rounded-full border border-white/15 bg-black/50 p-2 text-white transition-all hover:bg-black/80 active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`${title} enlarged ${currentIndex + 1}`}
            loading="lazy"
            decoding="async"
            className="max-h-[80vh] max-w-[82vw] rounded-lg border border-white/15 object-contain shadow-2xl"
          />

          {images.length > 1 && (
            <button
              type="button"
              onClick={() => {
                onChangeIndex((currentIndex + 1) % images.length);
              }}
              aria-label="Next photo"
              className="ml-3 rounded-full border border-white/15 bg-black/50 p-2 text-white transition-all hover:bg-black/80 active:scale-95 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
