import { useState } from 'react';
import { X, Palette } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { DECOR_PRESETS } from '../../lib/constants';
import type { ShopDecor } from '../../lib/types';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

export function DecorModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, updateShopDecor } = useShopStore();
  const initial: ShopDecor = shop?.decor ?? { awning: 'saffron', lantern: 'gold', rug: 'royal_teal' };
  const [decor, setDecor] = useState<ShopDecor>(initial);
  const [busy, setBusy] = useState(false);

  if (!open || !shop) return null;

  const handleSave = async () => {
    setBusy(true);
    const ok = await updateShopDecor(decor);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Courtyard Decor" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative w-full max-w-md p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#B4690E]">
          <Palette className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Customize Courtyard</span>
        </div>
        <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">Shop Decor</h2>
        <p className="mt-0.5 text-xs text-[#6B4A34]">Changes update live for your whole crew on the courtyard canvas.</p>

        <div className="mt-4 space-y-4">
          {(['awning', 'lantern', 'rug'] as const).map((slot) => (
            <div key={slot}>
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#5B3D28]">
                {slot === 'awning' ? 'Building Tint & Awning' : slot === 'lantern' ? 'Fanoos Lantern Glow' : 'Courtyard Border Rug'}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {DECOR_PRESETS[slot].map((p) => {
                  const active = decor[slot] === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setDecor((d) => ({ ...d, [slot]: p.key }))}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active ? 'border-[#2B1B12] bg-[#FFF8EA] ring-2 ring-[#E89B25]' : 'border-[#C59643]/45 bg-[#FFFBF2]'
                      }`}
                    >
                      <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ backgroundColor: p.hex }} />
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <BrassButton variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </BrassButton>
          <BrassButton variant="saffron" size="sm" disabled={busy} onClick={() => void handleSave()}>
            {busy ? 'Applying…' : 'Apply Theme'}
          </BrassButton>
        </div>
      </ParchmentCard>
    </div>
  );
}
