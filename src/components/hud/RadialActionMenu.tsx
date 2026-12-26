import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Sparkles, X, Droplets } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { formatDuration, formatRupees, RECIPE_EMOJI } from '../../lib/constants';

export interface RadialTarget {
  kind: 'handi' | 'farm';
  slot: number;
  screenX: number;
  screenY: number;
}

interface RadialActionMenuProps {
  target: RadialTarget | null;
  onClose: () => void;
  onOpenFullModal: (kind: 'handi' | 'farm', slot: number) => void;
}

export function RadialActionMenu({ target, onClose, onOpenFullModal }: RadialActionMenuProps) {
  const {
    shop,
    jobs,
    plots,
    inventory,
    catalogRecipes,
    festival,
    startCooking,
    clearStation,
    sealHandi,
    fanCoals,
    addSaffron,
    waterCrop,
    harvestCrop,
  } = useShopStore();
  const [now, setNow] = useState(Date.now());
  const [sealTaps, setSealTaps] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 400);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    setSealTaps(0);
  }, [target?.slot, target?.kind]);

  if (!target || !shop) return null;

  const left = Math.min(window.innerWidth - 150, Math.max(150, target.screenX));
  const top = Math.min(window.innerHeight - 150, Math.max(110, target.screenY - 26));

  const invMap = new Map(inventory.map((i) => [i.item_key, i.qty]));
  const saffronQty = invMap.get('saffron') ?? 0;

  // Handi / Chai / Dessert radial
  const job = target.kind === 'handi' ? jobs.find((j) => j.station_slot === target.slot) : undefined;
  const isChai = target.slot === 6;
  const isDessert = target.slot === 7;
  const recipes = catalogRecipes.filter((r) => {
    if (r.unlock_tier > shop.tier) return false;
    if (r.festival_only && festival?.bonus_recipe_key !== r.key) return false;
    return isChai ? r.station_type === 'chai' : isDessert ? r.station_type === 'dessert' : r.station_type === 'handi';
  });

  // Farm plot radial
  const plot = target.kind === 'farm' ? plots.find((p) => p.plot_index === target.slot) : undefined;
  const plotSecs = plot?.completes_at ? Math.max(0, (new Date(plot.completes_at).getTime() - now) / 1000) : 0;
  const plotReady = Boolean(plot?.crop_key) && plotSecs <= 0;

  const secsLeft = job?.completes_at ? Math.max(0, (new Date(job.completes_at).getTime() - now) / 1000) : 0;
  const effectivelyReady = job && (job.stage === 'ready' || (job.stage === 'dum' && secsLeft <= 0));

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-30" onClick={onClose}>
        <motion.div
          key={`${target.kind}-${target.slot}`}
          initial={{ opacity: 0, scale: 0.72 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.72 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          style={{ left, top }}
          onClick={(e) => e.stopPropagation()}
          className="parchment-surface brass-frame fixed -translate-x-1/2 -translate-y-1/2 rounded-3xl p-3 shadow-[0_18px_46px_rgba(20,10,4,0.55)]"
        >
          <button
            type="button"
            aria-label="Close action ring"
            onClick={onClose}
            className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#C59643] bg-[#2B1B12] text-[#F6BC46] shadow-lg"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          {target.kind === 'farm' ? (
            <div className="flex min-w-[180px] flex-col items-center gap-2 text-center">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#225A45]">
                Plot #{target.slot + 1}
              </div>
              {!plot?.crop_key ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFullModal('farm', target.slot);
                  }}
                  className="rounded-2xl bg-gradient-to-b from-[#2E7559] to-[#1B4A38] px-4 py-2 text-xs font-bold text-[#FBF3E4] shadow"
                >
                  🪴 Plant Herbs
                </button>
              ) : plotReady ? (
                <button
                  type="button"
                  onClick={async () => {
                    await harvestCrop(target.slot);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#2E7559] to-[#1B4A38] px-4 py-2 text-xs font-bold text-[#FBF3E4] shadow"
                >
                  <Sparkles className="h-4 w-4 text-[#FFE27A]" /> Harvest!
                </button>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <span className="text-sm font-black tabular-nums text-[#1F6E6C]">{formatDuration(plotSecs)}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await waterCrop(target.slot);
                    }}
                    className="flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#2A8A87] to-[#175755] px-4 py-2 text-xs font-bold text-[#FBF3E4] shadow"
                  >
                    <Droplets className="h-4 w-4" /> Water (-25%)
                  </button>
                </div>
              )}
            </div>
          ) : !job || job.stage === 'burnt' ? (
            <div className="flex flex-col items-center gap-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#8E5610]">
                {isChai ? 'Irani Samovar' : isDessert ? 'Royal Sweet' : `Bhatti #${target.slot + 1}`}
              </div>
              <div className="flex gap-2">
                {recipes.slice(0, 4).map((r) => {
                  const canAfford = Object.entries(r.ingredients).every(([k, req]) => (invMap.get(k) ?? 0) >= req);
                  return (
                    <button
                      key={r.key}
                      type="button"
                      disabled={!canAfford || busy}
                      onClick={async () => {
                        setBusy(true);
                        const ok = await startCooking(target.slot, r.key);
                        setBusy(false);
                        if (ok && r.station_type !== 'handi') onClose();
                      }}
                      className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 border-[#C59643]/70 bg-[#FFFBF2] text-center transition hover:scale-105 hover:border-[#C75D3B] disabled:opacity-45"
                    >
                      <span className="text-xl">{RECIPE_EMOJI[r.key] ?? '🍲'}</span>
                      <span className="mt-0.5 line-clamp-1 px-0.5 text-[9px] font-extrabold text-[#2B1B12]">
                        {r.short_name.split(' ')[0]}
                      </span>
                      <span className="text-[8px] font-bold text-[#8E5610]">{formatRupees(r.base_price)}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullModal('handi', target.slot);
                }}
                className="text-[10px] font-bold text-[#1F6E6C] underline"
              >
                All recipes & ingredients
              </button>
            </div>
          ) : job.stage === 'seal_needed' ? (
            <div className="flex min-w-[200px] flex-col items-center gap-2 text-center">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#9F3E22]">
                Pinch Parda Seal ({sealTaps}/3)
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const next = sealTaps + 1;
                  setSealTaps(next);
                  if (next >= 3) {
                    setBusy(true);
                    await sealHandi(job.id, target.slot);
                    setBusy(false);
                    setSealTaps(0);
                  }
                }}
                className="relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-dashed border-[#E89B25] bg-gradient-to-br from-[#D98348] to-[#9E4E1F] text-3xl shadow-xl transition active:scale-90"
              >
                <svg className="pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)] -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,244,214,0.28)" strokeWidth="7" />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="#F4DDB0"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={`${(sealTaps / 3) * 276} 276`}
                    className="transition-all duration-150"
                  />
                </svg>
                🫓
              </button>
              {!job.saffron_boosted && saffronQty > 0 && (
                <button
                  type="button"
                  onClick={() => void addSaffron(job.id)}
                  className="flex items-center gap-1 rounded-xl bg-[#1F6E6C] px-3 py-1 text-[10px] font-bold text-[#FBF3E4]"
                >
                  <Sparkles className="h-3 w-3" /> +Kesar ({saffronQty})
                </button>
              )}
            </div>
          ) : effectivelyReady ? (
            <div className="flex min-w-[210px] flex-col items-center gap-1.5 text-center">
              <div className="text-2xl">{RECIPE_EMOJI[job.recipe_key] ?? '🍲'}</div>
              <div className="font-[var(--font-display)] text-base font-extrabold text-[#1B4A38]">
                {job.portions_left} {catalogRecipes.find((r) => r.key === job.recipe_key)?.short_name ?? 'Ready'}
              </div>
              {job.last_touched_name && (
                <span className="rounded-full bg-[#E89B25]/25 px-2 py-0.5 text-[10px] font-bold text-[#8E5610]">
                  By {job.last_touched_name} · Relay Bonus!
                </span>
              )}
              <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await startCooking(target.slot, job.recipe_key);
                    setBusy(false);
                  }}
                  className="rounded-xl bg-[#E89B25] px-3 py-1.5 text-[11px] font-extrabold text-[#2B1B12] shadow"
                >
                  + Brew More
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await clearStation(target.slot);
                    onClose();
                  }}
                  className="rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-2.5 py-1.5 text-[11px] font-bold text-[#7A563B]"
                >
                  Clear
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-[10px] font-bold text-[#1F6E6C] underline"
              >
                Tap a Guest to Serve
              </button>
            </div>
          ) : (
            <div className="flex min-w-[196px] flex-col items-center gap-2 text-center">
              <div className="text-lg font-black tabular-nums text-[#2B1B12]">{formatDuration(secsLeft)}</div>
              {job.last_touched_name && (
                <span className="text-[10px] font-bold text-[#7A563B]">
                  {job.last_touched_name} on fire · {(job.relay_count ?? 0) > 0 ? `Relay ×${job.relay_count}!` : 'Help fan!'}
                </span>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await fanCoals(job.id, target.slot);
                    setBusy(false);
                  }}
                  className="flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#DC6D48] to-[#B04927] px-4 py-2 text-xs font-extrabold text-[#FBF3E4] shadow active:scale-95"
                >
                  <Flame className="h-4 w-4 text-[#FFE27A]" /> Fan!
                </button>
                {!job.saffron_boosted && saffronQty > 0 && (
                  <button
                    type="button"
                    onClick={() => void addSaffron(job.id)}
                    className="flex items-center gap-1 rounded-2xl bg-[#1F6E6C] px-3 py-2 text-xs font-bold text-[#FBF3E4] shadow"
                    title="Add Kashmiri Kesar (+0.45★)"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
