import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight, Sparkles } from 'lucide-react';
import { BrassButton } from '../common/BrassButton';

export interface TourStep {
  id: number;
  title: string;
  body: string;
  ctaLabel: string;
  icon: string;
}

const STEPS: TourStep[] = [
  {
    id: 0,
    icon: '🍲',
    title: 'Step 1 · Start a Handi',
    body: 'Tap the glowing clay Bhatti stove (or hit Cook below) to layer Chicken Kacchi Dum Biryani.',
    ctaLabel: 'Open Bhatti',
  },
  {
    id: 1,
    icon: '🫓',
    title: 'Step 2 · Seal the Parda',
    body: 'Tap the copper rim 3 times to pinch the wheat-dough ring and lock in the saffron aroma!',
    ctaLabel: 'Next',
  },
  {
    id: 2,
    icon: '🔥',
    title: 'Step 3 · Fan Coals Together',
    body: 'Fan the embers to speed up cooking! When a friend fans YOUR handi, you trigger a Relay Bonus (+25% speed & extra tips).',
    ctaLabel: 'Next',
  },
  {
    id: 3,
    icon: '✨',
    title: 'Step 4 · Serve & Climb Rankings',
    body: 'Once ready, tap a customer ticket to serve with Raita & Salan. Invite friends with your passkey to run Rush Waves together!',
    ctaLabel: 'Let’s Cook!',
  },
];

interface TutorialSpotlightProps {
  step: number | null;
  onAction: (step: number) => void;
  onSkip: () => void;
}

export function TutorialSpotlight({ step, onAction, onSkip }: TutorialSpotlightProps) {
  const current = step !== null ? STEPS[step] : null;

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.22 }}
          className="pointer-events-none fixed inset-x-0 bottom-[76px] z-30 flex justify-center px-3 sm:bottom-[86px]"
        >
          <div className="pointer-events-auto parchment-surface brass-frame flex w-full max-w-md items-center gap-3 rounded-2xl p-3.5 shadow-2xl">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#C59643] bg-[#FFF8EA] text-2xl shadow-inner">
              {current.icon}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-[var(--font-display)] text-sm font-bold text-[#2B1B12]">
                  {current.title}
                </span>
                <button
                  type="button"
                  onClick={onSkip}
                  aria-label="Skip tutorial"
                  className="rounded-lg p-1 text-[#7A563B] hover:bg-[#2B1B12]/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#5B3D28]">{current.body}</p>
              <div className="mt-2 flex items-center justify-between">
                <div className="flex gap-1">
                  {STEPS.map((s) => (
                    <span
                      key={s.id}
                      className={`h-1.5 rounded-full transition-all ${
                        s.id === current.id ? 'w-5 bg-[#C75D3B]' : s.id < current.id ? 'w-2 bg-[#225A45]' : 'w-2 bg-[#C59643]/40'
                      }`}
                    />
                  ))}
                </div>
                <BrassButton size="sm" variant={current.id === 3 ? 'emerald' : 'saffron'} onClick={() => onAction(current.id)}>
                  {current.id === 3 ? <Sparkles className="h-3 w-3" /> : null}
                  {current.ctaLabel}
                  {current.id < 3 ? <ArrowRight className="h-3 w-3" /> : null}
                </BrassButton>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
