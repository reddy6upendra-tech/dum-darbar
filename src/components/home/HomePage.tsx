import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, KeyRound, Plus, X, ArrowRight, ShieldAlert, Zap, Globe, Loader2 } from 'lucide-react';
import { useLeaderboardStore } from '../../state/useLeaderboardStore';
import { useAuthStore } from '../../state/useAuthStore';
import { supabase, extractEdgeError } from '../../lib/supabase';
import { EMBLEM_META, formatRupees } from '../../lib/constants';
import { GameCanvasHost } from '../game/GameCanvasHost';
import { LeaderboardPanel } from './LeaderboardPanel';
import { CreateShopModal } from './CreateShopModal';
import { JoinShopModal } from './JoinShopModal';
import { OpenKitchensModal } from './OpenKitchensModal';
import { BrassButton } from '../common/BrassButton';
import { SoundControls } from '../common/SoundControls';

interface HomePageProps {
  initialJoinCode?: string;
  onEnterShop: (shopId: string) => void;
}

const NOOP_CALLBACKS = {
  onSelectHandiSlot: () => {},
  onSelectPantry: () => {},
  onSelectFarm: () => {},
  onSelectOrder: () => {},
  onSelectDelivery: () => {},
  onSelectUpgrades: () => {},
  onMoveChef: () => {},
};

