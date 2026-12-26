import { useEffect, useState } from 'react';
import { Home, Star, Flame, Zap, Users, HelpCircle, Loader2 } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { computeRatingAvg, formatDuration, formatRupees } from '../../lib/constants';
import { SoundControls } from '../common/SoundControls';
import { BrassButton } from '../common/BrassButton';

interface TopHudProps {
  onGoHome: () => void;
  onOpenCrew: () => void;
  onOpenLedger: () => void;
  onReplayTour: () => void;
}

export function TopHud({ onGoHome, onOpenCrew, onOpenLedger, onReplayTour }: TopHudProps) {
  const { shop, onlineChefs, connectionState, startRushWave, finalizeRushWave } = useShopStore();
  const [now, setNow] = useState(Date.now());
  const [rushStarting, setRushStarting] = useState(false);
  const [finalizingWave, setFinalizingWave] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  // Automatically finalize Rush Wave when timer hits 0 for the synchronized MVP podium!
  useEffect(() => {
    if (!shop?.active_rush_until) return;
    const endMs = new Date(shop.active_rush_until).getTime();
    if (now >= endMs && finalizingWave !== shop.active_rush_wave) {
      setFinalizingWave(shop.active_rush_wave);
      void finalizeRushWave();
    }
  }, [now, shop?.active_rush_until, shop?.active_rush_wave, finalizingWave, finalizeRushWave]);

  if (!shop) return null;

  const rating = computeRatingAvg(shop.rating_sum, shop.rating_count);
  const rushLeft = shop.active_rush_until ? Math.max(0, (new Date(shop.active_rush_until).getTime() - now) / 1000) : 0;
  const comboActive = shop.combo_expires_at && new Date(shop.combo_expires_at).getTime() > now && shop.combo_meter >= 40;
  const comboMult = shop.combo_meter >= 75 ? '×2' : '×1.5';

  return (
    <div className="pointer-events-auto mx-auto flex w-full max-w-7xl items-center justify-between gap-1.5">
      {/* Left: Home + ₹ + ⭐ */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Home"
          className="deccan-glass flex h-9 w-9 items-center justify-center rounded-xl text-[#F6BC46] transition hover:scale-105"
        >
          <Home className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenLedger}
          aria-label="Treasury balance"
          className="deccan-glass flex h-9 items-center rounded-xl px-2.5 text-xs font-extrabold tabular-nums text-[#FFE27A] sm:px-3 sm:text-sm"
        >
          {formatRupees(shop.rupees)}
        </button>

        <div className="deccan-glass hidden h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-extrabold tabular-nums text-[#FBF3E4] sm:flex">
          <Star className="h-3.5 w-3.5 fill-[#F6BC46] text-[#F6BC46]" />
          {rating.toFixed(1)}
        </div>
      </div>

      {/* Center: Rush Timer / Combo */}
      <div className="flex items-center gap-1.5">
        {rushLeft > 0 ? (
          <div className="flex h-9 items-center gap-1.5 rounded-xl border border-[#FFE27A] bg-[#C75D3B] px-3 text-xs font-black tabular-nums text-[#FBF3E4] shadow-lg">
            <Flame className="h-3.5 w-3.5 animate-pulse text-[#FFE27A]" />
            <span>{formatDuration(rushLeft)}</span>
          </div>
        ) : (
          <BrassButton
            size="sm"
            variant="terracotta"
            disabled={rushStarting}
            onClick={async () => {
              setRushStarting(true);
              await startRushWave();
              setRushStarting(false);
            }}
          >
            {rushStarting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flame className="h-3.5 w-3.5" />}
            <span>Rush</span>
          </BrassButton>
        )}

        {comboActive && (
          <div className="flex h-9 items-center gap-1 rounded-xl border border-[#FFE27A] bg-gradient-to-r from-[#C75D3B] to-[#E89B25] px-2.5 text-xs font-black text-[#2B1B12] shadow-lg">
            <Zap className="h-3 w-3 fill-[#2B1B12]" />
            {comboMult}
          </div>
        )}
      </div>

      {/* Right: Crew + Tour + Sound */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenCrew}
          aria-label="Open crew and invite"
          className="deccan-glass flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold text-[#FBF3E4]"
        >
          <span
            className={`h-2 w-2 rounded-full ${connectionState === 'live' ? 'bg-[#4ADE80]' : 'bg-[#F87171]'}`}
          />
          <Users className="h-3.5 w-3.5 text-[#F6BC46]" />
          <span>{onlineChefs.length || 1}</span>
        </button>

        <button
          type="button"
          onClick={onReplayTour}
          aria-label="Replay tour"
          title="Quick Tour"
          className="deccan-glass hidden h-9 w-9 items-center justify-center rounded-xl text-[#F6E9D2]/85 transition hover:text-[#F6BC46] sm:flex"
        >
          <HelpCircle className="h-4 w-4" />
        </button>

        <SoundControls />
      </div>
    </div>
  );
}
