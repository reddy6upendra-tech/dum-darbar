import { X, ScrollText } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { formatRupees } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';

export function LedgerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, ledger } = useShopStore();
  if (!open || !shop) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Treasury Ledger" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#8E6522]">
          <ScrollText className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Shared Treasury Bahi-Khata</span>
        </div>
        <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
          {formatRupees(shop.rupees)} Balance
        </h2>
        <p className="text-xs text-[#6B4A34]">
          Lifetime revenue: {formatRupees(shop.total_revenue)} · {shop.plates_served} plates served
        </p>

        <div className="mt-4 space-y-2">
          {ledger.map((item) => {
            const positive = item.amount_rupees > 0;
            const negative = item.amount_rupees < 0;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#C59643]/40 bg-[#FFFBF2] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-[#2B1B12]">
                    {item.description.replace('(dine_in)', '(Dine-in)').replace('(takeaway)', '(Takeaway)').replace('(catering)', '(Catering)').replace('(vip)', '(VIP)').replace('(critic)', '(Critic)')}
                  </div>
                  <div className="text-[10px] text-[#7A563B]">{item.actor_name}</div>
                </div>
                <span
                  className={`shrink-0 font-extrabold tabular-nums ${
                    positive ? 'text-[#225A45]' : negative ? 'text-[#B04927]' : 'text-[#6B4A34]'
                  }`}
                >
                  {positive ? `+${formatRupees(item.amount_rupees)}` : negative ? `-${formatRupees(Math.abs(item.amount_rupees))}` : '•'}
                </span>
              </div>
            );
          })}
        </div>
      </ParchmentCard>
    </div>
  );
}
