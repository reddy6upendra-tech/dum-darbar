import { useState } from 'react';
import { X, ArrowUpCircle, Sparkles, Bot } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { CHOTU_UPGRADES, computeUpgradeCost, formatRupees, MAX_TIER, SECTOR_INFO, TIER_INFO } from '../../lib/constants';
import type { SectorKey } from '../../lib/types';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

const SECTORS: SectorKey[] = ['kitchen', 'pantry', 'dining', 'delivery', 'farm'];

// Map every upgrade item to our cohesive hand-painted studio sprites!
const EQUIPMENT_IMAGE: Record<string, string> = {
  bhatti_heat: '/assets/sprites/station_bhatti_handi.webp',
  handi_slots: '/assets/sprites/station_bhatti_handi.webp',
  spice_grinder: '/assets/sprites/prop_pantry_rack.webp',
  auto_parda: '/assets/sprites/shop_tier1_cart.webp',
  pantry_rack: '/assets/sprites/prop_pantry_rack.webp',
  cold_chiller: '/assets/sprites/station_chai_samovar.webp',
  broker_deal: '/assets/sprites/shop_tier3_courtyard.webp',
  dining_tables: '/assets/sprites/prop_dining_table.webp',
  fanoos_lights: '/assets/sprites/shop_tier5_palace.webp',
  chai_samovar: '/assets/sprites/station_chai_samovar.webp',
  dabba_counter: '/assets/sprites/station_scooter_bay.webp',
  scooter_fleet: '/assets/sprites/station_scooter_bay.webp',
  farm_planters: '/assets/sprites/prop_farm_bed.webp',
  irrigation: '/assets/sprites/prop_bougainvillea_tree.webp',
};

function tierSprite(tier: number): string {
  if (tier >= 5) return '/assets/sprites/shop_tier5_palace.webp';
  if (tier >= 3) return '/assets/sprites/shop_tier3_courtyard.webp';
  return '/assets/sprites/shop_tier1_cart.webp';
}

