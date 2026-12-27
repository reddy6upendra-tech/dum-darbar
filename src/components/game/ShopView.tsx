import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { useAuthStore } from '../../state/useAuthStore';
import { useShopStore } from '../../state/useShopStore';
import { audioEngine } from '../../audio/AudioEngine';
import { TIER_INFO } from '../../lib/constants';
import type { SectorKey } from '../../lib/types';
import { GameCanvasHost } from './GameCanvasHost';
import { TopHud } from '../hud/TopHud';
import { SectorNavBar } from '../hud/SectorNavBar';
import { OrderQueueStrip } from '../hud/OrderQueueStrip';
import { CrewPresenceBar } from '../hud/CrewPresenceBar';
import { RadialActionMenu, type RadialTarget } from '../hud/RadialActionMenu';
import { TutorialSpotlight } from '../hud/TutorialSpotlight';
import { RushPodiumModal } from '../hud/RushPodiumModal';
import { HandiStationModal } from '../panels/HandiStationModal';
import { PantryMarketModal } from '../panels/PantryMarketModal';
import { FarmPanel } from '../panels/FarmPanel';
import { UpgradesPanel } from '../panels/UpgradesPanel';
import { CrewAndRolesModal } from '../panels/CrewAndRolesModal';
import { LedgerModal } from '../panels/LedgerModal';
import { ClaimShopModal } from '../panels/ClaimShopModal';
import { ContractsModal } from '../panels/ContractsModal';
import { DecorModal } from '../panels/DecorModal';
import { BranchModal } from '../panels/BranchModal';
import { ShareShopCardModal } from '../panels/ShareShopCardModal';
import { FeedbackModal } from '../panels/FeedbackModal';
import { BrassButton } from '../common/BrassButton';
import { ParchmentCard } from '../common/ParchmentCard';
import { RotateDevicePrompt } from '../common/RotateDevicePrompt';

const TOUR_STORAGE_KEY = 'dum_darbar_tour_done_v2';

interface ShopViewProps {
  shopId: string;
  onGoHome: () => void;
  onNavigateShop?: (shopId: string) => void;
}

