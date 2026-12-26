import { useState } from 'react';
import { X, Lock, Sparkles } from 'lucide-react';
import { supabase, extractEdgeError } from '../../lib/supabase';
import { AVATAR_STYLES, EMBLEM_META } from '../../lib/constants';
import type { ShopEmblem } from '../../lib/types';
import { useAuthStore } from '../../state/useAuthStore';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';
import { audioEngine } from '../../audio/AudioEngine';

interface CreateShopModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (shopId: string, shopCode: string, shopName: string) => void;
}

const EMBLEMS = Object.keys(EMBLEM_META) as ShopEmblem[];

export function CreateShopModal({ open, onClose, onCreated }: CreateShopModalProps) {
  const { displayName: savedName, avatarVariant: savedAvatar, initSession, setProfile } = useAuthStore();
  const [displayName, setDisplayName] = useState(savedName || '');
  const [avatarVariant, setAvatarVariant] = useState(savedAvatar || 1);
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('Royal Kacchi Dum, Sealed with Saffron');
  const [emblem, setEmblem] = useState<ShopEmblem>('handi');
  const [passkey, setPasskey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (displayName.trim().length < 2) {
      setError('Enter your chef name (2+ characters).');
      return;
    }
    if (name.trim().length < 3) {
      setError('Enter a shop name (3+ characters).');
      return;
    }
    if (passkey.trim().length < 4) {
      setError('Set a secret shop passkey (4+ characters) to invite friends only.');
      return;
    }

    setSubmitting(true);
    try {
      const uid = await initSession();
      if (!uid) {
        setError('Enable Anonymous Sign-Ins in Supabase Auth settings to create shops.');
        setSubmitting(false);
        return;
      }
      await setProfile(displayName, avatarVariant);

      const { data, error: fnErr } = await supabase.functions.invoke('create-shop', {
        body: {
          name: name.trim(),
          tagline: tagline.trim(),
          emblem,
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

      const shop = (data as { shop: { id: string; shop_code: string; name: string } }).shop;
      audioEngine.playUpgradeFanfare();
      onCreated(shop.id, shop.shop_code, shop.name);
    } catch (err) {
      audioEngine.playError();
      setError(await extractEdgeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Found Your Biryani House" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative max-h-[94vh] w-full max-w-lg overflow-y-auto p-4 sm:p-5">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] transition hover:bg-[#2B1B12]/10"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#B4690E]">
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Open a New Shop</span>
        </div>
        <h2 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
          Found Your Biryani House
        </h2>
        <p className="mt-1 text-xs text-[#6B4A34]">
          Protected by your secret passkey — only friends with your invite link and passkey can join the kitchen.
        </p>

        <form onSubmit={handleSubmit} className="mt-3 space-y-2.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Your Chef Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={24}
                placeholder="e.g. Ustād Kabir"
                className="mt-1 w-full rounded-xl border border-[#C59643]/70 bg-[#FFFBF2] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Shop Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={36}
                placeholder="e.g. Charminar Dum House"
                className="mt-1 w-full rounded-xl border border-[#C59643]/70 bg-[#FFFBF2] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Chef Apron Color</label>
            <div className="mt-1.5 flex gap-2">
              {AVATAR_STYLES.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setAvatarVariant(av.id)}
                  title={av.name}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 text-lg transition ${
                    avatarVariant === av.id ? 'scale-110 border-[#2B1B12] shadow-md' : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: av.bg }}
                >
                  👨‍🍳
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Shop Emblem</label>
            <div className="mt-1.5 grid grid-cols-6 gap-2">
              {EMBLEMS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmblem(em)}
                  title={EMBLEM_META[em].label}
                  className={`flex h-11 items-center justify-center rounded-xl border-2 text-2xl transition ${
                    emblem === em
                      ? 'border-[#C75D3B] bg-[#F6BC46]/35 shadow-sm'
                      : 'border-[#C59643]/40 bg-[#FFFBF2] hover:bg-[#F3E2C4]'
                  }`}
                >
                  {EMBLEM_META[em].emoji}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#5B3D28]">Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={72}
              className="mt-1 w-full rounded-xl border border-[#C59643]/70 bg-[#FFFBF2] px-3 py-2 text-sm outline-none focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
            />
          </div>

          <div className="rounded-xl border border-[#1F6E6C]/35 bg-[#1F6E6C]/8 p-2.5">
            <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#144D4C]">
              <Lock className="h-3.5 w-3.5" /> Secret Shop Passkey (Friends Only)
            </label>
            <input
              type="password"
              value={passkey}
              onChange={(e) => setPasskey(e.target.value)}
              maxLength={32}
              placeholder="Choose a 4–32 character passkey"
              className="mt-1.5 w-full rounded-xl border border-[#1F6E6C]/45 bg-[#FFFBF2] px-3 py-2 font-[var(--font-mono)] text-sm outline-none focus:border-[#1F6E6C] focus:ring-2 focus:ring-[#1F6E6C]/20"
            />
            <p className="mt-1.5 text-[11px] text-[#3B5958]">
              Safely encrypted on our server — only friends with your link and passkey can join.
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
            <BrassButton type="submit" variant="saffron" size="lg" disabled={submitting}>
              {submitting ? 'Opening Kitchen…' : 'Create Shop & Start'}
            </BrassButton>
          </div>
        </form>
      </ParchmentCard>
    </div>
  );
}
