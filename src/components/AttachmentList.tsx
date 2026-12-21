'use client';

import { FileText, ExternalLink } from 'lucide-react';
import {
  getAttachmentDisplayName,
  getUrlExtension,
  isImageAttachment,
} from '@/lib/attachments';
import { toSafeHttpUrl } from '@/lib/urlValidation';

interface AttachmentListProps {
  attachments: string[];
  title: string;
  onOpenLightbox?: (imageIndex: number) => void;
  compact?: boolean;
}

export default function AttachmentList({
  attachments,
  title,
  onOpenLightbox,
  compact = false,
}: AttachmentListProps) {
  if (!attachments || attachments.length === 0) return null;

  const safeUrls = attachments
    .map((url) => toSafeHttpUrl(url))
    .filter((url): url is string => Boolean(url));
  if (safeUrls.length === 0) return null;

  const imageUrls = safeUrls.filter((url) => isImageAttachment(url));
  const docUrls = safeUrls.filter((url) => !isImageAttachment(url));

  return (
    <div className={compact ? 'mt-2 space-y-2' : 'mt-3.5 space-y-2.5'}>
      {imageUrls.length > 0 && (
        <div>
          {imageUrls.length === 1 && (
            <button
              type="button"
              onClick={() => onOpenLightbox?.(0)}
              className={`block overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] transition-opacity hover:opacity-95 dark:border-[#222326] dark:bg-[#17181B] ${
                onOpenLightbox ? 'cursor-pointer' : 'cursor-default'
              } ${compact ? 'max-w-xs' : 'w-full'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrls[0]}
                alt={`${title} attachment 1`}
                loading="lazy"
                decoding="async"
                className={
                  compact
                    ? 'max-h-48 w-full object-cover'
                    : 'aspect-[16/9] max-h-80 w-full object-cover'
                }
              />
            </button>
          )}

          {imageUrls.length === 2 && (
            <div className={`grid grid-cols-2 gap-1.5 ${compact ? 'max-w-sm' : ''}`}>
              {imageUrls.map((src, idx) => (
                <button
                  key={src + idx}
                  type="button"
                  onClick={() => onOpenLightbox?.(idx)}
                  className={`overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] transition-opacity hover:opacity-95 dark:border-[#222326] dark:bg-[#17181B] ${
                    onOpenLightbox ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`${title} attachment ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {imageUrls.length >= 3 && (
            <div className={`grid grid-cols-2 gap-1.5 ${compact ? 'max-w-sm' : ''}`}>
              <button
                type="button"
                onClick={() => onOpenLightbox?.(0)}
                className={`row-span-2 overflow-hidden rounded-lg border border-[#222326] bg-[#17181B] transition-opacity hover:opacity-95 ${
                  onOpenLightbox ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrls[0]}
                  alt={`${title} attachment 1`}
                  loading="lazy"
                  decoding="async"
                  className="h-full min-h-[160px] w-full object-cover"
                />
              </button>
              {imageUrls.slice(1, 3).map((src, idx) => (
                <button
                  key={src + idx}
                  type="button"
                  onClick={() => onOpenLightbox?.(idx + 1)}
                  className={`overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] transition-opacity hover:opacity-95 dark:border-[#222326] dark:bg-[#17181B] ${
                    onOpenLightbox ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`${title} attachment ${idx + 2}`}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {docUrls.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {docUrls.map((url, idx) => {
            const name = getAttachmentDisplayName(url);
            const ext = getUrlExtension(url).toUpperCase() || 'FILE';
            return (
              <a
                key={url + idx}
                href={url}
                download={name}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex max-w-full items-center gap-2 rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141517] transition-colors hover:border-[#D4D1C8] hover:bg-[#F4F3EF] dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-[#FAF9F6] dark:hover:border-white/[0.2] dark:hover:bg-white/[0.07]"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#52565E] dark:text-[#B2B7C0]" />
                <span className="max-w-[200px] truncate font-medium">
                  {name}
                </span>
                <span className="rounded bg-[#F4F3EF] px-1.5 py-0.5 font-mono text-[10px] text-[#52565E] dark:bg-white/[0.08] dark:text-[#B2B7C0]">
                  {ext}
                </span>
                <ExternalLink className="h-3 w-3 shrink-0 text-[#52565E] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 dark:text-[#B2B7C0]" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
