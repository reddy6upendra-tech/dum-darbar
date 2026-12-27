import { useState } from 'react';
import {
  Flame,
  ShoppingBasket,
  ArrowUpCircle,
  MoreHorizontal,
  Sprout,
  Bike,
  ScrollText,
  Users,
  Bot,
  HelpCircle,
  X,
  Gift,
  Palette,
  Crown,
  Share2,
  MessageSquareHeart,
} from 'lucide-react';

interface SectorNavBarProps {
  onOpenHandi: () => void;
  onOpenPantry: () => void;
  onOpenUpgrades: () => void;
  onOpenFarm: () => void;
  onFocusDelivery: () => void;
  onOpenCrew: () => void;
  onOpenLedger: () => void;
  onHireChotu: () => void;
  onOpenContracts: () => void;
  onOpenDecor: () => void;
  onOpenBranches: () => void;
  onOpenShareCard: () => void;
  onOpenFeedback: () => void;
  onReplayTour: () => void;
  contractBadge?: boolean;
}

export function SectorNavBar({
  onOpenHandi,
  onOpenPantry,
  onOpenUpgrades,
  onOpenFarm,
  onFocusDelivery,
  onOpenCrew,
  onOpenLedger,
  onHireChotu,
  onOpenContracts,
  onOpenDecor,
  onOpenBranches,
  onOpenShareCard,
  onOpenFeedback,
  onReplayTour,
  contractBadge = false,
}: SectorNavBarProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[36] flex flex-col items-center gap-2 px-3 pb-[max(0.55rem,env(safe-area-inset-bottom))] sm:pb-3.5">
      {moreOpen && (
        <div className="pointer-events-auto deccan-glass grid grid-cols-4 gap-1.5 rounded-2xl p-2 shadow-2xl sm:grid-cols-6">
          {[
            { icon: Gift, label: 'Daily', act: onOpenContracts },
            { icon: Crown, label: 'Empire', act: onOpenBranches },
            { icon: Palette, label: 'Decor', act: onOpenDecor },
            { icon: Sprout, label: 'Farm', act: onOpenFarm },
            { icon: Bike, label: 'Delivery', act: onFocusDelivery },
            { icon: Users, label: 'Crew', act: onOpenCrew },
            { icon: ScrollText, label: 'Ledger', act: onOpenLedger },
            { icon: Bot, label: 'Chotu ₹120', act: onHireChotu },
            { icon: Share2, label: 'Share', act: onOpenShareCard },
            { icon: MessageSquareHeart, label: 'Feedback', act: onOpenFeedback },
            { icon: HelpCircle, label: 'Tour', act: onReplayTour },
          ].map(({ icon: Icon, label, act }) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                act();
              }}
              className="flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[10px] font-bold text-[#FBF3E4] transition hover:bg-white/10"
            >
              <Icon className="h-4 w-4 text-[#F6BC46]" />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="pointer-events-auto deccan-glass flex items-center gap-1.5 rounded-2xl p-1.5 shadow-2xl">
        <button
          type="button"
          onClick={onOpenHandi}
          className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#F6BC46] to-[#D98218] px-4 py-2 text-xs font-extrabold text-[#2B1B12] shadow transition hover:brightness-105"
        >
          <Flame className="h-4 w-4" />
          <span>Cook</span>
        </button>

        <button
          type="button"
          onClick={onOpenPantry}
          className="flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-[#FBF3E4] transition hover:bg-white/10"
        >
          <ShoppingBasket className="h-4 w-4 text-[#F6BC46]" />
          <span>Pantry</span>
        </button>

        <button
          type="button"
          onClick={onOpenUpgrades}
          className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#2E7559] to-[#1B4A38] px-3.5 py-2 text-xs font-extrabold text-[#FBF3E4] shadow transition hover:brightness-110"
        >
          <ArrowUpCircle className="h-4 w-4 text-[#F6BC46]" />
          <span>Upgrade</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-label="More actions"
          className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition ${
            moreOpen ? 'bg-[#E89B25] text-[#2B1B12]' : 'text-[#F6E9D2] hover:bg-white/10'
          }`}
        >
          {contractBadge && !moreOpen && (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#4ADE80]" />
          )}
          {moreOpen ? <X className="h-4 w-4" /> : <MoreHorizontal className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
