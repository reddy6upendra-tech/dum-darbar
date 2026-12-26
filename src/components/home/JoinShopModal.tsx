import { useEffect, useState } from 'react';
import { X, KeyRound } from 'lucide-react';
import { supabase, extractEdgeError } from '../../lib/supabase';
import { AVATAR_STYLES } from '../../lib/constants';
import { useAuthStore } from '../../state/useAuthStore';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';
import { audioEngine } from '../../audio/AudioEngine';

interface JoinShopModalProps {
  open: boolean;
  initialCode?: string;
  onClose: () => void;
  onJoined: (shopId: string) => void;
}

export function JoinShopModal({ open, initialCode = '', onClose, onJoined }: JoinShopModalProps) {
  const { displayName: savedName, avatarVariant: savedAvatar, initSession, setProfile } = useAuthStore();
  const [displayName, setDisplayName] = useState(savedName || '');
  const [avatarVariant, setAvatarVariant] = useState(savedAvatar || 2);
  const [shopCode, setShopCode] = useState(initialCode);
  const [passkey, setPasskey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCode) setShopCode(initialCode.toUpperCase());
  }, [initialCode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (displayName.trim().length < 2) {
      setError('Enter your display name (2+ characters).');
      return;
    }
    if (shopCode.trim().length < 6) {
      setError('Enter a valid shop code (e.g. CHAR-7K).');
      return;
    }

    setSubmitting(true);
    try {
      const uid = await initSession();
      if (!uid) {
        setError('Enable Anonymous Sign-Ins in Supabase Auth settings to join shops.');
        setSubmitting(false);
        return;
      }
      await setProfile(displayName, avatarVariant);

      const { data, error: fnErr } = await supabase.functions.invoke('join-shop', {
        body: {
          shopCode: shopCode.trim().toUpperCase(),
          passkey: passkey.trim(),
          displayName: displayName.trim(),
          avatarVariant,
        },
      });

      if (fnErr || (data as { error?: string })?.error) {
        audioEngine.playError();
        setError((data as { error?: string })?.error ?? (await extractEdgeError(fnErr)));
        setSubmitting(false);
        return;
      }

      const shop = (data as { shop: { id: string } }).shop;
      audioEngine.playCoinCombo(1.5);
      onJoined(shop.id);
    } catch (err) {
      audioEngine.playError();
      setError(await extractEdgeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Join a Friend's Kitchen" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative w-full max-w-md p-5 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] transition hover:bg-[#2B1B12]/10"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#1F6E6C]">
          <KeyRound className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Invite-Only Entry</span>
        </div>
        <h2 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
          Join a Friend’s Kitchen
        </h2>
        <p className="mt-1 text-xs text-[#6B4A34]">
          Enter the 6-character shop code and secret passkey shared by your friend.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Your Chef Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={24}
              placeholder="e.g. Zoya"
              className="mt-1 w-full rounded-xl border border-[#C59643]/70 bg-[#FFFBF2] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
            />
          </div>

          <div className="flex gap-2">
            {AVATAR_STYLES.map((av) => (
              <button
                key={av.id}
                type="button"
                onClick={() => setAvatarVariant(av.id)}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border-2 text-base transition ${
                  avatarVariant === av.id ? 'scale-110 border-[#2B1B12]' : 'border-transparent opacity-70 hover:opacity-100'
                }`}
                style={{ backgroundColor: av.bg }}
              >
                👨‍🍳
              </button>
            ))}
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Shop Invite Code</label>
            <input
              type="text"
              value={shopCode}
              onChange={(e) => setShopCode(e.target.value.toUpperCase())}
              maxLength={7}
              placeholder="CHAR-7K"
              className="mt-1 w-full rounded-xl border border-[#C59643]/70 bg-[#FFFBF2] px-3 py-2.5 text-center font-[var(--font-mono)] text-lg font-bold tracking-widest uppercase outline-none focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Secret Passkey</label>
            <input
              type="password"
              value={passkey}
              onChange={(e) => setPasskey(e.target.value)}
              maxLength={32}
              placeholder="Ask the shop owner (5 tries max)"
              className="mt-1 w-full rounded-xl border border-[#1F6E6C]/50 bg-[#FFFBF2] px-3 py-2.5 font-[var(--font-mono)] text-sm outline-none focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
            />
            <p className="mt-1 text-[10px] text-[#7A563B]">
              Already joined on this device? Leave passkey blank to hop straight back in.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-[#B04927]/50 bg-[#DC6D48]/15 px-3 py-2 text-xs font-bold text-[#782E17]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <BrassButton type="button" variant="ghost" onClick={onClose}>
              Cancel
            </BrassButton>
            <BrassButton type="submit" variant="teal" size="lg" disabled={submitting}>
              {submitting ? 'Unlocking…' : 'Enter Kitchen'}
            </BrassButton>
          </div>
        </form>
      </ParchmentCard>
    </div>
  );
}
