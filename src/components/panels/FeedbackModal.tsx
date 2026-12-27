import { useState } from 'react';
import { X, MessageSquareHeart } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import type { FeedbackCategory } from '../../lib/types';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

const CATS: Array<{ key: FeedbackCategory; label: string }> = [
  { key: 'idea', label: '💡 Idea' },
  { key: 'bug', label: '🐞 Bug' },
  { key: 'balance', label: '⚖️ Balance' },
  { key: 'praise', label: '❤️ Love it' },
];

export function FeedbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { submitFeedback } = useShopStore();
  const [category, setCategory] = useState<FeedbackCategory>('idea');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 5) return;
    setBusy(true);
    const ok = await submitFeedback(category, message);
    setBusy(false);
    if (ok) {
      setMessage('');
      onClose();
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Send Feedback" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative w-full max-w-md p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#1F6E6C]">
          <MessageSquareHeart className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Direct to Developer</span>
        </div>
        <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">Send Feedback</h2>
        <p className="mt-0.5 text-xs text-[#6B4A34]">Found a bug or want a new Hyderabad dish? Tell us directly!</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {CATS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  category === c.key ? 'border-[#8E5610] bg-[#F6BC46]/40 text-[#2B1B12]' : 'border-[#C59643]/45 bg-[#FFF9ED] text-[#5B3D28]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            minLength={5}
            maxLength={600}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your idea, bug report, or feedback…"
            className="w-full rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] p-3 text-xs text-[#2B1B12] outline-none focus:border-[#1F6E6C]"
          />

          <div className="flex justify-end gap-2">
            <BrassButton type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </BrassButton>
            <BrassButton type="submit" variant="saffron" size="sm" disabled={busy || message.trim().length < 5}>
              {busy ? 'Sending…' : 'Send Feedback'}
            </BrassButton>
          </div>
        </form>
      </ParchmentCard>
    </div>
  );
}
