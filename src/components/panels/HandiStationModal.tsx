import { useEffect, useState } from 'react';
import { X, Flame, Sparkles, Lock, CheckCircle2, Trash2, Plus } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { formatDuration, formatRupees, INGREDIENT_EMOJI, RECIPE_EMOJI } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

interface HandiStationModalProps {
  slot: number | null;
  onSelectSlot: (slot: number) => void;
  onClose: () => void;
}

export function HandiStationModal({ slot, onSelectSlot, onClose }: HandiStationModalProps) {
  const {
    shop,
    equipment,
    jobs,
    inventory,
    catalogRecipes,
    festival,
    startCooking,
    clearStation,
    sealHandi,
    fanCoals,
    addSaffron,
  } = useShopStore();
  const [now, setNow] = useState(Date.now());
  const [sealProgress, setSealProgress] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    setSealProgress(0);
  }, [slot]);

  if (slot === null || !shop) return null;

  const unlockedHandis = Math.min(6, 1 + (equipment.find((e) => e.equipment_key === 'handi_slots')?.level ?? 1));
  const stationTabs = [
    ...Array.from({ length: unlockedHandis }, (_, i) => ({ slot: i, label: `#${i + 1}` })),
    { slot: 6, label: 'Chai 🫖' },
    { slot: 7, label: 'Sweet 🍮' },
  ];

  const isChai = slot === 6;
  const isDessert = slot === 7;
  const job = jobs.find((j) => j.station_slot === slot);
  const invMap = new Map(inventory.map((i) => [i.item_key, i.qty]));
  const saffronQty = invMap.get('saffron') ?? 0;

  const recipes = catalogRecipes.filter((r) =>
    isChai ? r.station_type === 'chai' : isDessert ? r.station_type === 'dessert' : r.station_type === 'handi'
  );

  const handleSealStep = async () => {
    if (!job || busy) return;
    const next = Math.min(100, sealProgress + 34);
    setSealProgress(next);
    if (next >= 100) {
      setBusy(true);
      await sealHandi(job.id, slot);
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Cooking Station" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-3 backdrop-blur-sm sm:p-4">
      <ParchmentCard className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto p-4 sm:p-5">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Station Switcher Tabs — jump directly between Burners, Chai & Sweet! */}
        <div className="mb-3 flex flex-wrap gap-1.5 pr-9">
          {stationTabs.map((tab) => {
            const tabJob = jobs.find((j) => j.station_slot === tab.slot);
            const active = tab.slot === slot;
            const sym = tabJob ? RECIPE_EMOJI[tabJob.recipe_key] ?? '🍲' : '';
            return (
              <button
                key={tab.slot}
                type="button"
                onClick={() => onSelectSlot(tab.slot)}
                className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'border-[#8E5610] bg-gradient-to-b from-[#F6BC46] to-[#E08D1E] text-[#2B1B12]'
                    : 'border-[#C59643]/45 bg-[#FFFBF2] text-[#5B3D28] hover:bg-[#F3E2C4]'
                }`}
              >
                {tab.label} {sym}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[#B4690E]">
          <Flame className="h-4 w-4" />
          <span className="text-[11px] font-extrabold uppercase tracking-wider">
            {isChai ? 'Irani Chai Samovar' : isDessert ? 'Shahi Dessert Station' : `Bhatti Burner #${slot + 1}`}
          </span>
        </div>

        <h2 className="mt-0.5 font-[var(--font-display)] text-xl font-bold text-[#2B1B12] sm:text-2xl">
          {job
            ? `${RECIPE_EMOJI[job.recipe_key] ?? '🍲'} ${catalogRecipes.find((r) => r.key === job.recipe_key)?.name ?? 'Cooking'}`
            : isChai
            ? 'Brew Silky Irani Chai'
            : isDessert
            ? 'Prepare Royal Sweet'
            : 'Choose a Handi to Layer'}
        </h2>

        {job && job.stage === 'seal_needed' && (
          <div className="mt-4 rounded-2xl border-2 border-[#E89B25] bg-[#FFF8EA] p-4 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-[#9F3E22]">
              Pinch the Wheat-Dough Parda Ring
            </p>
            <div className="mx-auto my-4 flex flex-col items-center">
              <button
                type="button"
                onClick={() => void handleSealStep()}
                className="relative flex h-32 w-32 items-center justify-center rounded-full border-4 border-dashed border-[#D98218] bg-gradient-to-br from-[#D98348] to-[#9E4E1F] text-5xl shadow-xl transition active:scale-95"
              >
                <svg className="pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(244,221,176,0.3)" strokeWidth="8" />
                  <circle
                    cx="60"
                    cy="60"
                    r="54"
                    fill="none"
                    stroke="#F4DDB0"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${(sealProgress / 100) * 339} 339`}
                  />
                </svg>
                {RECIPE_EMOJI[job.recipe_key] ?? '🍲'}
              </button>
              <span className="mt-3 text-xs font-extrabold text-[#6B4A34]">
                {sealProgress === 0 ? 'Tap rim (0/3)' : sealProgress < 68 ? 'Pinching… (1/3)' : 'Almost sealed! (2/3)'}
              </span>
            </div>
            {!job.saffron_boosted && saffronQty >= 1 && (
              <BrassButton size="sm" variant="teal" onClick={() => void addSaffron(job.id)}>
                <Sparkles className="h-3.5 w-3.5" /> Add Kesar Pinch (+0.45★)
              </BrassButton>
            )}
          </div>
        )}

        {job && job.stage === 'dum' && (() => {
          const secsLeft = job.completes_at ? Math.max(0, (new Date(job.completes_at).getTime() - now) / 1000) : 0;
          const totalSecs = job.completes_at ? Math.max(1, (new Date(job.completes_at).getTime() - new Date(job.started_at).getTime()) / 1000) : 1;
          const pct = Math.min(100, Math.max(0, ((totalSecs - secsLeft) / totalSecs) * 100));

          return (
            <div className="mt-4 rounded-2xl border-2 border-[#C75D3B] bg-[#FFF8EA] p-4 text-center">
              <div className="text-4xl">{RECIPE_EMOJI[job.recipe_key] ?? '🍲'}</div>
              <div className="mt-2 font-[var(--font-display)] text-3xl font-extrabold tabular-nums text-[#2B1B12]">
                {secsLeft <= 0 ? 'Ready! ✨' : formatDuration(secsLeft)}
              </div>
              <p className="mt-0.5 text-xs font-semibold text-[#6B4A34]">
                {job.batch_size} portions · {Number(job.quality_score).toFixed(1)}★ {job.saffron_boosted ? '· Kesar ✨' : ''}
              </p>
              <div className="mt-3 h-3 w-full overflow-hidden rounded-full border border-[#C59643]/60 bg-[#3E2416]/20">
                <div className="h-full rounded-full bg-gradient-to-r from-[#C75D3B] via-[#E89B25] to-[#FFE27A] transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <BrassButton variant="terracotta" disabled={busy} onClick={async () => { setBusy(true); await fanCoals(job.id, slot); setBusy(false); }}>
                  <Flame className="h-4 w-4" /> Fan Coals
                </BrassButton>
                {!job.saffron_boosted && (
                  <BrassButton variant="teal" disabled={saffronQty < 1 || busy} onClick={async () => { setBusy(true); await addSaffron(job.id); setBusy(false); }}>
                    <Sparkles className="h-4 w-4" /> Kesar ({saffronQty})
                  </BrassButton>
                )}
              </div>
            </div>
          );
        })()}

        {job && job.stage === 'ready' && (
          <div className="mt-4 rounded-2xl border-2 border-[#2E7559] bg-[#EBF7F0] p-4 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[#225A45]" />
            <h3 className="mt-1 font-[var(--font-display)] text-xl font-bold text-[#1B4A38]">
              {job.portions_left} Ready ({Number(job.quality_score).toFixed(1)}★)
            </h3>
            <p className="mt-1 text-xs font-semibold text-[#2E5E48]">
              Need more for a customer? Brew a fresh top-up batch — your {job.portions_left} leftover portion{job.portions_left === 1 ? '' : 's'} carry straight over!
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <BrassButton
                variant="saffron"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await startCooking(slot, job.recipe_key);
                  setBusy(false);
                }}
              >
                <Plus className="h-4 w-4" /> Brew More (Top-Up)
              </BrassButton>
              <BrassButton
                variant="ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await clearStation(slot);
                  setBusy(false);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear Bowl
              </BrassButton>
            </div>
          </div>
        )}

        {(!job || job.stage === 'burnt') && (
          <div className="mt-4 space-y-2.5">
            {job?.stage === 'burnt' && (
              <div className="rounded-xl border border-[#B04927]/50 bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#7F1D1D]">
                Previous rush batch over-dummed! Start a fresh dish to clear it.
              </div>
            )}
            {recipes.map((r) => {
              const lockedTier = r.unlock_tier > shop.tier;
              const lockedFest = r.festival_only !== null && festival?.bonus_recipe_key !== r.key;
              const locked = lockedTier || lockedFest;
              const canAfford = Object.entries(r.ingredients).every(([k, req]) => (invMap.get(k) ?? 0) >= req);

              return (
                <div key={r.key} className={`rounded-2xl border-2 p-3 ${locked ? 'border-[#C59643]/30 bg-[#EFE0C7]/60 opacity-75' : 'border-[#C59643]/65 bg-[#FFFBF2]'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C59643]/50 bg-[#F6E9D2] text-2xl">
                        {RECIPE_EMOJI[r.key] ?? '🍲'}
                      </div>
                      <div>
                        <div className="font-[var(--font-display)] text-sm font-bold text-[#2B1B12] sm:text-base">{r.name}</div>
                        <div className="text-[11px] font-semibold text-[#6B4A34]">
                          {r.portions} plates · {formatRupees(r.base_price)} · {r.base_cook_seconds}s
                        </div>
                      </div>
                    </div>
                    <BrassButton
                      size="sm"
                      variant={locked ? 'ghost' : canAfford ? 'saffron' : 'wood'}
                      disabled={locked || !canAfford || busy}
                      onClick={async () => {
                        setBusy(true);
                        await startCooking(slot, r.key);
                        setBusy(false);
                      }}
                    >
                      {locked ? <><Lock className="h-3 w-3" /> {lockedTier ? `T${r.unlock_tier}` : 'Fest'}</> : 'Cook'}
                    </BrassButton>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {Object.entries(r.ingredients).map(([k, req]) => {
                      const have = invMap.get(k) ?? 0;
                      const ok = have >= req;
                      const pretty = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                      return (
                        <span key={k} className={`rounded-lg border px-1.5 py-0.5 text-[10px] font-bold ${ok ? 'border-[#2E7559]/30 bg-[#E6F4EC] text-[#1B4A38]' : 'border-[#B04927]/40 bg-[#FEE2E2] text-[#7F1D1D]'}`}>
                          {INGREDIENT_EMOJI[k] ?? '•'} {pretty} {have}/{req}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ParchmentCard>
    </div>
  );
}
