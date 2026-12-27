import { Search, Trophy, Flame, Star, IndianRupee, Users, ShieldCheck } from 'lucide-react';
import { useLeaderboardStore, type LeaderboardTab } from '../../state/useLeaderboardStore';
import { EMBLEM_META, formatRupees, TIER_INFO } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';

const TABS: Array<{ key: LeaderboardTab; label: string; icon: typeof Trophy }> = [
  { key: 'season_points', label: 'Heritage', icon: Trophy },
  { key: 'total_revenue', label: 'Revenue', icon: IndianRupee },
  { key: 'rating_avg', label: 'Rating', icon: Star },
  { key: 'best_rush_streak', label: 'Streak', icon: Flame },
];

export function LeaderboardPanel({ onJoinShopCode }: { onJoinShopCode: (code: string) => void }) {
  const { entries, tab, search, loading, setTab, setSearch } = useLeaderboardStore();

  const filtered = entries.filter((e) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      e.name.toLowerCase().includes(q) ||
      e.shop_code.toLowerCase().includes(q) ||
      e.tagline.toLowerCase().includes(q)
    );
  });

  return (
    <ParchmentCard className="p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#B4690E]" />
            <h2 className="font-[var(--font-display)] text-xl font-bold text-[#2B1B12] sm:text-2xl">
              Charminar Royal Leaderboard
            </h2>
          </div>
          <p className="mt-0.5 text-xs font-medium text-[#6B4A34]">
            Top co-op biryani houses across Hyderabad · Live rankings · Serve your first order to appear
          </p>
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E6522]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shop or code..."
            className="w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] py-2 pl-9 pr-3 text-xs font-medium text-[#2B1B12] placeholder-[#9B7A5C] outline-none transition focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                active
                  ? 'border-[#8E5610] bg-gradient-to-b from-[#F6BC46] to-[#E08D1E] text-[#2B1B12] shadow-sm'
                  : 'border-[#C59643]/45 bg-[#FFF9ED] text-[#5B3D28] hover:bg-[#F3E2C4]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-2">
        {loading && entries.length === 0 && (
          <div className="rounded-xl border border-[#C59643]/30 bg-[#FFF9ED] py-10 text-center text-sm font-medium text-[#6B4A34]">
            Lighting the lanterns & loading rankings…
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#C59643]/60 bg-[#FFF9ED]/80 py-10 text-center">
            <p className="font-[var(--font-display)] text-lg font-bold text-[#4E2F1E]">
              The throne above Charminar awaits!
            </p>
            <p className="mt-1 text-xs text-[#7A563B]">
              Create the first biryani shop, invite your friends with a passkey, and claim Rank #1.
            </p>
          </div>
        )}

        {filtered.map((shop, index) => {
          const rank = index + 1;
          const emblem = EMBLEM_META[shop.emblem]?.emoji ?? '🍲';
          const tierName = TIER_INFO[shop.tier]?.name ?? 'Nukkad Cart';
          const rankBg =
            rank === 1
              ? 'bg-gradient-to-br from-[#FFE27A] to-[#D98218] text-[#2B1B12] border-[#8E5610]'
              : rank === 2
              ? 'bg-gradient-to-br from-[#F3F4F6] to-[#9CA3AF] text-[#1F2937] border-[#6B7280]'
              : rank === 3
              ? 'bg-gradient-to-br from-[#F4C095] to-[#B46535] text-[#2B1B12] border-[#78350F]'
              : 'bg-[#4E2F1E]/10 text-[#4E2F1E] border-[#C59643]/40';

          return (
            <div
              key={shop.shop_id}
              className="group flex flex-wrap items-center gap-3 rounded-xl border border-[#C59643]/40 bg-[#FFFBF2]/95 px-3 py-2.5 transition hover:border-[#C59643] hover:shadow-md sm:flex-nowrap"
            >
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-extrabold tabular-nums ${rankBg}`}>
                {rank}
              </div>

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C59643]/45 bg-gradient-to-br from-[#F6E9D2] to-[#E9D1A7] text-xl">
                {emblem}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-[var(--font-display)] text-sm font-bold text-[#2B1B12] sm:text-base">
                    {shop.name}
                  </span>
                  <span className="rounded-md bg-[#1F6E6C]/12 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#144D4C]">
                    T{shop.tier} · {tierName.split(' ')[0]}
                  </span>
                  {shop.is_parent_house && (
                    <span className="rounded-md bg-[#E89B25]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#8E5610]">
                      👑 Empire ({shop.branch_count ?? 1})
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-[#6B4A34]">
                  <span className="font-[var(--font-mono)] text-[#8E6522]">{shop.shop_code}</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" /> {shop.member_count} crew
                  </span>
                  <span>{shop.plates_served} plates</span>
                </div>
              </div>

              <div className="flex items-center gap-3 text-right">
                <div>
                  <div className="text-sm font-extrabold tabular-nums text-[#2B1B12]">
                    {tab === 'total_revenue'
                      ? formatRupees(shop.total_revenue)
                      : tab === 'rating_avg'
                      ? `${Number(shop.rating_avg).toFixed(2)}★`
                      : tab === 'best_rush_streak'
                      ? `${shop.best_rush_streak} streak`
                      : `${shop.season_points.toLocaleString('en-IN')} pts`}
                  </div>
                  <div className="text-[10px] font-semibold text-[#7A563B] tabular-nums">
                    {tab === 'total_revenue'
                      ? `${Number(shop.rating_avg).toFixed(1)}★ · ${shop.plates_served} plates`
                      : `${Number(shop.rating_avg).toFixed(1)}★ · ${formatRupees(shop.total_revenue)}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJoinShopCode(shop.shop_code)}
                  title="Join with passkey (invited friends only)"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1F6E6C]/40 bg-[#1F6E6C]/10 px-2.5 text-[11px] font-bold text-[#144D4C] transition hover:bg-[#1F6E6C] hover:text-[#FBF3E4]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Enter</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ParchmentCard>
  );
}