export function ShopView({ shopId, onGoHome, onNavigateShop }: ShopViewProps) {
  const { userId, displayName, avatarVariant, initSession } = useAuthStore();
  const {
    shop,
    equipment,
    jobs,
    plots,
    orders,
    branches,
    contract,
    onlineChefs,
    festival,
    loading,
    error,
    toasts,
    lastEngineEvent,
    tierUpBanner,
    rushSummaryModal,
    activeSector,
    loadShop,
    leaveShop,
    setActiveSector,
    serveOrder,
    hireChotu,
    harvestAllCrops,
    claimDailyStreak,
    broadcastMove,
    dismissTierUp,
    dismissRushSummary,
    dismissToast,
    pushToast,
  } = useShopStore();

  const [radialTarget, setRadialTarget] = useState<RadialTarget | null>(null);
  const [handiSlot, setHandiSlot] = useState<number | null>(null);
  const [pantryOpen, setPantryOpen] = useState(false);
  const [farmOpen, setFarmOpen] = useState(false);
  const [upgradesOpen, setUpgradesOpen] = useState(false);
  const [crewOpen, setCrewOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimPrompted, setClaimPrompted] = useState(false);
  const [contractsOpen, setContractsOpen] = useState(false);
  const [decorOpen, setDecorOpen] = useState(false);
  const [branchSlotOpen, setBranchSlotOpen] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [focusSignal, setFocusSignal] = useState<{ key: SectorKey; seq: number } | null>(null);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const posRef = useRef({ gx: 5.5, gy: 5.0 });

  useEffect(() => {
    let active = true;
    void (async () => {
      const uid = userId ?? (await initSession());
      if (!uid || !active) return;
      const ok = await loadShop(shopId, { id: uid, displayName: displayName || 'Chef', avatarVariant });
      if (ok && active) {
        audioEngine.startAmbientGroove(false);
        try {
          if (localStorage.getItem(TOUR_STORAGE_KEY) !== '1') {
            setTourStep(0);
          }
        } catch {
          setTourStep(0);
        }
      }
    })();
    return () => {
      active = false;
      audioEngine.stopAmbientGroove();
      leaveShop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopId]);

  // Direct WASD / Arrow keyboard movement for lively co-op avatar control!
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const step = 0.55;
      let dx = 0;
      let dy = 0;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') { dx = -step; dy = -step; }
      else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') { dx = step; dy = step; }
      else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') { dx = -step; dy = step; }
      else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') { dx = step; dy = -step; }
      else return;
      e.preventDefault();
      const nx = Math.max(0.8, Math.min(11.2, posRef.current.gx + dx));
      const ny = Math.max(0.8, Math.min(11.2, posRef.current.gy + dy));
      posRef.current = { gx: nx, gy: ny };
      broadcastMove(Number(nx.toFixed(2)), Number(ny.toFixed(2)), activeSector);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSector, broadcastMove]);

  // Auto-advance interactive tutorial based on live player actions
  useEffect(() => {
    if (tourStep === null) return;
    if (tourStep === 0 && jobs.some((j) => j.stage === 'seal_needed')) setTourStep(1);
    else if (tourStep === 1 && jobs.some((j) => j.stage === 'dum')) setTourStep(2);
    else if (tourStep === 2 && jobs.some((j) => j.fan_count >= 1 || j.stage === 'ready')) setTourStep(3);
  }, [jobs, tourStep]);

  // Prompt Quick-Start ("Try Now") players to name & save their kitchen after their 1st served plate!
  useEffect(() => {
    if (shop?.is_quick_start && shop.plates_served >= 1 && !claimPrompted) {
      setClaimPrompted(true);
      setClaimOpen(true);
    }
  }, [shop?.is_quick_start, shop?.plates_served, claimPrompted]);

  const finishTour = () => {
    setTourStep(null);
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const snapshot = useMemo(
    () => ({
      shop,
      equipment,
      jobs,
      plots,
      orders,
      branches,
      onlineChefs,
      festival,
      myPlayerId: userId,
    }),
    [shop, equipment, jobs, plots, orders, branches, onlineChefs, festival, userId]
  );

  const callbacks = useMemo(
    () => ({
      onSelectHandiSlot: (s: number, screenX?: number, screenY?: number) => {
        audioEngine.playTap();
        if (screenX !== undefined && screenY !== undefined) {
          setRadialTarget({ kind: 'handi', slot: s, screenX, screenY });
        } else {
          setHandiSlot(s);
        }
      },
      onSelectPantry: () => {
        audioEngine.playTap();
        setPantryOpen(true);
      },
      onSelectFarm: (idx: number, screenX?: number, screenY?: number) => {
        audioEngine.playTap();
        if (screenX !== undefined && screenY !== undefined) {
          setRadialTarget({ kind: 'farm', slot: idx, screenX, screenY });
        } else {
          setFarmOpen(true);
        }
      },
      onSelectOrder: (o: (typeof orders)[number]) => {
        void serveOrder(o.id, o.table_slot);
      },
      onSelectDelivery: () => {
        audioEngine.playTap();
        setUpgradesOpen(true);
      },
      onSelectUpgrades: () => {
        audioEngine.playTap();
        setUpgradesOpen(true);
      },
      onSelectBranch: (slot: number) => {
        audioEngine.playTap();
        setBranchSlotOpen(slot);
      },
      onMoveChef: (gx: number, gy: number) => {
        posRef.current = { gx, gy };
        broadcastMove(gx, gy, activeSector);
      },
    }),
    [activeSector, broadcastMove, serveOrder]
  );

  const openQuickHandi = () => {
    const ready = jobs.find((j) => j.stage === 'ready');
    const seal = jobs.find((j) => j.stage === 'seal_needed');
    const dum = jobs.find((j) => j.stage === 'dum');
    const targetSlot = ready?.station_slot ?? seal?.station_slot ?? dum?.station_slot ?? 0;
    setHandiSlot(targetSlot);
  };

  if (loading && !shop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#2B1B12] p-6 text-center text-[#FBF3E4]">
        <div className="text-6xl animate-bounce">🍲</div>
        <h2 className="mt-4 font-[var(--font-display)] text-2xl font-bold text-[#F6BC46]">
          Heating the Clay Bhatti…
        </h2>
      </div>
    );
  }

  if (error && !shop) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#2B1B12] p-4">
        <ParchmentCard className="max-w-md p-6 text-center">
          <div className="text-4xl">🔐</div>
          <h2 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
            Passkey Required
          </h2>
          <p className="mt-2 text-sm text-[#6B4A34]">{error}</p>
          <div className="mt-5">
            <BrassButton variant="saffron" onClick={onGoHome}>
              Return to Homepage
            </BrassButton>
          </div>
        </ParchmentCard>
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#2B1B12]">
      <GameCanvasHost
        snapshot={snapshot}
        callbacks={callbacks}
        focusSector={focusSignal}
        lastEvent={lastEngineEvent}
      />

      {/* Ultra-Clean Minimal HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col gap-2 p-2.5 sm:p-3.5">
        <TopHud
          onGoHome={onGoHome}
          onOpenCrew={() => setCrewOpen(true)}
          onOpenLedger={() => setLedgerOpen(true)}
          onReplayTour={() => setTourStep(0)}
        />
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-start justify-between gap-2 sm:flex-nowrap">
          <div className="order-2 w-full sm:order-1 sm:w-auto">
            <OrderQueueStrip onServe={(order) => void serveOrder(order.id, order.table_slot)} />
          </div>
          <div className="order-1 ml-auto sm:order-2 sm:ml-0">
            <CrewPresenceBar onOpenInvite={() => setCrewOpen(true)} />
          </div>
        </div>
      </div>

      {/* Quick-action floating pills (Streak / Save Quick-Start / Harvest All / Co-op Bonus) */}
      <div className="pointer-events-none fixed bottom-20 right-3 z-20 flex flex-col items-end gap-1.5 sm:right-4">
        {shop?.is_quick_start && (
          <button
            type="button"
            onClick={() => setClaimOpen(true)}
            className="pointer-events-auto rounded-full border-2 border-[#FFE27A] bg-[#B4690E] px-3 py-1.5 text-[11px] font-extrabold text-[#FBF3E4] shadow-lg"
          >
            💾 Save Shop Name
          </button>
        )}
        {shop && shop.last_streak_date !== new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10) && (
          <button
            type="button"
            onClick={() => void claimDailyStreak()}
            className="pointer-events-auto rounded-full border-2 border-[#FFE27A] bg-[#2B1B12]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#FFE27A] shadow-lg"
          >
            🎁 Claim Daily Gift
          </button>
        )}
        {plots.filter((p) => p.crop_key && p.completes_at && new Date(p.completes_at).getTime() <= Date.now()).length >= 2 && (
          <button
            type="button"
            onClick={() => void harvestAllCrops()}
            className="pointer-events-auto rounded-full border-2 border-[#86EFAC] bg-[#1B4A38]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#E8F8F0] shadow-lg"
          >
            ✨ Harvest All Herbs
          </button>
        )}
        {onlineChefs.length >= 2 && (
          <div className="rounded-full border border-[#86EFAC]/70 bg-[#1B4A38]/90 px-3 py-1 text-[10px] font-extrabold text-[#86EFAC] shadow">
            🤝 +25% Co-op Tips
          </div>
        )}
      </div>

      <SectorNavBar
        onOpenHandi={() => {
          setActiveSector('kitchen');
          setFocusSignal({ key: 'kitchen', seq: Date.now() });
          openQuickHandi();
        }}
        onOpenPantry={() => setPantryOpen(true)}
        onOpenUpgrades={() => setUpgradesOpen(true)}
        onOpenFarm={() => {
          setActiveSector('farm');
          setFocusSignal({ key: 'farm', seq: Date.now() });
          setFarmOpen(true);
        }}
        onFocusDelivery={() => {
          setActiveSector('delivery');
          setFocusSignal({ key: 'delivery', seq: Date.now() });
          const hasTakeaway = orders.some((o) => o.order_type === 'takeaway' || o.table_slot === 5);
          pushToast(
            hasTakeaway ? 'Tap the mint scooter to dispatch delivery! 🛵' : 'No takeaway orders yet — upgrades boost delivery pay!',
            'info'
          );
        }}
        onOpenCrew={() => setCrewOpen(true)}
        onOpenLedger={() => setLedgerOpen(true)}
        onHireChotu={() => void hireChotu()}
        onOpenContracts={() => setContractsOpen(true)}
        onOpenDecor={() => setDecorOpen(true)}
        onOpenBranches={() => setBranchSlotOpen(1)}
        onOpenShareCard={() => setShareOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onReplayTour={() => setTourStep(0)}
        contractBadge={Boolean(contract && !contract.claimed && contract.progress_qty >= contract.target_qty)}
      />

      {/* On-Canvas Radial Action Menu */}
      <RadialActionMenu
        target={radialTarget}
        onClose={() => setRadialTarget(null)}
        onOpenFullModal={(kind, slot) => {
          if (kind === 'handi') setHandiSlot(slot);
          else setFarmOpen(true);
        }}
      />

      {/* Interactive 4-Step Spotlight Tour */}
      <TutorialSpotlight
        step={tourStep}
        onSkip={finishTour}
        onAction={(s) => {
          if (s === 0) openQuickHandi();
          else if (s === 1) setTourStep(2);
          else if (s === 2) setTourStep(3);
          else finishTour();
        }}
      />

      {/* Toast Feed */}
      <div className="pointer-events-none fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              onClick={() => dismissToast(t.id)}
              className={`pointer-events-auto cursor-pointer rounded-full border-2 px-4 py-1.5 text-xs font-extrabold shadow-xl ${
                t.tone === 'gold'
                  ? 'border-[#FFE27A] bg-[#2B1B12]/95 text-[#FFE27A]'
                  : t.tone === 'emerald'
                  ? 'border-[#52B788] bg-[#1B4A38]/95 text-[#E8F8F0]'
                  : t.tone === 'terracotta'
                  ? 'border-[#F4A261] bg-[#782E17]/95 text-[#FFF0E8]'
                  : 'border-[#C59643] bg-[#2B1B12]/92 text-[#FBF3E4]'
              }`}
            >
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Tier-Up Celebration */}
      <AnimatePresence>
        {tierUpBanner !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/75 p-4 backdrop-blur-sm"
          >
            <motion.div initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }}>
              <ParchmentCard className="relative max-w-md p-6 text-center">
                <button
                  type="button"
                  aria-label="Close"
                  onClick={dismissTierUp}
                  className="absolute right-3 top-3 rounded-lg p-1 text-[#6B4A34]"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFE27A] to-[#C75D3B] text-4xl shadow-lg">
                  🕌
                </div>
                <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#E89B25]/25 px-3 py-0.5 text-[11px] font-extrabold uppercase text-[#8E5610]">
                  <Sparkles className="h-3.5 w-3.5" /> Shop Evolved!
                </div>
                <h2 className="mt-2 font-[var(--font-display)] text-3xl font-extrabold text-[#2B1B12]">
                  Tier {tierUpBanner}: {TIER_INFO[tierUpBanner]?.name}
                </h2>
                <p className="mt-2 text-sm text-[#5B3D28]">{TIER_INFO[tierUpBanner]?.desc}</p>
                <div className="mt-5">
                  <BrassButton variant="saffron" size="lg" onClick={dismissTierUp}>
                    Admire Your Courtyard!
                  </BrassButton>
                </div>
              </ParchmentCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <RotateDevicePrompt />
      <RushPodiumModal summary={rushSummaryModal} onClose={dismissRushSummary} />
      <HandiStationModal slot={handiSlot} onSelectSlot={setHandiSlot} onClose={() => setHandiSlot(null)} />
      <PantryMarketModal open={pantryOpen} onClose={() => setPantryOpen(false)} />
      <FarmPanel open={farmOpen} onClose={() => setFarmOpen(false)} />
      <UpgradesPanel open={upgradesOpen} onClose={() => setUpgradesOpen(false)} />
      <CrewAndRolesModal open={crewOpen} onClose={() => setCrewOpen(false)} />
      <LedgerModal open={ledgerOpen} onClose={() => setLedgerOpen(false)} />
      <ClaimShopModal open={claimOpen} onClose={() => setClaimOpen(false)} />
      <ContractsModal open={contractsOpen} onClose={() => setContractsOpen(false)} />
      <DecorModal open={decorOpen} onClose={() => setDecorOpen(false)} />
      <BranchModal
        open={branchSlotOpen !== null}
        slot={branchSlotOpen ?? 1}
        onClose={() => setBranchSlotOpen(null)}
        onVisitBranch={(bid) => {
          setBranchSlotOpen(null);
          if (onNavigateShop) onNavigateShop(bid);
          else window.location.assign(`/shop/${bid}`);
        }}
      />
      <ShareShopCardModal open={shareOpen} onClose={() => setShareOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
