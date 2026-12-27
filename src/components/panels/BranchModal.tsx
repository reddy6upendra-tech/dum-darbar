import { useEffect, useState } from 'react';
import { X, Crown, Building2, Copy, Check, ArrowRight, UserCheck, MessageCircle } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { useAuthStore } from '../../state/useAuthStore';
import { supabase, extractEdgeError } from '../../lib/supabase';
import { BRANCH_SLOTS, EMBLEM_META, formatRupees, TIER_INFO } from '../../lib/constants';
import type { BranchSummary, ShopEmblem, ShopMember } from '../../lib/types';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

interface BranchModalProps {
  open: boolean;
  slot?: number;
  onClose: () => void;
  onVisitBranch: (branchShopId: string) => void;
}

const EMBLEMS = Object.keys(EMBLEM_META) as ShopEmblem[];

export function BranchModal({ open, slot: initialSlot = 1, onClose, onVisitBranch }: BranchModalProps) {
  const { shop, branches, refreshShopData, refreshBranches, handoverBranch, pushToast } = useShopStore();
  const { userId, displayName, avatarVariant } = useAuthStore();

  const [slot, setSlot] = useState(initialSlot);
  const [name, setName] = useState('');
  const [city, setCity] = useState(BRANCH_SLOTS.find((b) => b.slot === initialSlot)?.defaultCity ?? 'Banjara Hills');
  const [emblem, setEmblem] = useState<ShopEmblem>('crown');
  const [passkey, setPasskey] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [handoverTarget, setHandoverTarget] = useState<BranchSummary | null>(null);
  const [branchCrew, setBranchCrew] = useState<ShopMember[]>([]);
  const [selectedFriend, setSelectedFriend] = useState<string>('');

  useEffect(() => {
    setSlot(initialSlot);
  }, [initialSlot, open]);

  useEffect(() => {
    const def = BRANCH_SLOTS.find((b) => b.slot === slot);
    if (def) setCity(def.defaultCity);
  }, [slot, open]);

  useEffect(() => {
    if (!handoverTarget) return;
    void supabase
      .from('shop_members')
      .select('*')
      .eq('shop_id', handoverTarget.id)
      .then(({ data }) => {
        const list = ((data ?? []) as ShopMember[]).filter((m) => m.player_id !== userId);
        setBranchCrew(list);
        setSelectedFriend(list[0]?.player_id ?? '');
      });
  }, [handoverTarget, userId]);

  if (!open || !shop) return null;

  const isOwner = shop.owner_id === userId;
  const activeRule = BRANCH_SLOTS.find((b) => b.slot === slot) ?? BRANCH_SLOTS[0];
  const existingBranch = branches.find((b) => b.branch_slot === slot);
  const unlocked = shop.tier >= activeRule.minTier;
  const canAfford = shop.rupees >= activeRule.fee;

  const handleOpenBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3 || passkey.trim().length < 4) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('create-shop', {
      body: {
        parentShopId: shop.id,
        branchSlot: slot,
        branchCity: city,
        name: name.trim(),
        tagline: `Sister Kitchen of ${shop.name} · ${city}`,
        emblem,
        passkey: passkey.trim(),
        displayName: displayName || 'Chef',
        avatarVariant,
      },
    });
    setBusy(false);
    if (error || (data as { error?: string })?.error) {
      pushToast((data as { error?: string })?.error ?? (await extractEdgeError(error)), 'terracotta');
      return;
    }
    pushToast(`Opened "${name.trim()}" right beside ${shop.name}! Invite a friend & hand it over!`, 'gold');
    setName('');
    setPasskey('');
    await Promise.all([refreshShopData(), refreshBranches()]);
  };

  const copyInvite = async (b: BranchSummary) => {
    const url = `${window.location.origin}/join/${b.shop_code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(b.id);
      pushToast(`Invite link copied for ${b.name}!`, 'emerald');
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      pushToast(`Code: ${b.shop_code}`, 'info');
    }
  };

  const shareWhatsApp = (b: BranchSummary) => {
    const url = `${window.location.origin}/join/${b.shop_code}`;
    const txt = `Come run my new sister biryani restaurant "${b.name}" (${b.branch_city}) in Dum Darbar! Join here: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Sister Restaurant Empire" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#B4690E]">
          <Crown className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Deccan Empire · Adjacent Plots</span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {BRANCH_SLOTS.map((b) => {
            const exists = branches.some((br) => br.branch_slot === b.slot);
            const active = slot === b.slot;
            return (
              <button
                key={b.slot}
                type="button"
                onClick={() => {
                  setSlot(b.slot);
                  setHandoverTarget(null);
                }}
                className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                  active ? 'border-[#8E5610] bg-[#F6BC46]/45 text-[#2B1B12]' : 'border-[#C59643]/40 bg-[#FFF9ED] text-[#5B3D28]'
                }`}
              >
                {exists ? '✓ ' : shop.tier < b.minTier ? '🔒 ' : '+ '}Plot #{b.slot} · {b.defaultCity}
              </button>
            );
          })}
        </div>

        {!existingBranch ? (
          <>
            <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
              Open Sister Restaurant
            </h2>
            <p className="mt-1 text-xs text-[#6B4A34]">
              Expand right beside <strong>{shop.name}</strong>! Invite a friend and hand over full ownership — your founding shop earns a <strong>+10% bonus royalty</strong> on every plate they sell (minted extra, never taken from them!).
            </p>

            {!unlocked ? (
              <div className="mt-4 rounded-2xl border border-[#C59643]/60 bg-[#FFF8EA] p-4 text-center">
                <div className="text-3xl">🏰</div>
                <p className="mt-1 text-sm font-bold text-[#2B1B12]">
                  Unlocks at Tier {activeRule.minTier} ({TIER_INFO[activeRule.minTier]?.name})
                </p>
                <p className="mt-0.5 text-xs text-[#6B4A34]">
                  Current tier: T{shop.tier}. Keep serving & upgrading to open {activeRule.defaultCity}!
                </p>
              </div>
            ) : !isOwner ? (
              <div className="mt-4 rounded-2xl border border-[#C59643]/60 bg-[#FFF8EA] p-4 text-xs font-semibold text-[#6B4A34]">
                Only the Head Chef of <strong>{shop.name}</strong> can found a new sister restaurant.
              </div>
            ) : (
              <form onSubmit={handleOpenBranch} className="mt-4 space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-[#2B1B12] px-3 py-2 text-xs font-bold text-[#FFE27A]">
                  <span>Founding Fee ({activeRule.defaultCity})</span>
                  <span>{formatRupees(activeRule.fee)}</span>
                </div>

                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">Branch Name</label>
                  <input
                    required
                    minLength={3}
                    maxLength={36}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`e.g. ${shop.name.slice(0, 14)} ${activeRule.defaultCity}`}
                    className="mt-1 w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-2 text-sm font-bold text-[#2B1B12] outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">Neighborhood</label>
                    <input
                      maxLength={32}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-2 text-xs font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">Branch Passkey</label>
                    <input
                      required
                      minLength={4}
                      type="password"
                      value={passkey}
                      onChange={(e) => setPasskey(e.target.value)}
                      placeholder="4+ characters"
                      className="mt-1 w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-2 font-[var(--font-mono)] text-xs outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">Branch Emblem</label>
                  <div className="mt-1 grid grid-cols-6 gap-1.5">
                    {EMBLEMS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setEmblem(key)}
                        className={`flex h-9 items-center justify-center rounded-xl border text-lg ${
                          emblem === key ? 'border-[#8E5610] bg-[#F6BC46]/35' : 'border-[#C59643]/40 bg-[#FFF9ED]'
                        }`}
                      >
                        {EMBLEM_META[key].emoji}
                      </button>
                    ))}
                  </div>
                </div>

                <BrassButton type="submit" variant="saffron" className="w-full" disabled={busy || !canAfford}>
                  <Building2 className="h-4 w-4" />
                  {busy ? 'Building Branch…' : canAfford ? `Open Branch · ${formatRupees(activeRule.fee)}` : `Need ${formatRupees(activeRule.fee)}`}
                </BrassButton>
              </form>
            )}
          </>
        ) : (
          <>
            <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
              {EMBLEM_META[existingBranch.emblem]?.emoji} {existingBranch.name}
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-[#6B4A34]">
              {existingBranch.branch_city} · T{existingBranch.tier} · Owner: <strong>{existingBranch.owner_name}</strong>
              {existingBranch.handover_status === 'handed_over' && (
                <span className="ml-2 rounded bg-[#225A45]/15 px-1.5 py-0.5 text-[10px] font-extrabold text-[#1B4A38]">
                  Handed Over
                </span>
              )}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#C59643]/50 bg-[#FFF8EA] p-3 text-center">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#6B4A34]">Plates</div>
                <div className="text-lg font-extrabold tabular-nums text-[#2B1B12]">{existingBranch.plates_served}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#6B4A34]">Revenue</div>
                <div className="text-lg font-extrabold tabular-nums text-[#2B1B12]">{formatRupees(existingBranch.total_revenue)}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#6B4A34]">Royalty Earned</div>
                <div className="text-lg font-extrabold tabular-nums text-[#225A45]">{formatRupees(existingBranch.royalty_paid_out)}</div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <BrassButton variant="saffron" size="sm" onClick={() => onVisitBranch(existingBranch.id)}>
                Visit Kitchen <ArrowRight className="h-3.5 w-3.5" />
              </BrassButton>
              <BrassButton variant="teal" size="sm" onClick={() => void copyInvite(existingBranch)}>
                {copiedId === existingBranch.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                Invite Link
              </BrassButton>
              <BrassButton variant="emerald" size="sm" onClick={() => shareWhatsApp(existingBranch)}>
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </BrassButton>
            </div>

            {existingBranch.owner_id === userId && (
              <div className="mt-5 border-t border-[#C59643]/40 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-[#5B3D28]">
                    Hand Over to a Friend
                  </span>
                  <button
                    type="button"
                    onClick={() => setHandoverTarget(handoverTarget?.id === existingBranch.id ? null : existingBranch)}
                    className="text-xs font-bold text-[#1F6E6C] underline"
                  >
                    {handoverTarget?.id === existingBranch.id ? 'Hide' : 'Select Friend'}
                  </button>
                </div>

                {handoverTarget?.id === existingBranch.id && (
                  <div className="mt-2 space-y-2 rounded-xl border border-[#C59643]/45 bg-[#FFFBF2] p-3">
                    {branchCrew.length === 0 ? (
                      <p className="text-xs text-[#6B4A34]">
                        Share the branch invite link above first! Once your friend enters <strong>{existingBranch.name}</strong>, pick them here to hand over ownership.
                      </p>
                    ) : (
                      <>
                        <select
                          value={selectedFriend}
                          onChange={(e) => setSelectedFriend(e.target.value)}
                          className="w-full rounded-lg border border-[#C59643] bg-[#FFF8EA] px-2 py-1.5 text-xs font-bold"
                        >
                          {branchCrew.map((m) => (
                            <option key={m.player_id} value={m.player_id}>
                              {m.display_name} ({m.plates_served} served)
                            </option>
                          ))}
                        </select>
                        <BrassButton
                          size="sm"
                          variant="terracotta"
                          className="w-full"
                          disabled={busy || !selectedFriend}
                          onClick={async () => {
                            setBusy(true);
                            const ok = await handoverBranch(existingBranch.id, selectedFriend);
                            setBusy(false);
                            if (ok) {
                              setHandoverTarget(null);
                              onClose();
                            }
                          }}
                        >
                          <UserCheck className="h-3.5 w-3.5" /> Confirm Handover (+10% Parent Royalty)
                        </BrassButton>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </ParchmentCard>
    </div>
  );
}
