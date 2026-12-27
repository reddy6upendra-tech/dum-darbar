import { useEffect, useState } from 'react';
import { X, Sprout, Droplets, Sparkles } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { formatDuration, formatRupees, INGREDIENT_EMOJI } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

export function FarmPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, equipment, plots, catalogCrops, plantCrop, waterCrop, harvestCrop, harvestAllCrops } = useShopStore();
  const [now, setNow] = useState(Date.now());
  const [selectedPlot, setSelectedPlot] = useState<number>(1);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const planterLvl = equipment.find((e) => e.equipment_key === 'farm_planters')?.level ?? 1;
    const maxPlots = Math.min(6, 2 + planterLvl);
    const firstEmpty = Array.from({ length: maxPlots }, (_, i) => i).find(
      (i) => !plots.find((p) => p.plot_index === i)?.crop_key
    );
    if (firstEmpty !== undefined) setSelectedPlot(firstEmpty);
  }, [open, plots, equipment]);

  if (!open || !shop) return null;

  const planterLvl = equipment.find((e) => e.equipment_key === 'farm_planters')?.level ?? 1;
  const maxPlots = Math.min(6, 2 + planterLvl);
  const readyPlotCount = plots.filter(
    (p) => p.plot_index < maxPlots && p.crop_key && p.completes_at && new Date(p.completes_at).getTime() <= now
  ).length;

  return (
    <div role="dialog" aria-modal="true" aria-label="Deccan Herb Terrace" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#225A45]">
          <Sprout className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Deccan Rooftop Terrace</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
          <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
            Herb & Spice Planters
          </h2>
          {readyPlotCount >= 1 && (
            <BrassButton size="sm" variant="emerald" onClick={() => void harvestAllCrops()}>
              <Sparkles className="h-3.5 w-3.5" /> Harvest All ({readyPlotCount})
            </BrassButton>
          )}
        </div>
        <p className="mt-1 text-xs text-[#6B4A34]">
          Grow fresh Pudina, Mirchi, Onions & Kesar even while offline. Friends can water to boost speed by 25%!
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, idx) => {
            const plot = plots.find((p) => p.plot_index === idx);
            const unlocked = idx < maxPlots;
            const hasCrop = Boolean(plot?.crop_key);
            const secsLeft = plot?.completes_at ? Math.max(0, (new Date(plot.completes_at).getTime() - now) / 1000) : 0;
            const ready = hasCrop && secsLeft <= 0;
            const crop = catalogCrops.find((c) => c.key === plot?.crop_key);

            return (
              <div
                key={idx}
                role={unlocked && !hasCrop ? 'button' : undefined}
                tabIndex={unlocked && !hasCrop ? 0 : undefined}
                onClick={() => unlocked && !hasCrop && setSelectedPlot(idx)}
                onKeyDown={(e) => {
                  if (unlocked && !hasCrop && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setSelectedPlot(idx);
                  }
                }}
                className={`rounded-2xl border-2 p-3 text-center transition ${
                  !unlocked
                    ? 'border-[#C59643]/25 bg-[#E8DAC2]/60 opacity-60'
                    : ready
                    ? 'border-[#2E7559] bg-[#E6F4EC]'
                    : selectedPlot === idx && !hasCrop
                    ? 'border-[#E89B25] bg-[#FFF8EA]'
                    : 'border-[#C59643]/50 bg-[#FFFBF2]'
                }`}
              >
                <div className="text-[10px] font-bold uppercase text-[#6B4A34]">Plot #{idx + 1}</div>
                <div className="my-2 text-3xl">
                  {!unlocked ? '🔒' : !hasCrop ? '🪴' : INGREDIENT_EMOJI[crop?.ingredient_key ?? 'mint'] ?? '🌿'}
                </div>
                {!unlocked ? (
                  <div className="text-[10px] font-semibold text-[#7A563B]">Upgrade Farm</div>
                ) : !hasCrop ? (
                  <div className="text-[11px] font-bold text-[#8E5610]">Choose Seed ↓</div>
                ) : ready ? (
                  <BrassButton size="sm" variant="emerald" className="w-full" onClick={() => void harvestCrop(idx)}>
                    <Sparkles className="h-3 w-3" /> Harvest!
                  </BrassButton>
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-xs font-extrabold tabular-nums text-[#1F6E6C]">{formatDuration(secsLeft)}</div>
                    <BrassButton size="sm" variant="teal" className="w-full" onClick={() => void waterCrop(idx)}>
                      <Droplets className="h-3 w-3" /> Water
                    </BrassButton>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-5 border-t border-[#C59643]/40 pt-4">
          <div className="text-xs font-extrabold uppercase tracking-wide text-[#5B3D28]">
            Plant on Plot #{selectedPlot + 1}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {catalogCrops.map((crop) => {
              const locked = crop.unlock_tier > shop.tier;
              return (
                <button
                  key={crop.key}
                  type="button"
                  disabled={locked}
                  onClick={() => void plantCrop(selectedPlot, crop.key)}
                  className="flex items-center justify-between rounded-xl border border-[#C59643]/55 bg-[#FFFBF2] px-3 py-2 text-left transition hover:border-[#225A45] disabled:opacity-50"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{INGREDIENT_EMOJI[crop.ingredient_key] ?? '🌿'}</span>
                    <div>
                      <div className="text-xs font-bold text-[#2B1B12]">{crop.name}</div>
                      <div className="text-[10px] text-[#6B4A34]">
                        {formatDuration(crop.grow_seconds)} · +{crop.yield_qty}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-extrabold text-[#1B4A38]">
                    {locked ? `T${crop.unlock_tier}` : crop.plant_cost === 0 ? 'Free' : formatRupees(crop.plant_cost)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </ParchmentCard>
    </div>
  );
}