export function UpgradesPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, equipment, catalogEquipment, upgradeEquipment, upgradeSmartChotu } = useShopStore();
  const [sector, setSector] = useState<SectorKey>('kitchen');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  if (!open || !shop) return null;

  const tierInfo = TIER_INFO[shop.tier] ?? TIER_INFO[1];
  const nextTierInfo = shop.tier < MAX_TIER ? TIER_INFO[shop.tier + 1] : null;
  const items = catalogEquipment.filter((e) => e.sector_key === sector);
  const chotuLvl = shop.chotu_perm_level ?? 0;
  const nextChotu = CHOTU_UPGRADES.find((c) => c.level === chotuLvl + 1);

  return (
    <div role="dialog" aria-modal="true" aria-label="Shop Upgrades" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-3 backdrop-blur-sm sm:p-4">
      <ParchmentCard className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto p-4 sm:p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#B4690E]">
          <ArrowUpCircle className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Shared Treasury Upgrades</span>
        </div>

        {/* Shop Visual Evolution Header with Real Sprite */}
        <div className="mt-2 flex flex-wrap items-center gap-3 rounded-2xl border border-[#C59643]/60 bg-[#FFF8EA] p-3 pr-10">
          <img
            src={tierSprite(shop.tier)}
            alt={tierInfo.name}
            className="h-16 w-16 shrink-0 rounded-xl border border-[#C59643]/50 bg-[#F6E9D2] object-contain p-1 shadow-sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-[#2B1B12] sm:text-xl">
                {tierInfo.badge} · {tierInfo.name}
              </h2>
              <span className="rounded-xl bg-[#2B1B12] px-3 py-1 text-xs font-extrabold tabular-nums text-[#FFE27A] sm:text-sm">
                {formatRupees(shop.rupees)}
              </span>
            </div>
            {nextTierInfo && (
              <p className="mt-1 text-[11px] text-[#5B3D28]">
                <Sparkles className="mr-1 inline h-3 w-3 text-[#D98218]" />
                Next at <strong>{nextTierInfo.minXp} XP</strong> ({shop.heritage_xp} now):{' '}
                <strong>{nextTierInfo.name}</strong>
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {SECTORS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSector(s)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                sector === s
                  ? 'border-[#8E5610] bg-gradient-to-b from-[#F6BC46] to-[#E08D1E] text-[#2B1B12]'
                  : 'border-[#C59643]/45 bg-[#FFF9ED] text-[#5B3D28] hover:bg-[#F3E2C4]'
              }`}
            >
              {SECTOR_INFO[s].short}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-2.5">
          {items.map((cat) => {
            const currentLvl = equipment.find((e) => e.equipment_key === cat.key)?.level ?? 1;
            const maxed = currentLvl >= cat.max_level;
            const cost = computeUpgradeCost(cat.base_cost, Number(cat.cost_multiplier), currentLvl);
            const affordable = shop.rupees >= cost;
            const img = EQUIPMENT_IMAGE[cat.key] ?? '/assets/sprites/station_bhatti_handi.webp';

            return (
              <div
                key={cat.key}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#C59643]/55 bg-[#FFFBF2] p-3 sm:flex-nowrap"
              >
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#C59643]/55 bg-gradient-to-br from-[#FBF3E4] to-[#EED9B5] p-1.5 shadow-inner">
                  <img
                    src={img}
                    alt={cat.name}
                    className="h-full w-full object-contain drop-shadow-sm"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-[var(--font-display)] text-sm font-bold text-[#2B1B12] sm:text-base">
                      {cat.name}
                    </span>
                    <span className="rounded-md bg-[#225A45]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#1B4A38]">
                      Lv.{currentLvl}/{cat.max_level}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6B4A34]">{cat.description}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="rounded bg-[#1F6E6C]/12 px-2 py-0.5 text-[#144D4C]">{cat.effect_label}</span>
                    <span className="rounded bg-[#E89B25]/20 px-2 py-0.5 text-[#8E5610]">+{cat.heritage_per_level} XP</span>
                  </div>
                </div>

                <BrassButton
                  size="sm"
                  variant={maxed ? 'ghost' : affordable ? 'saffron' : 'wood'}
                  disabled={maxed || !affordable || busyKey === cat.key}
                  onClick={async () => {
                    setBusyKey(cat.key);
                    await upgradeEquipment(cat.key);
                    setBusyKey(null);
                  }}
                >
                  {maxed ? 'MAX' : `Upgrade · ${formatRupees(cost)}`}
                </BrassButton>
              </div>
            );
          })}

          {sector === 'kitchen' && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#1F6E6C]/45 bg-[#1F6E6C]/8 p-3 sm:flex-nowrap">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1F6E6C] text-[#FBF3E4] shadow">
                  <Bot className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-[var(--font-display)] text-sm font-bold text-[#2B1B12]">
                      Smart Chotu (Permanent Apprentice)
                    </span>
                    <span className="rounded-md bg-[#225A45]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#1B4A38]">
                      Lv.{chotuLvl}/3
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#3B5958]">
                    {nextChotu ? nextChotu.perk : 'Maxed! Auto-seals waiting handis & fans coals continuously.'}
                  </p>
                </div>
              </div>
              <BrassButton
                size="sm"
                variant={nextChotu && shop.rupees >= nextChotu.cost ? 'teal' : 'ghost'}
                disabled={!nextChotu || shop.rupees < nextChotu.cost || busyKey === 'smart_chotu'}
                onClick={async () => {
                  setBusyKey('smart_chotu');
                  await upgradeSmartChotu();
                  setBusyKey(null);
                }}
              >
                {nextChotu ? `Lv.${nextChotu.level} · ${formatRupees(nextChotu.cost)}` : 'MAX'}
              </BrassButton>
            </div>
          )}
        </div>
      </ParchmentCard>
    </div>
  );
}
