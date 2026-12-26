import { motion, AnimatePresence } from 'framer-motion';
import { Crown, X, Sparkles, Flame } from 'lucide-react';
import type { RushSummary } from '../../lib/types';
import { formatRupees, ROLE_INFO } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

interface RushPodiumModalProps {
  summary: RushSummary | null;
  onClose: () => void;
}

const GRADE_STYLE: Record<string, string> = {
  S: 'from-[#FFE27A] via-[#F6BC46] to-[#D98218] text-[#2B1B12]',
  A: 'from-[#52B788] to-[#1B4A38] text-[#FBF3E4]',
  B: 'from-[#2A8A87] to-[#144D4C] text-[#FBF3E4]',
  C: 'from-[#8E6522] to-[#4E2F1E] text-[#FBF3E4]',
};

export function RushPodiumModal({ summary, onClose }: RushPodiumModalProps) {
  return (
    <AnimatePresence>
      {summary && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Rush Wave Finale"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/75 p-4 backdrop-blur-sm"
        >
          <motion.div initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }} className="w-full max-w-md">
            <ParchmentCard className="relative p-6 text-center">
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="absolute right-3 top-3 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10"
              >
                <X className="h-5 w-5" />
              </button>

              <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#2B1B12]/20 bg-gradient-to-br text-3xl font-black shadow-xl ${GRADE_STYLE[summary.grade] ?? GRADE_STYLE.B}`}>
                {summary.grade}
              </div>

              <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#E89B25]/25 px-3 py-0.5 text-[11px] font-extrabold uppercase text-[#8E5610]">
                <Flame className="h-3.5 w-3.5" /> Rush Wave #{summary.wave} Complete!
              </div>
              <h2 className="mt-1 font-[var(--font-display)] text-2xl font-extrabold text-[#2B1B12]">
                {summary.grade === 'S'
                  ? 'Royal Nizam Legend!'
                  : summary.grade === 'A'
                  ? 'Shandaar Shift!'
                  : summary.grade === 'B'
                  ? 'Warm Courtyard Service!'
                  : 'Keep the Coals Glowing!'}
              </h2>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[#C59643]/50 bg-[#FFFBF2] p-2.5">
                  <div className="text-[10px] font-bold uppercase text-[#7A563B]">Earned</div>
                  <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#225A45]">
                    {formatRupees(summary.revenue)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#C59643]/50 bg-[#FFFBF2] p-2.5">
                  <div className="text-[10px] font-bold uppercase text-[#7A563B]">Served</div>
                  <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#2B1B12]">
                    {summary.served}
                  </div>
                </div>
                <div className="rounded-xl border border-[#C59643]/50 bg-[#FFFBF2] p-2.5">
                  <div className="text-[10px] font-bold uppercase text-[#7A563B]">Streak</div>
                  <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#C75D3B]">
                    {summary.best_streak}
                  </div>
                </div>
              </div>

              {summary.podium?.length > 0 && (
                <div className="mt-4 space-y-1.5 text-left">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B3D28]">
                    Crew MVP Podium
                  </div>
                  {summary.podium.map((m, idx) => (
                    <div
                      key={`${m.display_name}-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-[#C59643]/40 bg-[#FFFBF2] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        {idx === 0 ? (
                          <Crown className="h-4 w-4 text-[#D98218]" />
                        ) : (
                          <span className="w-4 text-center font-bold text-[#7A563B]">#{idx + 1}</span>
                        )}
                        <span className="font-bold text-[#2B1B12]">{m.display_name}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-bold text-[#FBF3E4]"
                          style={{ backgroundColor: ROLE_INFO[m.role]?.color ?? '#1F6E6C' }}
                        >
                          {ROLE_INFO[m.role]?.label ?? m.role}
                        </span>
                      </div>
                      <span className="font-bold text-[#5B3D28] tabular-nums">
                        {m.plates_served}🍽 · {m.handis_sealed}🫓
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-5">
                <BrassButton variant="saffron" size="lg" className="w-full" onClick={onClose}>
                  <Sparkles className="h-4 w-4" /> Keep Cooking
                </BrassButton>
              </div>
            </ParchmentCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