export function HomePage({ initialJoinCode, onEnterShop }: HomePageProps) {
  const { festival, myShops, entries, fetchLeaderboard, fetchMyShops, fetchActiveFestival } = useLeaderboardStore();
  const { anonDisabled, displayName, avatarVariant, initSession } = useAuthStore();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(Boolean(initialJoinCode));
  const [openListOpen, setOpenListOpen] = useState(false);
  const [lbOpen, setLbOpen] = useState(false);
  const [shopsOpen, setShopsOpen] = useState(false);
  const [joinCode, setJoinCode] = useState(initialJoinCode ?? '');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  const handleTryNow = async () => {
    setQuickError(null);
    setQuickBusy(true);
    const uid = await initSession();
    if (!uid) {
      setQuickBusy(false);
      setQuickError('Could not start guest session. Check connection.');
      return;
    }
    const { data, error } = await supabase.functions.invoke('create-shop', {
      body: {
        mode: 'quick_start',
        displayName: displayName || 'Chef',
        avatarVariant,
      },
    });
    setQuickBusy(false);
    const shopId = (data as { shop?: { id?: string }; error?: string })?.shop?.id;
    if (error || !shopId) {
      setQuickError((data as { error?: string })?.error ?? (await extractEdgeError(error, 'Could not launch instant kitchen.')));
      return;
    }
    onEnterShop(shopId);
  };

  useEffect(() => {
    void fetchLeaderboard();
    void fetchActiveFestival();
    void fetchMyShops();
  }, [fetchLeaderboard, fetchActiveFestival, fetchMyShops]);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#2B1B12]">
      {/* Full-bleed living golden-hour Charminar & Tier-3 courtyard canvas */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <GameCanvasHost
          heroMode
          callbacks={NOOP_CALLBACKS}
          snapshot={{
            shop: null,
            equipment: [],
            jobs: [],
            plots: [],
            orders: [],
            onlineChefs: [],
            festival,
            myPlayerId: null,
            heroMode: true,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#2B1B12]/55 via-transparent to-[#2B1B12]/72" />
      </div>

      {/* Ultra-minimal corner controls */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between p-4 sm:p-6">
        <div className="pointer-events-auto flex items-center gap-2">
          {festival && (
            <div className="deccan-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#FFE27A]">
              <span>🌙</span>
              <span>{festival.title.split(' ')[0]} · +{festival.tip_bonus_pct}% Tips</span>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLbOpen(true)}
            className="deccan-glass inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#FBF3E4] transition hover:border-[#F6BC46] hover:text-[#FFE27A]"
          >
            <Trophy className="h-3.5 w-3.5 text-[#F6BC46]" />
            <span>Rankings</span>
            {entries.length > 0 && (
              <span className="rounded bg-[#E89B25]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FFE27A]">
                {entries.length}
              </span>
            )}
          </button>
          <SoundControls />
        </div>
      </header>

      {/* Single clean centered game title & dual CTAs — ZERO clutter! */}
      <main className="relative z-10 flex h-full flex-col items-center justify-between px-4 pb-10 pt-20 text-center sm:pb-14 sm:pt-24">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col items-center"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#F6BC46] bg-gradient-to-br from-[#C75D3B] to-[#7A2F18] text-3xl shadow-[0_8px_28px_rgba(0,0,0,0.5)]">
            🍲
          </div>
          <h1 className="mt-3 font-[var(--font-display)] text-5xl font-extrabold tracking-tight text-[#FBF3E4] drop-shadow-[0_6px_28px_rgba(0,0,0,0.75)] sm:text-7xl">
            Dum <span className="text-[#F6BC46]">Darbar</span>
          </h1>
          <p className="mt-1.5 text-xs font-bold uppercase tracking-[0.26em] text-[#F6E9D2]/90 drop-shadow">
            Hyderabadi Biryani Co-op
          </p>
        </motion.div>

        <div className="flex w-full max-w-md flex-col items-center gap-3">
          {anonDisabled && (
            <div className="flex items-center gap-2 rounded-xl border border-[#E89B25] bg-[#3E2416]/95 px-3 py-2 text-left text-[11px] font-semibold text-[#FFE27A]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>Enable Anonymous Sign-Ins in Supabase Auth Providers to play.</span>
            </div>
          )}

          {quickError && (
            <div className="rounded-xl border border-[#C75D3B] bg-[#3E2416]/95 px-3 py-2 text-xs font-semibold text-[#FFD7C8]">
              {quickError}
            </div>
          )}

          <BrassButton
            variant="saffron"
            size="lg"
            disabled={quickBusy}
            onClick={() => void handleTryNow()}
            className="w-full max-w-[356px] shadow-[0_10px_28px_rgba(232,155,37,0.45)]"
          >
            {quickBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Zap className="h-5 w-5" />}
            {quickBusy ? 'Steaming Your First Handi…' : 'Try Now — Instant Kitchen'}
          </BrassButton>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <BrassButton variant="wood" size="md" onClick={() => setCreateOpen(true)} className="min-w-[140px]">
              <Plus className="h-4 w-4" />
              Create Shop
            </BrassButton>
            <BrassButton
              variant="teal"
              size="md"
              onClick={() => {
                setJoinCode('');
                setJoinOpen(true);
              }}
              className="min-w-[125px]"
            >
              <KeyRound className="h-4 w-4" />
              Join
            </BrassButton>
            <BrassButton
              variant="emerald"
              size="md"
              onClick={() => setOpenListOpen(true)}
              className="min-w-[140px]"
            >
              <Globe className="h-4 w-4" />
              Open Kitchens
            </BrassButton>
          </div>

          {myShops.length > 0 && (
            <div className="relative">
              {myShops.length === 1 ? (
                <button
                  type="button"
                  onClick={() => onEnterShop(myShops[0].shop_id)}
                  className="deccan-glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold text-[#FBF3E4] transition hover:border-[#F6BC46]"
                >
                  <span>{EMBLEM_META[myShops[0].emblem]?.emoji ?? '🍲'}</span>
                  <span>Continue {myShops[0].name}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#F6BC46]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShopsOpen((v) => !v)}
                  className="deccan-glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold text-[#FBF3E4] transition hover:border-[#F6BC46]"
                >
                  <span>My Kitchens ({myShops.length})</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#F6BC46]" />
                </button>
              )}

              {shopsOpen && myShops.length > 1 && (
                <div className="parchment-surface brass-frame absolute bottom-11 left-1/2 w-72 -translate-x-1/2 space-y-1.5 rounded-2xl p-2.5 text-left">
                  {myShops.map((s) => (
                    <button
                      key={s.shop_id}
                      type="button"
                      onClick={() => onEnterShop(s.shop_id)}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold text-[#2B1B12] transition hover:bg-[#E89B25]/20"
                    >
                      <span className="truncate">
                        {EMBLEM_META[s.emblem]?.emoji} {s.name}
                      </span>
                      <span className="shrink-0 text-[#8E5610] tabular-nums">{formatRupees(s.rupees)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Slide-Over Global Leaderboard Drawer */}
      <AnimatePresence>
        {lbOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex justify-end bg-[#1A0E07]/60 backdrop-blur-xs"
            onClick={() => setLbOpen(false)}
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="relative h-full w-full max-w-xl overflow-y-auto bg-[#2B1B12]/95 p-4 shadow-2xl sm:p-5"
            >
              <button
                type="button"
                aria-label="Close rankings"
                onClick={() => setLbOpen(false)}
                className="mb-3 ml-auto flex h-9 w-9 items-center justify-center rounded-xl border border-[#C59643]/50 bg-[#3E2416] text-[#F6BC46] transition hover:bg-[#4E2F1E]"
              >
                <X className="h-4 w-4" />
              </button>
              <LeaderboardPanel
                onJoinShopCode={(code) => {
                  setLbOpen(false);
                  setJoinCode(code);
                  setJoinOpen(true);
                }}
              />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <CreateShopModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          onEnterShop(id);
        }}
      />
      <JoinShopModal
        open={joinOpen}
        initialCode={joinCode}
        onClose={() => setJoinOpen(false)}
        onJoined={(id) => {
          setJoinOpen(false);
          onEnterShop(id);
        }}
      />
      <OpenKitchensModal
        open={openListOpen}
        onClose={() => setOpenListOpen(false)}
        onJoined={(id) => {
          setOpenListOpen(false);
          onEnterShop(id);
        }}
      />
    </div>
  );
}
