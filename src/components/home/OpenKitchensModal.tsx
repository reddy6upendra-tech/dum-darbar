import { useEffect, useState } from 'react';
import { X, Globe, Users, Flame, RefreshCw } from 'lucide-react';
import { useLeaderboardStore } from '../../state/useLeaderboardStore';
import { useAuthStore } from '../../state/useAuthStore';
import { supabase } from '../../lib/supabase';
import { EMBLEM_META, TIER_INFO } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

interface OpenKitchensModalProps {
  open: boolean;
  onClose: () => void;
  onJoined: (shopId: string) => void;
}

export function OpenKitchensModal({ open, onClose, onJoined }: OpenKitchensModalProps) {
  const { openKitchens, openLoading, fetchOpenKitchens } = useLeaderboardStore();
  const { displayName, avatarVariant, initSession, setProfile } = useAuthStore();
  const [chefName, setChefName] = useState(displayName || 'Chef');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setChefName(displayName || 'Chef');
      setError(null);
      void fetchOpenKitchens();
    }
  }, [open, displayName, fetchOpenKitchens]);

  if (!open) return null;

  const handleJoin = async (shopId: string) => {
    const clean = chefName.trim();
    if (clean.length < 2) {
      setError('Enter a chef name (2+ characters).');
      return;
    }
    setError(null);
    setBusyId(shopId);
    const uid = await initSession();
    if (!uid) {
      setBusyId(null);
      setError('Could not start session. Try again.');
      return;
    }
    setProfile(clean, avatarVariant);
    const { error: joinErr } = await supabase.rpc('join_open_kitchen', {
      p_shop_id: shopId,
      p_display_name: clean,
      p_avatar_variant: avatarVariant,
    });
    setBusyId(null);
    if (joinErr) {
      setError(joinErr.message);
      return;
    }
    onJoined(shopId);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Open Kitchens" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#1F6E6C]">
          <Globe className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Co-op Matchmaking</span>
        </div>
        <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
          Join an Open Kitchen
        </h2>
        <p className="mt-0.5 text-xs text-[#6B4A34]">
          Public kitchens whose Head Chef invited solo players to help cook (+25% Co-op Tip Bonus!).
        </p>

        <div className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={chefName}
            maxLength={24}
            onChange={(e) => setChefName(e.target.value)}
            placeholder="Your chef name"
            className="flex-1 rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-2 text-xs font-bold text-[#2B1B12] outline-none focus:border-[#1F6E6C]"
          />
          <button
            type="button"
            onClick={() => void fetchOpenKitchens()}
            aria-label="Refresh open kitchens"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C59643]/50 bg-[#FFF9ED] text-[#6B4A34] hover:bg-[#F3E2C4]"
          >
            <RefreshCw className={`h-4 w-4 ${openLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <div className="mt-2 rounded-xl border border-[#C75D3B] bg-[#FFF4EE] px-3 py-2 text-xs font-semibold text-[#9F3E22]">
            {error}
          </div>
        )}

        <div className="mt-3 space-y-2 overflow-y-auto pr-1">
          {openLoading && openKitchens.length === 0 && (
            <div className="rounded-xl border border-[#C59643]/30 bg-[#FFF9ED] py-8 text-center text-xs font-semibold text-[#6B4A34]">
              Looking for steaming kitchens…
            </div>
          )}

          {!openLoading && openKitchens.length === 0 && (
            <div className="rounded-xl border border-dashed border-[#C59643]/60 bg-[#FFF9ED]/80 py-8 text-center">
              <p className="font-[var(--font-display)] text-base font-bold text-[#4E2F1E]">
                No open kitchens right now
              </p>
              <p className="mt-1 text-xs text-[#7A563B]">
                Create your own shop and flip <strong>Open Kitchen ON</strong> in Crew settings to welcome chefs!
              </p>
            </div>
          )}

          {openKitchens.map((k) => {
            const emblem = EMBLEM_META[k.emblem]?.emoji ?? '🍲';
            const tierName = TIER_INFO[k.tier]?.badge ?? `T${k.tier}`;
            return (
              <div
                key={k.shop_id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#C59643]/45 bg-[#FFFBF2] px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C59643]/45 bg-[#F6E9D2] text-xl">
                    {emblem}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-[var(--font-display)] text-sm font-bold text-[#2B1B12]">{k.name}</span>
                      <span className="rounded bg-[#1F6E6C]/15 px-1.5 py-0.5 text-[10px] font-extrabold text-[#144D4C]">{tierName}</span>
                      {k.active_rush && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#C75D3B] px-1.5 py-0.5 text-[9px] font-black text-[#FBF3E4]">
                          <Flame className="h-2.5 w-2.5" /> RUSH
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px] font-semibold text-[#6B4A34]">
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="h-3 w-3" /> {k.online_count} online · {k.member_count} crew
                      </span>
                      <span>{k.plates_served} plates</span>
                    </div>
                  </div>
                </div>
                <BrassButton
                  size="sm"
                  variant="teal"
                  disabled={busyId === k.shop_id}
                  onClick={() => void handleJoin(k.shop_id)}
                >
                  {busyId === k.shop_id ? 'Joining…' : 'Join & Help'}
                </BrassButton>
              </div>
            );
          })}
        </div>
      </ParchmentCard>
    </div>
  );
}
