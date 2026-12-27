import { X, ShoppingBasket } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { formatRupees, INGREDIENT_EMOJI } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

export function PantryMarketModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, equipment, inventory, catalogIngredients, buyInventory, restockLowItems } = useShopStore();
  if (!open || !shop) return null;

  const invMap = new Map(inventory.map((i) => [i.item_key, i]));
  const brokerLvl = equipment.find((e) => e.equipment_key === 'broker_deal')?.level ?? 1;
  const discountMult = Math.pow(0.93, Math.max(0, brokerLvl - 1));
  const lowCount = catalogIngredients.filter(
    (ing) => ing.unlock_tier <= shop.tier && Math.floor(invMap.get(ing.key)?.qty ?? 0) < 4
  ).length;

  return (
    <div role="dialog" aria-modal="true" aria-label="Spice and Pantry Depot" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden p-0">
        <div className="sticky top-0 z-10 border-b border-[#C59643]/35 bg-[#FBF3E4]/95 px-5 pb-3 pt-4 backdrop-blur-sm">
          <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2 text-[#1F6E6C]">
            <ShoppingBasket className="h-5 w-5" />
            <span className="text-xs font-extrabold uppercase tracking-wider">Begum Bazaar Wholesale</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pr-8">
            <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">Spice & Pantry Depot</h2>
            <div className="flex items-center gap-2">
              {lowCount > 0 && (
                <BrassButton size="sm" variant="saffron" onClick={() => void restockLowItems(4)}>
                  Restock Low ({lowCount})
                </BrassButton>
              )}
              <span className="rounded-xl bg-[#2B1B12] px-3 py-1 text-sm font-extrabold tabular-nums text-[#FFE27A]">
                {formatRupees(shop.rupees)}
              </span>
            </div>
          </div>
          {brokerLvl > 1 && (
            <p className="mt-1 text-xs font-bold text-[#225A45]">
              Active Broker Discount: -{Math.round((1 - discountMult) * 100)}% wholesale savings!
            </p>
          )}
        </div>

        <div className="grid gap-2.5 overflow-y-auto p-5 pt-4 sm:grid-cols-2">
          {catalogIngredients.map((ing) => {
            const stock = invMap.get(ing.key);
            const qty = Math.floor(stock?.qty ?? 0);
            const cap = stock?.capacity ?? 40;
            const pct = Math.min(100, (qty / cap) * 100);
            const packCost = Math.max(10, Math.round(ing.unit_price * ing.bulk_qty * discountMult));
            const low = qty < 5;

            return (
              <div
                key={ing.key}
                className={`rounded-xl border p-3 ${
                  low ? 'border-[#C75D3B]/60 bg-[#FFF4EE]' : 'border-[#C59643]/45 bg-[#FFFBF2]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{INGREDIENT_EMOJI[ing.key] ?? '🫙'}</span>
                    <div>
                      <div className="text-xs font-extrabold text-[#2B1B12]">{ing.name}</div>
                      <div className="text-[10px] font-semibold text-[#6B4A34] tabular-nums">
                        {qty} / {cap} in vault {low ? '· LOW!' : ''}
                      </div>
                    </div>
                  </div>
                  <BrassButton
                    size="sm"
                    variant="teal"
                    disabled={shop.rupees < packCost || qty >= cap}
                    onClick={() => void buyInventory(ing.key, 1)}
                  >
                    +{ing.bulk_qty} · {formatRupees(packCost)}
                  </BrassButton>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#4E2F1E]/15">
                  <div
                    className={`h-full rounded-full ${low ? 'bg-[#C75D3B]' : 'bg-[#225A45]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </ParchmentCard>
    </div>
  );
}
