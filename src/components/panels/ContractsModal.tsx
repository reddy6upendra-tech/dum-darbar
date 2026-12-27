import { X, ScrollText, CheckCircle2, Gift } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { formatRupees, RECIPE_EMOJI } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

export function ContractsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, contract, catalogRecipes, claimDailyContract, claimDailyStreak } = useShopStore();
  if (!open || !shop) return null;

  const recipeName = catalogRecipes.find((r) => r.key === contract?.recipe_key)?.short_name ?? contract?.recipe_key ?? '';
  const pct = contract ? Math.min(100, (contract.progress_qty / Math.max(1, contract.target_qty)) * 100) : 0;
  const ready = Boolean(contract && !contract.claimed && contract.progress_qty >= contract.target_qty);
  const todayIst = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const canClaimStreak = shop.last_streak_date !== todayIst;

  return (
    <div role="dialog" aria-modal="true" aria-label="Daily Contracts and Streak" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative w-full max-w-md p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#B4690E]">
          <ScrollText className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Daily Rewards</span>
        </div>
        <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">Catering & Streak</h2>

        {/* Daily Streak Card */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#C59643]/60 bg-[#FFF8EA] p-3.5">
          <div className="flex items-center gap-2.5">
            <Gift className="h-7 w-7 text-[#C75D3B]" />
            <div>
              <div className="text-sm font-extrabold text-[#2B1B12]">
                Day {(shop.streak_days ?? 0) + (canClaimStreak ? 1 : 0)} Streak Bonus
              </div>
              <div className="text-[11px] font-semibold text-[#6B4A34]">
                {canClaimStreak ? 'Claim today’s treasury gift!' : 'Claimed today · come back tomorrow!'}
              </div>
            </div>
          </div>
          <BrassButton size="sm" variant={canClaimStreak ? 'saffron' : 'ghost'} disabled={!canClaimStreak} onClick={() => void claimDailyStreak()}>
            {canClaimStreak ? 'Claim' : 'Done'}
          </BrassButton>
        </div>

        {/* Daily Catering Contract */}
        {contract && (
          <div className="mt-4 rounded-2xl border-2 border-[#1F6E6C]/45 bg-[#FFFBF2] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#144D4C]">
                  Today’s Catering Contract
                </div>
                <div className="mt-0.5 font-[var(--font-display)] text-lg font-bold text-[#2B1B12]">
                  {contract.title}
                </div>
              </div>
              <span className="text-2xl">{RECIPE_EMOJI[contract.recipe_key] ?? '🍲'}</span>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs font-bold text-[#2B1B12]">
              <span>Serve {contract.target_qty}× {recipeName}</span>
              <span className="tabular-nums text-[#1F6E6C]">
                {contract.progress_qty} / {contract.target_qty}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#4E2F1E]/15">
              <div
                className={`h-full rounded-full transition-all ${ready || contract.claimed ? 'bg-[#225A45]' : 'bg-[#E89B25]'}`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between">
              <div className="text-xs font-extrabold text-[#8E5610]">
                Reward: {formatRupees(contract.reward_rupees)} · +{contract.reward_xp} XP
              </div>
              {contract.claimed ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#225A45]/15 px-2.5 py-1 text-xs font-extrabold text-[#1B4A38]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Claimed
                </span>
              ) : (
                <BrassButton size="sm" variant={ready ? 'emerald' : 'wood'} disabled={!ready} onClick={() => void claimDailyContract()}>
                  {ready ? 'Claim Bonus' : 'In Progress'}
                </BrassButton>
              )}
            </div>
          </div>
        )}
      </ParchmentCard>
    </div>
  );
}
