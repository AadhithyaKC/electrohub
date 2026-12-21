'use client';

import { useCallback, useRef, useState } from 'react';
import { ChevronUp, Upload } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import FileUpload from '@/components/FileUpload';
import {
  ACCEPTED_ATTACHMENT_TYPES,
  MAX_ATTACHMENTS_PER_ITEM,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '@/lib/attachments';
import { APPLE_SPRING, EXPO_OUT, TAP_FEEDBACK } from '@/lib/motion';

interface AttachmentUploadFieldProps {
  onFilesChange: (files: File[]) => void;
  maxFiles?: number;
  compact?: boolean;
  disabled?: boolean;
  buttonLabel?: string;
}

const EXPAND_TRANSITION = {
  height: { duration: 0.28, ease: EXPO_OUT },
  opacity: { duration: 0.2, ease: EXPO_OUT },
  scale: APPLE_SPRING,
  y: APPLE_SPRING,
};

export default function AttachmentUploadField({
  onFilesChange,
  maxFiles = MAX_ATTACHMENTS_PER_ITEM,
  compact = false,
  disabled = false,
  buttonLabel = 'Upload',
}: AttachmentUploadFieldProps) {
  const [expanded, setExpanded] = useState(false);
  const [hasMountedZone, setHasMountedZone] = useState(false);
  const [attachedCount, setAttachedCount] = useState(0);
  const filesRef = useRef<File[]>([]);

  const handleUploadSuccess = useCallback(
    (file: File) => {
      if (!filesRef.current.includes(file)) {
        const next = [...filesRef.current, file].slice(0, maxFiles);
        filesRef.current = next;
        setAttachedCount(next.length);
        onFilesChange(next);
      }
    },
    [maxFiles, onFilesChange]
  );

  const handleFileRemove = useCallback(
    (removedFile: File) => {
      const next = filesRef.current.filter((f) => f !== removedFile);
      filesRef.current = next;
      setAttachedCount(next.length);
      onFilesChange(next);
    },
    [onFilesChange]
  );

  const handleOpen = () => {
    setHasMountedZone(true);
    setExpanded(true);
  };

  return (
    <div className="w-full">
      <AnimatePresence initial={false}>
        {!expanded && (
          <m.div
            key="upload-trigger"
            initial={{ opacity: 0, height: 0, scale: 0.96 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            exit={{ opacity: 0, height: 0, scale: 0.96 }}
            transition={EXPAND_TRANSITION}
            className="overflow-hidden"
          >
            <m.button
              type="button"
              disabled={disabled}
              whileTap={TAP_FEEDBACK}
              onClick={handleOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] font-medium text-[#141517] transition-colors hover:border-[#D4D1C8] hover:bg-[#F4F3EF] disabled:opacity-50 cursor-pointer dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:border-white/[0.18] dark:hover:bg-white/[0.08] ${
                compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
              }`}
            >
              <Upload
                className={
                  compact
                    ? 'h-3 w-3 text-[#52565E] dark:text-[#B2B7C0]'
                    : 'h-3.5 w-3.5 text-[#52565E] dark:text-[#B2B7C0]'
                }
              />
              <span>{buttonLabel}</span>
              {attachedCount > 0 && (
                <span className="rounded bg-[#F4F3EF] px-1.5 py-0.5 font-mono text-[10px] text-[#141517] dark:bg-white/[0.12] dark:text-[#FAF9F6]">
                  {attachedCount}
                </span>
              )}
            </m.button>
          </m.div>
        )}
      </AnimatePresence>

      {hasMountedZone && (
        <m.div
          initial={{ height: 0, opacity: 0, scale: 0.96, y: -6 }}
          animate={
            expanded
              ? { height: 'auto', opacity: 1, scale: 1, y: 0 }
              : { height: 0, opacity: 0, scale: 0.96, y: -6 }
          }
          transition={EXPAND_TRANSITION}
          style={{ pointerEvents: expanded ? 'auto' : 'none' }}
          aria-hidden={!expanded}
          className="overflow-hidden"
        >
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#52565E] dark:text-[#B2B7C0]">
                Attach files (.docx, .pdf, .jpg, .png · 5 MB total)
              </span>
              <button
                type="button"
                tabIndex={expanded ? 0 : -1}
                onClick={() => setExpanded(false)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#52565E] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
              >
                <ChevronUp className="h-3 w-3" />
                <span>Hide</span>
              </button>
            </div>
            <FileUpload
              acceptedFileTypes={ACCEPTED_ATTACHMENT_TYPES}
              maxFileSize={MAX_ATTACHMENT_SIZE_BYTES}
              maxTotalSize={MAX_ATTACHMENT_SIZE_BYTES}
              maxFiles={maxFiles}
              uploadDelay={350}
              onUploadSuccess={handleUploadSuccess}
              onFileRemove={handleFileRemove}
              className="max-w-none"
            />
          </div>
        </m.div>
      )}
    </div>
  );
}
