import { useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { EMBLEM_META } from '../../lib/constants';
import type { ShopEmblem } from '../../lib/types';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

const EMBLEMS = Object.keys(EMBLEM_META) as ShopEmblem[];

export function ClaimShopModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, claimQuickStartShop } = useShopStore();
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('Fresh Kacchi Dum, Sealed with Love');
  const [emblem, setEmblem] = useState<ShopEmblem>('handi');
  const [passkey, setPasskey] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open || !shop) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) return;
    setBusy(true);
    const ok = await claimQuickStartShop(name, tagline, emblem, passkey);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Save your biryani shop" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative w-full max-w-md p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5 text-[#B4690E]">
          <Sparkles className="h-4 w-4" />
          <span className="text-[11px] font-extrabold uppercase tracking-wider">Shandaar First Plate!</span>
        </div>
        <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
          Claim Your Kitchen
        </h2>
        <p className="mt-1 text-xs text-[#6B4A34]">
          Give your biryani house a name to appear on the Charminar Royal Leaderboard and optionally set a secret passkey to invite friends.
        </p>

        <form onSubmit={handleSave} className="mt-4 space-y-3">
          <div>
            <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">Shop Name</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={36}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Charminar Dum House"
              className="mt-1 w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-2 text-sm font-bold text-[#2B1B12] outline-none focus:border-[#1F6E6C]"
            />
          </div>

          <div>
            <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">Tagline</label>
            <input
              type="text"
              maxLength={72}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-1.5 text-xs text-[#2B1B12] outline-none"
            />
          </div>

          <div>
            <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">Emblem</label>
            <div className="mt-1 grid grid-cols-6 gap-1.5">
              {EMBLEMS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setEmblem(key)}
                  className={`flex h-10 items-center justify-center rounded-xl border text-lg transition ${
                    emblem === key ? 'border-[#8E5610] bg-[#F6BC46]/35' : 'border-[#C59643]/40 bg-[#FFF9ED]'
                  }`}
                >
                  {EMBLEM_META[key].emoji}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[10px] font-extrabold uppercase tracking-wide text-[#5B3D28]">
              Friend Passkey (Optional — 4+ chars)
            </label>
            <input
              type="password"
              value={passkey}
              onChange={(e) => setPasskey(e.target.value)}
              placeholder="Set now or later in Crew settings"
              className="mt-1 w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-2 font-[var(--font-mono)] text-xs outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <BrassButton type="button" variant="ghost" onClick={onClose}>
              Later
            </BrassButton>
            <BrassButton type="submit" variant="saffron" disabled={busy || name.trim().length < 3}>
              {busy ? 'Saving…' : 'Save & Enter Leaderboard'}
            </BrassButton>
          </div>
        </form>
      </ParchmentCard>
    </div>
  );
}
