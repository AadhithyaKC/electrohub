'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Award,
  Calendar,
  Check,
  Cpu,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  fetchSidebarData,
  type LeaderboardContributor,
} from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';
import { playClick, playSuccess } from '@/lib/sound';

interface SidebarProps {
  totalPostsCount: number;
  friendRequestIds?: string[];
  onToggleConnect?: (memberId: string, memberName: string) => void;
}

export default function Sidebar({
  totalPostsCount,
  friendRequestIds = [],
  onToggleConnect,
}: SidebarProps) {
  const { requireAuth, user } = useAuth();
  const [contributors, setContributors] = useState<LeaderboardContributor[]>([]);
  const [membersCount, setMembersCount] = useState<number>(0);
  const [activeBuildsCount, setActiveBuildsCount] = useState<number>(0);
  const [eventsCount, setEventsCount] = useState<number>(0);
  const [localRequests, setLocalRequests] =
    useState<string[]>(friendRequestIds);

  const activeRequests = onToggleConnect ? friendRequestIds : localRequests;

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const load = () => {
      fetchSidebarData(supabase)
        .then((data) => {
          if (!active) return;
          setContributors(data.contributors);
          setMembersCount(data.membersCount);
          setActiveBuildsCount(data.activeBuildsCount);
          setEventsCount(data.eventsCount);
        })
        .catch(() => {
          // Ignore transient network errors
        });
    };

    load();

    const channel = supabase
      .channel('electrohub-sidebar-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        load
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        load
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'events' },
        load
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [totalPostsCount, user?.id]);

  const statItems = [
    { label: 'Members', value: membersCount, icon: Users },
    { label: 'Active Builds', value: activeBuildsCount, icon: Wrench },
    { label: 'Events', value: eventsCount, icon: Calendar },
    { label: 'Feed Threads', value: totalPostsCount, icon: Cpu },
  ];

  const handleConnect = async (memberId: string, memberName: string) => {
    if (!requireAuth(`connect with ${memberName}`)) return;
    if (onToggleConnect) {
      onToggleConnect(memberId, memberName);
      return;
    }
    if (!user) return;
    const supabase = createClient();
    const exists = activeRequests.includes(memberId);
    if (exists) {
      playClick();
      setLocalRequests((prev) => prev.filter((id) => id !== memberId));
      await supabase
        .from('friend_requests')
        .delete()
        .eq('sender_id', user.id)
        .eq('receiver_id', memberId);
    } else {
      playSuccess();
      setLocalRequests((prev) => [...prev, memberId]);
      await supabase.from('friend_requests').insert({
        sender_id: user.id,
        receiver_id: memberId,
        status: 'pending',
      });
    }
  };

  return (
    <aside className="hidden lg:block space-y-4 lg:sticky lg:top-20">
      {/* Club Overview & Stats Card */}
      <section className="liquid-glass-sm rounded-xl border">
        <div className="border-b border-[#E6E4DD]/60 px-4 py-3.5 dark:border-[#222326]/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
              <Cpu className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
              Electrohub Collective
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 p-3.5">
          {statItems.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-lg border border-[#E6E4DD]/70 bg-[#F4F3EF]/60 px-3 py-2 dark:border-[#222326]/80 dark:bg-[#17181B]/60"
            >
              <div className="flex items-center justify-between text-[#6E7075] dark:text-[#8A8F98]">
                <span className="text-[11px] font-medium">{label}</span>
                <Icon className="h-3.5 w-3.5" />
              </div>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Top Contributors Leaderboard with Connect */}
      <section className="liquid-glass-sm rounded-xl border p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#6E7075] dark:text-[#8A8F98]" />
            <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
              Top Contributors
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
            30d pts
          </span>
        </div>

        {contributors.length > 0 ? (
          <ul className="mt-3.5 space-y-2.5">
            {contributors.map((member, idx) => {
              const isSent = activeRequests.includes(member.id);
              const isSelf = user?.id === member.id;

              return (
                <li key={member.id} className="flex items-center gap-2.5">
                  <span
                    className={`w-3.5 text-center font-mono text-xs font-semibold tabular-nums ${
                      idx === 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-[#6E7075] dark:text-[#8A8F98]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  {member.avatarUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={member.avatarUrl}
                      alt={member.name}
                      loading="lazy"
                      decoding="async"
                      className="h-7 w-7 shrink-0 rounded-md border border-[#E6E4DD] object-cover dark:border-[#222326]"
                    />
                  ) : (
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#141517] text-[11px] font-semibold text-white ring-1 ring-black/10 dark:ring-white/10 ${member.avatarColor}`}
                    >
                      {member.initials}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#141517] dark:text-[#F7F8F8]">
                      {member.name}
                    </p>
                    <p className="truncate text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
                      {member.specialty} ·{' '}
                      <span className="font-mono tabular-nums">
                        {member.points}
                      </span>
                    </p>
                  </div>

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => handleConnect(member.id, member.name)}
                      title={isSent ? 'Request Sent' : 'Send teammate request'}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-all active:scale-[0.97] cursor-pointer ${
                        isSent
                          ? 'animate-pop border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : 'border-[#E6E4DD] bg-[#F4F3EF]/80 text-[#141517] hover:bg-[#EAE8E1] dark:border-[#222326] dark:bg-[#17181B]/80 dark:text-[#F7F8F8] dark:hover:bg-[#222326]'
                      }`}
                    >
                      {isSent ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Sent</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3 w-3" />
                          <span>Connect</span>
                        </>
                      )}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-[#6E7075] dark:text-[#8A8F98]">
            Leaderboard populates as members post, reply, and attend events.
          </p>
        )}
      </section>

      {/* Upcoming Events Shortcut */}
      <section className="liquid-glass-sm rounded-xl border p-3.5">
        <Link
          href="/events"
          onClick={() => playClick()}
          className="flex items-center justify-between rounded-lg border border-[#E6E4DD]/70 bg-[#F4F3EF]/60 px-3 py-2 text-xs font-medium text-[#141517] transition-all hover:bg-[#EAE8E1]/80 active:scale-[0.98] dark:border-[#222326]/80 dark:bg-[#17181B]/60 dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
        >
          <span className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-[#3B82F6]" />
            Upcoming Hackathons
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[#6E7075] dark:text-[#8A8F98]" />
        </Link>
      </section>
    </aside>
  );
}
