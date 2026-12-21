'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { Bell, Check, CheckCheck, UserCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { POPOVER_VARIANTS } from '@/lib/motion';
import { createClient } from '@/lib/supabase/client';
import { formatRelativeTimestamp } from '@/lib/supabase/feed';

interface ProfileSummary {
  id: string;
  display_name: string;
  initials: string;
  avatar_url: string | null;
  year_label: string;
}

interface FriendRequestRow {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  updated_at: string;
  sender: ProfileSummary | ProfileSummary[] | null;
  receiver: ProfileSummary | ProfileSummary[] | null;
}

export interface ConnectionNotification {
  key: string;
  requestId: string;
  kind: 'incoming_request' | 'request_accepted';
  peerId: string;
  peerName: string;
  peerInitials: string;
  peerAvatarUrl?: string;
  peerYear: string;
  timestampIso: string;
}

function readSeenKeys(storageKey: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeSeenKeys(storageKey: string, keys: Set<string>) {
  try {
    // Keep only the latest 100 seen notification keys.
    const trimmed = Array.from(keys).slice(-100);
    window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export default function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const userId = user?.id ?? null;
  const storageKey = userId ? `electrohub-seen-notifications:${userId}` : '';

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ConnectionNotification[]>([]);
  const [seenKeys, setSeenKeys] = useState<Set<string>>(() =>
    storageKey ? readSeenKeys(storageKey) : new Set()
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<ConnectionNotification | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const knownKeysRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((notif: ConnectionNotification) => {
    setToast(notif);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from('friend_requests')
      .select(
        'id, sender_id, receiver_id, status, created_at, updated_at, sender:profiles!friend_requests_sender_id_fkey(id, display_name, initials, avatar_url, year_label), receiver:profiles!friend_requests_receiver_id_fkey(id, display_name, initials, avatar_url, year_label)'
      )
      .or(
        `and(receiver_id.eq.${userId},status.eq.pending),and(sender_id.eq.${userId},status.eq.accepted)`
      )
      .order('updated_at', { ascending: false })
      .limit(30);

    if (error || !data) return;

    const mapped: ConnectionNotification[] = (data as FriendRequestRow[]).flatMap(
      (row): ConnectionNotification[] => {
      if (row.receiver_id === userId && row.status === 'pending') {
        const peer = Array.isArray(row.sender) ? row.sender[0] : row.sender;
        if (!peer) return [];
        return [
          {
            key: `${row.id}:pending`,
            requestId: row.id,
            kind: 'incoming_request',
            peerId: peer.id,
            peerName: peer.display_name,
            peerInitials: peer.initials,
            peerAvatarUrl: peer.avatar_url ?? undefined,
            peerYear: peer.year_label,
            timestampIso: row.created_at,
          },
        ];
      }

      if (row.sender_id === userId && row.status === 'accepted') {
        const peer = Array.isArray(row.receiver) ? row.receiver[0] : row.receiver;
        if (!peer) return [];
        return [
          {
            key: `${row.id}:accepted`,
            requestId: row.id,
            kind: 'request_accepted',
            peerId: peer.id,
            peerName: peer.display_name,
            peerInitials: peer.initials,
            peerAvatarUrl: peer.avatar_url ?? undefined,
            peerYear: peer.year_label,
            timestampIso: row.updated_at || row.created_at,
          },
        ];
      }

      return [];
    });

    if (initializedRef.current) {
      const newlyArrived = mapped.find((n) => !knownKeysRef.current.has(n.key));
      if (newlyArrived) {
        showToast(newlyArrived);
      }
    } else {
      initializedRef.current = true;
    }

    knownKeysRef.current = new Set(mapped.map((n) => n.key));
    setItems(mapped);
  }, [userId, showToast]);

  useEffect(() => {
    if (!isAuthenticated || !userId || !storageKey) {
      initializedRef.current = false;
      knownKeysRef.current = new Set();
      return;
    }

    const initId = window.setTimeout(() => {
      setSeenKeys(readSeenKeys(storageKey));
      void fetchNotifications();
    }, 0);

    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'friend_requests',
          filter: `receiver_id=eq.${userId}`,
        },
        () => {
          void fetchNotifications();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'friend_requests',
          filter: `sender_id=eq.${userId}`,
        },
        () => {
          void fetchNotifications();
        }
      )
      .subscribe();

    const onFocus = () => {
      void fetchNotifications();
    };
    window.addEventListener('focus', onFocus);

    // Fallback poll in case realtime replication is disabled on friend_requests
    const pollId = window.setInterval(() => {
      void fetchNotifications();
    }, 30_000);

    return () => {
      window.clearTimeout(initId);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(pollId);
      void supabase.removeChannel(channel);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [isAuthenticated, userId, storageKey, fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const markKeysSeen = useCallback(
    (keysToMark: string[]) => {
      if (!storageKey || keysToMark.length === 0) return;
      setSeenKeys((prev) => {
        const next = new Set(prev);
        for (const k of keysToMark) next.add(k);
        writeSeenKeys(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  const unreadCount = useMemo(
    () => items.filter((item) => !seenKeys.has(item.key)).length,
    [items, seenKeys]
  );

  const handleToggleOpen = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setToast(null);
      void fetchNotifications();
      markKeysSeen(items.map((i) => i.key));
    }
  };

  const handleAccept = async (item: ConnectionNotification) => {
    if (busyId) return;
    setBusyId(item.requestId);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('friend_requests')
        .update({ status: 'accepted' })
        .eq('id', item.requestId);
      if (!error) {
        markKeysSeen([item.key]);
        setItems((prev) => prev.filter((n) => n.requestId !== item.requestId));
        window.dispatchEvent(new CustomEvent('electrohub:connections-updated'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (item: ConnectionNotification) => {
    if (busyId) return;
    setBusyId(item.requestId);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('friend_requests')
        .delete()
        .eq('id', item.requestId);
      if (!error) {
        markKeysSeen([item.key]);
        setItems((prev) => prev.filter((n) => n.requestId !== item.requestId));
        window.dispatchEvent(new CustomEvent('electrohub:connections-updated'));
      }
    } finally {
      setBusyId(null);
    }
  };

  if (!isAuthenticated || !userId) {
    return null;
  }

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : 'Notifications'
          }
          aria-expanded={open}
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E6E4DD] bg-[#FFFFFF] text-[#141517] transition-colors hover:bg-[#F4F3EF] active:scale-[0.97] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] dark:border-[#2A2B2E] dark:bg-[#1C1D1F] dark:text-[#EEEEF0] dark:hover:bg-[#242528]"
        >
          <Bell className="h-4 w-4" strokeWidth={1.9} />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#2563EB] px-1 font-mono text-[10px] font-semibold leading-none text-white shadow-sm">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <AnimatePresence>
          {open && (
            <m.div
              key="notification-popover"
              variants={POPOVER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              role="dialog"
              aria-label="Notifications"
              className="absolute right-0 top-10 z-50 w-80 max-w-[calc(100vw-2rem)] origin-top-right overflow-hidden rounded-xl border border-black/[0.08] bg-[#FFFFFF]/95 shadow-2xl backdrop-blur-xl dark:border-white/[0.12] dark:bg-[#101113]/95"
            >
              <div className="flex items-center justify-between border-b border-black/[0.06] px-3.5 py-2.5 dark:border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <Bell className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <h2 className="text-xs font-semibold text-[#141517] dark:text-[#FAF9F6]">
                    Notifications
                  </h2>
                </div>
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => markKeysSeen(items.map((i) => i.key))}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#52565E] transition-colors hover:bg-black/[0.05] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-white/[0.06] dark:hover:text-[#FAF9F6]"
                  >
                    <CheckCheck className="h-3 w-3" />
                    <span>Mark read</span>
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {items.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <Bell className="mx-auto h-5 w-5 text-[#6E7075] dark:text-[#B2B7C0]" />
                    <p className="mt-2 text-xs font-medium text-[#141517] dark:text-[#FAF9F6]">
                      All caught up
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#52565E] dark:text-[#B2B7C0]">
                      Connection requests and approvals appear here.
                    </p>
                  </div>
                ) : (
                  items.map((item) => {
                    const isIncoming = item.kind === 'incoming_request';
                    const isBusy = busyId === item.requestId;
                    return (
                      <div
                        key={item.key}
                        className="flex items-start gap-2.5 px-3.5 py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <Link
                          href={`/profile?id=${item.peerId}`}
                          onClick={() => setOpen(false)}
                          className="shrink-0"
                        >
                          {item.peerAvatarUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={item.peerAvatarUrl}
                              alt={item.peerName}
                              width={32}
                              height={32}
                              className="h-8 w-8 rounded-md object-cover ring-1 ring-black/10 dark:ring-white/15"
                            />
                          ) : (
                            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#141517] text-[11px] font-semibold text-[#FAF9F6] dark:bg-[#1C1E22]">
                              {item.peerInitials}
                            </span>
                          )}
                        </Link>

                        <div className="min-w-0 flex-1">
                          <p className="text-xs leading-snug text-[#141517] dark:text-[#FAF9F6]">
                            <Link
                              href={`/profile?id=${item.peerId}`}
                              onClick={() => setOpen(false)}
                              className="font-semibold hover:underline"
                            >
                              {item.peerName}
                            </Link>{' '}
                            <span className="text-[#52565E] dark:text-[#B2B7C0]">
                              {isIncoming
                                ? 'sent you a connection request.'
                                : 'accepted your connection request.'}
                            </span>
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                            {isIncoming ? (
                              <UserPlus className="h-3 w-3 text-[#3B82F6]" />
                            ) : (
                              <UserCheck className="h-3 w-3 text-emerald-500" />
                            )}
                            <span>{formatRelativeTimestamp(item.timestampIso)}</span>
                          </div>

                          {isIncoming && (
                            <div className="mt-2 flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  void handleAccept(item);
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-[#141517] px-2.5 py-1 text-[11px] font-medium text-[#FAF9F6] transition-colors hover:bg-[#2A2C30] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-white"
                              >
                                <Check className="h-3 w-3" />
                                <span>{isBusy ? 'Saving...' : 'Accept'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  void handleDecline(item);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-black/[0.1] bg-[#F4F3EF] px-2.5 py-1 text-[11px] font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] disabled:opacity-50 cursor-pointer dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:bg-white/[0.08]"
                              >
                                <X className="h-3 w-3" />
                                <span>Decline</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>

      {/* Live Toast Notification when a new connection request or approval arrives */}
      <AnimatePresence>
        {toast && (
          <m.div
            key={toast.key}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            role="status"
            aria-live="polite"
            className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] items-start gap-2.5 rounded-xl border border-black/[0.08] bg-[#FFFFFF]/95 p-3 shadow-2xl backdrop-blur-xl dark:border-white/[0.12] dark:bg-[#101113]/95"
          >
            {toast.kind === 'incoming_request' ? (
              <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" />
            ) : (
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#141517] dark:text-[#FAF9F6]">
                {toast.kind === 'incoming_request'
                  ? 'New connection request'
                  : 'Connection approved'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#52565E] dark:text-[#B2B7C0]">
                {toast.kind === 'incoming_request'
                  ? `${toast.peerName} wants to connect with you.`
                  : `${toast.peerName} accepted your connection request.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[#52565E] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
